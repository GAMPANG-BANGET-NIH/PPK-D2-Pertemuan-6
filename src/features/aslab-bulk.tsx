import { useRouter } from 'expo-router';
import { RoleScreen } from '../components/role-screen';
import { Action, ConfirmDialogModal, FieldRow, Metrics, StatusPill, SurfaceCard, UI, sheet } from '../components/presensi-ui';
import { useEffect, useRef, useState } from 'react';
import { useAslabCourses, useAslabLaboratories, type AslabLaboratoriesSubscription } from '../hooks/use-aslab';
import { LaboratorySelector } from './aslab-lab';

import {
  ActivityIndicator,
  Text,
  TextInput,
  View,
} from 'react-native';




import { useAuth } from '../context/auth-context';
import { useNetwork } from '../hooks/use-network';

import {
  ALLOWED_INSERT_HEADERS,
  getRowEditableFields,
  parseAndValidateInsertText,
  pickCsvFile,
  toLaboratoryInput,
  toMemberInput,
  validateParsedRow,
  type InsertKind,
  type ParsedRow,
} from '../services/bulk-insert';
import {
  bulkCreateLaboratories,
} from '../services/laboratorium';

import {
  bulkAddMembers,
  isValidEmail,
  lookupUserByEmail,
} from '../services/aslab';
import { buildTemplate, downloadTemplate } from '../utils/template';
type ReviewStatus =
  | 'pending'
  | 'accepted'
  | 'denied';

type ReviewRow = ParsedRow & {
  reviewStatus: ReviewStatus;
  lookupError?: string | null;
};
type CommitRowResult = {
  rowNumber: number;
  status: 'success' | 'failed' | 'skipped';
  message: string;
};

type CommitResult = {
  total: number;
  success: number;
  failed: number;
  skipped: number;
  results: CommitRowResult[];
};
const INSERT_OPTIONS: {
  kind: InsertKind;
  number: string;
  title: string;
  description: string;
  color: string;
}[] = [
  {
    kind: 'laboratories',
    number: '01',
    title: 'Laboratorium',
    description:
      'Impor identitas dan konfigurasi laboratorium.',
    color: UI.primary,
  },
  {
    kind: 'praktikan',
    number: '02',
    title: 'Praktikan',
    description:
      'Distribusi peserta ke laboratorium (via email / UID).',
    color: UI.accent,
  },
  {
    kind: 'asprak',
    number: '03',
    title: 'Asprak',
    description:
      'Distribusi asisten ke laboratorium (via email / UID).',
    color: UI.sky,
  },
];

const fieldNames: Record<string, string> = {
  email: 'Email', uid: 'UID', name: 'Nama', classId: 'Kelas', mataKuliah: 'Mata kuliah', latitude: 'Latitude',
  longitude: 'Longitude', radiusMeters: 'Radius (m)', gracePeriodMinutes: 'Toleransi (menit)', lateFineAmount: 'Denda (Rp)',
};

type AslabBulkScreenProps = {
  subscribeLaboratories?: AslabLaboratoriesSubscription | null;
  scopeKey?: string | null;
};


export default function AslabBulkScreen(
  props: AslabBulkScreenProps,
) {
  const { user } = useAuth();

  const authorized =
    !!user && String(user.role) === 'aslab';

  return (
    <AslabBulkContent
      key={JSON.stringify([
        authorized ? user.uid : null,
        props.scopeKey ?? null,
      ])}
      {...props}
    />
  );
}
function AslabBulkContent({
  subscribeLaboratories = null,
  scopeKey = null,
}: AslabBulkScreenProps) {
  const { user } = useAuth();
  const { isOnline } = useNetwork();

  const router = useRouter();
  const [paste, setPaste] = useState(false);
  const [pickingLab, setPickingLab] = useState(false);
  const [stage,setStage] = useState<'types'|'input'|'review'>('types');
  const [kind, setKind] =
    useState<InsertKind>('laboratories');
const [csvText, setCsvText] = useState('');

const [rows, setRows] =
  useState<ReviewRow[]>([]);
const [editingRow, setEditingRow] =
  useState<number | null>(null);
const [parseError, setParseError] =
  useState<string | null>(null);
const [saving, setSaving] = useState(false);

const [commitError, setCommitError] =
  useState<string | null>(null);

const [commitResult, setCommitResult] =
  useState<CommitResult | null>(null);

const savingRef = useRef(false);

const [fileBusy, setFileBusy] = useState(false);
const [resolvingEmails, setResolvingEmails] = useState(false);
const [fileName, setFileName] = useState<string | null>(null);
const [fileError, setFileError] = useState<string | null>(null);

const fileBusyRef = useRef(false);
const fileOperationRef = useRef(0);
const lookupOperationRef = useRef(0);
const mountedRef = useRef(true);

useEffect(() => {
  mountedRef.current = true;

  return () => {
    mountedRef.current = false;
    fileOperationRef.current += 1;
    lookupOperationRef.current += 1;
  };
}, []);
const [confirmation, setConfirmation] = useState<{
  kind: InsertKind;
  rows: ReviewRow[];
  destinationId: string | null;
  destinationName: string | undefined;
} | null>(null);

const [destinationLabId, setDestinationLabId] =
  useState<string | null>(null);
const authorized = !!user && String(user.role) === 'aslab';
const courseScope = useAslabCourses(authorized ? user.uid : null);
const courseScopeReady = authorized && !courseScope.loading && !courseScope.error && courseScope.data.length > 0;
const courseScopeMessage = courseScope.loading
  ? 'Memuat penugasan mata kuliah Aslab...'
  : courseScope.error || 'Penugasan mata kuliah Aslab belum tersedia.';

function validateScopedRow(row: ReviewRow): ReviewRow {
  const validated = validateParsedRow(row, kind);
  const errors = [...validated.errors];

  if (kind === 'laboratories') {
    const course = toLaboratoryInput(validated).mataKuliah;
    if (!courseScopeReady) {
      errors.push(courseScopeMessage);
    } else if (!course) {
      if (!errors.length) errors.push('Mata kuliah wajib diisi.');
    } else if (!courseScope.data.includes(course)) {
      errors.push(`Mata kuliah "${course}" berada di luar penugasan Aslab.`);
    }
  } else if (row.lookupError) {
    errors.push(row.lookupError);
  }

  return {
    ...validated,
    reviewStatus: row.reviewStatus,
    lookupError: row.lookupError ?? null,
    errors,
    accepted: validated.accepted && errors.length === 0,
  };
}

const laboratoryList = useAslabLaboratories(
  authorized ? subscribeLaboratories : null,
  authorized ? scopeKey : null,
);
const destination = authorized && laboratoryList.available &&
  !laboratoryList.loading && !laboratoryList.error
  ? laboratoryList.data.find(lab => lab.id === destinationLabId && lab.active)
  : undefined;
const effectiveDestinationId = destination?.id ?? null;
if (destinationLabId !== null && effectiveDestinationId === null) {
  setDestinationLabId(null);
}
const template = buildTemplate(kind);
const isLocked =
  saving || fileBusy || resolvingEmails || commitResult !== null;
const scopedRows: ReviewRow[] = rows.map(row => {
  const validated = validateScopedRow(row);
  return {
    ...validated,
    reviewStatus: row.reviewStatus === 'accepted' && validated.errors.length > 0
      ? 'pending' : row.reviewStatus,
  };
});
const acceptedRows = scopedRows.filter(
  (row) =>
    row.accepted &&
    row.reviewStatus === 'accepted' &&
    row.errors.length === 0,
);

const pendingRows = scopedRows.filter(
  (row) => row.reviewStatus === 'pending',
);

const validPendingCount = pendingRows.filter(
  (row) => row.errors.length === 0,
).length;

const canCommit =
  (kind !== 'laboratories' || courseScopeReady) &&
  authorized &&
  isOnline &&
  !saving &&
  !fileBusy &&
  !resolvingEmails &&
  commitResult === null &&
  editingRow === null &&
  acceptedRows.length > 0 &&
  pendingRows.length === 0 &&
  (
    kind === 'laboratories' ||
    effectiveDestinationId !== null
  );
const confirmationValid = confirmation !== null &&
  confirmation.kind === kind &&
  confirmation.rows === rows &&
  confirmation.destinationId === effectiveDestinationId &&
  confirmation.destinationName === destination?.name;

function openConfirmation() {
  if (!canCommit || savingRef.current || fileBusyRef.current) return;
  setCommitError(null);
  setConfirmation({
    kind,
    rows,
    destinationId: effectiveDestinationId,
    destinationName: destination?.name,
  });
}

function closeConfirmation() {
  if (savingRef.current) return;
  setConfirmation(null);
}

function changeKind(nextKind: InsertKind) {
  if (savingRef.current || fileBusyRef.current || commitResult !== null) {
    return;
  }
  if (nextKind === kind) return;

  lookupOperationRef.current += 1;
  setResolvingEmails(false);
  setKind(nextKind);
  setDestinationLabId(null);
  setCommitError(null);
  setCsvText('');
  setFileName(null);
  setFileError(null);
  setRows([]);
  setEditingRow(null);
  setParseError(null);
}


async function handleDownloadTemplate() {
  if (
    !authorized ||
    savingRef.current ||
    fileBusyRef.current ||
    commitResult !== null ||
    confirmation !== null
  ) return;

  fileBusyRef.current = true;
  setFileBusy(true);
  setFileError(null);

  const operation = ++fileOperationRef.current;

  try {
    await downloadTemplate(kind);
  } catch (error) {
    if (
      mountedRef.current &&
      operation === fileOperationRef.current
    ) {
      setFileError(
        error instanceof Error
          ? error.message
          : 'Gagal mengunduh template CSV.',
      );
    }
  } finally {
    if (
      mountedRef.current &&
      operation === fileOperationRef.current
    ) {
      fileBusyRef.current = false;
      setFileBusy(false);
    }
  }
}

async function handlePickCsv() {
  if (
    !authorized ||
    savingRef.current ||
    fileBusyRef.current ||
    commitResult !== null ||
    confirmation !== null ||
    rows.length > 0
  ) return;

  fileBusyRef.current = true;
  setFileBusy(true);
  setFileError(null);

  const operation = ++fileOperationRef.current;

  try {
    const selected = await pickCsvFile();

    if (
      !mountedRef.current ||
      operation !== fileOperationRef.current ||
      !selected
    ) return;

    setCsvText(selected.content);
    setFileName(selected.name);
    setRows([]);
    setEditingRow(null);
    setParseError(null);
    setCommitError(null);
    setConfirmation(null);
  } catch (error) {
    if (
      mountedRef.current &&
      operation === fileOperationRef.current
    ) {
      setFileError(
        error instanceof Error
          ? error.message
          : 'Gagal membaca file CSV.',
      );
    }
  } finally {
    if (
      mountedRef.current &&
      operation === fileOperationRef.current
    ) {
      fileBusyRef.current = false;
      setFileBusy(false);
    }
  }
}

function cancelFileOperation() {
  fileOperationRef.current += 1;
  fileBusyRef.current = false;
  setFileBusy(false);
}

function resetInput(value:string) {
  if (savingRef.current || fileBusyRef.current || commitResult !== null) return;
  lookupOperationRef.current += 1;
  setResolvingEmails(false);
  setCsvText(value); setFileName(null); setFileError(null); setRows([]); setEditingRow(null); setParseError(null);
}
async function resolveMemberEmailRows(
  targetRows: ReviewRow[],
  targetKind: 'praktikan' | 'asprak',
  onlyRowNumber?: number,
) {
  if (!isOnline) return;

  const candidates = targetRows.filter((row) => {
    if (onlyRowNumber !== undefined && row.rowNumber !== onlyRowNumber) {
      return false;
    }
    const email = row.values.email?.trim().toLowerCase() ?? '';
    const uid = row.values.uid?.trim() ?? '';
    return Boolean(email && isValidEmail(email) && !uid);
  });

  if (candidates.length === 0) return;

  const opId = ++lookupOperationRef.current;
  setResolvingEmails(true);

  const updates = new Map<
    number,
    { values?: Record<string, string>; lookupError: string | null }
  >();

  try {
    for (const row of candidates) {
      if (!mountedRef.current || opId !== lookupOperationRef.current) return;
      const email = row.values.email?.trim().toLowerCase() ?? '';
      try {
        const found = await lookupUserByEmail(email, targetKind);
        const csvClassId = row.values.classId?.trim() ?? '';
        if (
          targetKind === 'praktikan' &&
          csvClassId &&
          found.classId &&
          csvClassId !== found.classId
        ) {
          updates.set(row.rowNumber, {
            lookupError: `Kelas CSV (${csvClassId}) tidak cocok dengan kelas akun (${found.classId}).`,
          });
          continue;
        }
        updates.set(row.rowNumber, {
          values: {
            ...row.values,
            email: found.email,
            uid: found.uid,
            name: row.values.name?.trim() || found.name,
            ...(targetKind === 'praktikan'
              ? { classId: found.classId ?? csvClassId }
              : {}),
          },
          lookupError: null,
        });
      } catch (err) {
        updates.set(row.rowNumber, {
          lookupError:
            err instanceof Error && err.message.trim()
              ? err.message
              : 'Gagal mencari akun berdasarkan email.',
        });
      }
    }

    if (!mountedRef.current || opId !== lookupOperationRef.current) return;

    setRows((previous) =>
      previous.map((row) => {
        const patch = updates.get(row.rowNumber);
        if (!patch) return row;
        const nextRow: ReviewRow = {
          ...row,
          values: patch.values ?? row.values,
          lookupError: patch.lookupError,
          accepted: false,
          reviewStatus: patch.lookupError ? 'pending' : row.reviewStatus,
        };
        return validateScopedRow(nextRow);
      }),
    );
  } finally {
    if (mountedRef.current && opId === lookupOperationRef.current) {
      setResolvingEmails(false);
    }
  }
}

function handleParse() {
  if (savingRef.current || fileBusyRef.current || commitResult !== null) {
    return;
  }

  setRows([]);
  setEditingRow(null);
  setParseError(null);
  setCommitError(null);

  try {
    const parsedRows =
      parseAndValidateInsertText(csvText, kind);

    const reviewRows: ReviewRow[] =
      parsedRows.map((row) => ({
        ...validateScopedRow({ ...row, reviewStatus: 'pending', lookupError: null }),
        accepted: false,
        reviewStatus: 'pending',
      }));

    setRows(reviewRows);
    if (reviewRows.length) {
      setStage('review');
      if (kind !== 'laboratories') {
        void resolveMemberEmailRows(reviewRows, kind);
      }
    } else {
      setParseError('File tidak berisi baris data.');
    }
  } catch (error) {
    setParseError(
      error instanceof Error
        ? error.message
        : 'Gagal membaca data CSV.',
    );
  }
}

function acceptAllValid() {
  if (
    savingRef.current ||
    fileBusyRef.current ||
    resolvingEmails ||
    commitResult !== null ||
    editingRow !== null
  ) {
    return;
  }

  setRows((previous) =>
    previous.map((row) => {
      if (row.reviewStatus !== 'pending') {
        return row;
      }

      const validated = validateScopedRow(row);
      if (validated.errors.length > 0) {
        return {
          ...validated,
          accepted: false,
          reviewStatus: 'pending',
        };
      }

      return {
        ...validated,
        accepted: true,
        reviewStatus: 'accepted',
      };
    }),
  );
}

function acceptRow(rowNumber: number) {
  if (savingRef.current || fileBusyRef.current || commitResult !== null) {
    return;
  }

  setRows((previous) =>
    previous.map((row) => {
      if (row.rowNumber !== rowNumber) {
        return row;
      }

      const validated = validateScopedRow(row);

      if (validated.errors.length > 0) {
        return {
          ...validated,
          accepted: false,
          reviewStatus: 'pending',
        };
      }

      return {
        ...validated,
        accepted: true,
        reviewStatus: 'accepted',
      };
    }),
  );
}

function denyRow(rowNumber: number) {
  if (savingRef.current || fileBusyRef.current || commitResult !== null) {
    return;
  }

  setRows((previous) =>
    previous.map((row) =>
      row.rowNumber === rowNumber
        ? {
            ...row,
            accepted: false,
            reviewStatus: 'denied',
          }
        : row,
    ),
  );
}

function updateRowValue(
  rowNumber: number,
  field: string,
  value: string,
) {
  if (savingRef.current || fileBusyRef.current || commitResult !== null) {
    return;
  }

  if (!ALLOWED_INSERT_HEADERS[kind].includes(field)) {
    return;
  }

  setRows((previous) =>
    previous.map((row) => {
      if (row.rowNumber !== rowNumber) {
        return row;
      }

      const nextValues = {
        ...row.values,
        [field]: value,
      };
      // Jika email diubah pada mode anggota, kosongkan UID lama agar di-lookup ulang saat selesai edit.
      if (kind !== 'laboratories' && field === 'email' && Object.prototype.hasOwnProperty.call(nextValues, 'uid')) {
        nextValues.uid = '';
      }

      const updated: ReviewRow = {
        ...row,
        values: nextValues,
        lookupError: null,
        accepted: false,
        reviewStatus: 'pending',
      };

      const validated = validateScopedRow(updated);

      return {
        ...validated,
        reviewStatus: 'pending',
      };
    }),
  );
}

function toggleEditRow(rowNumber: number) {
  if (editingRow === rowNumber) {
    setEditingRow(null);
    if (kind !== 'laboratories') {
      void resolveMemberEmailRows(rows, kind, rowNumber);
    }
    return;
  }
  setEditingRow(rowNumber);
}


async function handleCommit() {
  if (!canCommit || !confirmationValid || savingRef.current || fileBusyRef.current) {
    return;
  }

  savingRef.current = true;
  setConfirmation(null);
  setSaving(true);
  setCommitError(null);

  try {
    const reviewedRows = rows.map((row) => ({
  ...validateScopedRow(row),
  reviewStatus: row.reviewStatus,
}));

    if (
      reviewedRows.some(
        (row) =>
          row.reviewStatus === 'accepted' &&
          row.errors.length > 0,
      )
    ) {
      throw new Error(
        'Terdapat data yang tidak valid.',
      );
    }

    let result: CommitResult;

    if (kind === 'laboratories') {
      result = await bulkCreateLaboratories(
        reviewedRows.map((row) => ({
          rowNumber: row.rowNumber,
          accepted: row.accepted && row.reviewStatus === 'accepted' && row.errors.length === 0,
          input: toLaboratoryInput(row),
        })),
      );
    } else {
      if (!effectiveDestinationId) {
        throw new Error(
          'Pilih laboratorium tujuan terlebih dahulu.',
        );
      }

      result = await bulkAddMembers(
        effectiveDestinationId,
        kind,
        reviewedRows.map((row) => ({
          rowNumber: row.rowNumber,
          accepted: row.accepted && row.reviewStatus === 'accepted' && row.errors.length === 0,
          input: toMemberInput(row, kind),
        })),
      );
    }

    setCommitResult(result);
  } catch (error) {
    setCommitError(
      error instanceof Error
        ? error.message
        : 'Gagal menyimpan data.',
    );
  } finally {
    savingRef.current = false;
    setSaving(false);
  }
}

  function startNewBatch() {
    if (savingRef.current || !commitResult) return;
    lookupOperationRef.current += 1;
    setResolvingEmails(false);
    setCsvText('');
    setFileName(null);
    setFileError(null);
    setRows([]);
    setEditingRow(null);
    setParseError(null);
    setCommitError(null);
    setDestinationLabId(null);
    setCommitResult(null);
  }

  if (!user || String(user.role) !== 'aslab') {
    return <Text style={sheet.note}>Bulk Insert hanya tersedia bagi Aslab.</Text>;
  }

  const option = INSERT_OPTIONS.find(item => item.kind === kind)!;
  const title = commitResult ? 'Hasil impor' : stage === 'review' ? 'Review impor' : stage === 'input' ? 'Impor CSV' : 'Bulk Insert';
  const context = [option.title, destination?.name].filter(Boolean).join(' · ');
  const back = () => {
    if (savingRef.current || fileBusyRef.current) return;
    lookupOperationRef.current += 1;
    setResolvingEmails(false);
    if (commitResult) {startNewBatch();setStage('types');}
    else setStage(stage === 'review' ? 'input' : 'types');
  };
  return <RoleScreen role="aslab" active="lab" title={title} back={stage === 'types' && !commitResult ? true : back}>
    {!isOnline && <Text style={sheet.alert}>Perangkat offline. Penyimpanan tidak tersedia.</Text>}
    {kind === 'laboratories' && stage !== 'types' && !commitResult && !courseScopeReady && <Text accessibilityRole="alert" style={sheet.alert}>{courseScopeMessage}</Text>}
    {commitResult ? <>
      <FieldRow label="Hasil impor" value={context} />
      <Metrics items={[["Berhasil",commitResult.success],["Gagal",commitResult.failed],["Dilewati",commitResult.skipped]]} />
      {commitResult.results.map(r => {
        const matchedRow = rows.find(row => row.rowNumber === r.rowNumber);
        const label = matchedRow?.values.name || matchedRow?.values.email || matchedRow?.values.uid || option.title;
        return <SurfaceCard key={r.rowNumber} icon={r.status==='success'?'check':'doc'} title={`Baris ${r.rowNumber} · ${label}`} subtitle={r.message} pillLabel={{success:'Berhasil',failed:'Gagal',skipped:'Dilewati'}[r.status]} pillTone={r.status==='success'?'success':r.status==='failed'?'danger':'neutral'} />;
      })}
      {commitResult.failed > 0 && <Text style={sheet.alert}>Jangan impor ulang baris yang sudah berhasil.</Text>}
      <Action title={kind === 'laboratories' ? 'Lihat laboratorium' : 'Lihat anggota'} onPress={() => router.push({
        pathname: '/aslab-lab', params: kind === 'laboratories' ? {} : { view: 'members', ...(effectiveDestinationId && { labId: effectiveDestinationId }) },
      })} />
      <Action title="Mulai impor baru" secondary onPress={back} />
    </> : stage === 'types' ? INSERT_OPTIONS.map(item=><SurfaceCard key={item.kind} icon={item.kind==='laboratories'?'lab':item.kind==='praktikan'?'user':'doc'} title={item.title} subtitle={item.description} onPress={()=>{changeKind(item.kind);setPaste(false);setPickingLab(false);setStage('input');}} />) : stage === 'input' ? <>
      <FieldRow label="Jenis data" value={option.title} />
      {kind!=='laboratories' && (!laboratoryList.available || laboratoryList.loading || laboratoryList.error ? <Text style={sheet.note}>{laboratoryList.error || (laboratoryList.loading?'Memuat laboratorium...':'Sumber laboratorium belum terhubung.')}</Text> : destination && !pickingLab ? <SurfaceCard icon="lab" title={destination.name} subtitle="Lab tujuan · pilih untuk mengganti" onPress={isLocked ? undefined : () => setPickingLab(true)} /> : <LaboratorySelector laboratories={laboratoryList.data} selectedLabId={effectiveDestinationId} activeOnly disabled={isLocked} onSelect={id=>{if (!isLocked && laboratoryList.data.some(l=>l.id===id && l.active)) {setDestinationLabId(id);setPickingLab(false);setCommitError(null);}}} />)}
      <Action secondary title="Unduh template CSV" disabled={isLocked} onPress={handleDownloadTemplate} />
      <Action title="Pilih file CSV" disabled={isLocked || rows.length>0} onPress={handlePickCsv} />
      {fileBusy && <><ActivityIndicator color={UI.primary} /><Action secondary title="Batalkan operasi file" onPress={cancelFileOperation} /></>}
      {!!fileError && <Text accessibilityRole="alert" style={sheet.alert}>{fileError}</Text>}
      <Text style={sheet.note}>{fileName || template.fileName} · .csv, maksimal 2 MB</Text>
      <Action secondary title={paste ? 'Tutup input teks' : 'Tempel data CSV'} disabled={isLocked} onPress={() => setPaste(!paste)} />
      {paste && <View style={sheet.panel}><Text style={sheet.heading}>Data CSV</Text><Text selectable style={sheet.note}>{template.content.trim()}</Text>
        <Action secondary title="Gunakan header template" disabled={isLocked} onPress={()=>resetInput(template.content)} />
        <TextInput accessibilityLabel="Input data CSV" style={[sheet.input,{minHeight:90}]} multiline autoCapitalize="none" autoCorrect={false} editable={!isLocked} value={csvText} onChangeText={resetInput} placeholder="Tempelkan isi CSV" placeholderTextColor={UI.inkMuted} />
      </View>}
      {!!parseError && <Text accessibilityRole="alert" style={sheet.alert}>{parseError}</Text>}
      <Action title="Periksa data" disabled={isLocked || !csvText.trim()} onPress={handleParse} />
      {!!rows.length && <Action secondary title="Kembali ke review" onPress={()=>setStage('review')} />}
    </> : <>
      <FieldRow label="Data impor" value={context} />
      <Metrics items={[["Baris",rows.length],["Diterima",acceptedRows.length],["Perlu cek",pendingRows.length]]} />
      {resolvingEmails && (
        <View style={[sheet.panel, { flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
          <ActivityIndicator color={UI.primary} />
          <Text style={sheet.note}>Mencocokkan email dengan akun terdaftar...</Text>
        </View>
      )}
      <Action
        title={`Terima Semua Baris Valid (${validPendingCount})`}
        secondary
        disabled={isLocked || editingRow !== null || validPendingCount === 0}
        onPress={acceptAllValid}
      />
      {scopedRows.map(row => {
        const fields = getRowEditableFields(row, kind);
        const rowTitle = row.values.name || row.values.email || row.values.uid || option.title;
        return <View key={row.rowNumber} style={sheet.panel}>
          <Text style={sheet.heading}>Baris {row.rowNumber} · {rowTitle}</Text>
          <View style={{ alignSelf: 'flex-start' }}>
            <StatusPill label={row.reviewStatus === 'accepted' ? 'Diterima' : row.reviewStatus === 'denied' ? 'Ditolak' : 'Perlu cek'}
              tone={row.reviewStatus === 'accepted' ? 'success' : row.reviewStatus === 'denied' ? 'neutral' : 'warning'} />
          </View>
          {editingRow === row.rowNumber ? fields.map(field => <View key={field}>
            <Text style={sheet.label}>{fieldNames[field] ?? field}</Text>
            <TextInput accessibilityLabel={fieldNames[field] ?? field} style={sheet.input} editable={!isLocked}
              autoCapitalize={field === 'email' || field === 'uid' ? 'none' : 'sentences'}
              autoCorrect={false}
              value={row.values[field] || ''} onChangeText={v => updateRowValue(row.rowNumber,field,v)} />
          </View>) : <Text style={sheet.note}>{fields.filter(f => f !== 'name').map(f => `${fieldNames[f] ?? f}: ${row.values[f] || 'otomatis / kosong'}`).join(' · ')}</Text>}
          {row.errors.map((e,i)=><Text key={i} style={sheet.alert}>{e}</Text>)}
          <View style={{flexDirection:'row',gap:6,flexWrap:'wrap'}}><Action title="Terima" disabled={isLocked || row.errors.length>0 || editingRow===row.rowNumber} onPress={()=>acceptRow(row.rowNumber)} />
            <Action title="Tolak" secondary disabled={isLocked || editingRow===row.rowNumber} onPress={()=>denyRow(row.rowNumber)} />
            <Action title={editingRow===row.rowNumber?'Selesai':'Ubah'} secondary disabled={isLocked} onPress={()=>toggleEditRow(row.rowNumber)} /></View>
        </View>;
      })}
      {kind!=='laboratories' && !effectiveDestinationId && <Text style={sheet.alert}>Pilih laboratorium aktif pada halaman impor.</Text>}
      {!!commitError && <Text accessibilityRole="alert" style={sheet.alert}>{commitError}</Text>}
      <Action title={`Simpan ${acceptedRows.length} baris diterima`} busy={saving} disabled={!canCommit} onPress={openConfirmation} />
    </>}
    <ConfirmDialogModal visible={confirmation!==null} title="Konfirmasi penyimpanan" description={`${context} · ${acceptedRows.length} baris diterima. Baris yang ditolak akan dilewati.${confirmationValid && canCommit?'':' Kondisi berubah. Periksa kembali.'}`} confirmLabel="Konfirmasi dan simpan" busy={saving} disabled={!confirmationValid || !canCommit} onConfirm={handleCommit} onCancel={closeConfirmation} />
  </RoleScreen>;
}
