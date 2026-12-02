import { useEffect, useRef, useState } from 'react';
import { useAslabLaboratories, type AslabLaboratoriesSubscription } from '../hooks/use-aslab';
import { LaboratorySelector } from './aslab-lab';

import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';

import { UserHeader } from '../components/user-header';
import { useAuth } from '../context/auth-context';
import { useNetwork } from '../hooks/use-network';

import {
  INSERT_HEADERS,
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
} from '../services/aslab';
import { buildTemplate, downloadTemplate } from '../utils/template';
type ReviewStatus =
  | 'pending'
  | 'accepted'
  | 'denied';

type ReviewRow = ParsedRow & {
  reviewStatus: ReviewStatus;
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
    color: '#1D2A6F',
  },
  {
    kind: 'praktikan',
    number: '02',
    title: 'Praktikan',
    description:
      'Distribusi peserta ke laboratorium.',
    color: '#FF6F20',
  },
  {
    kind: 'asprak',
    number: '03',
    title: 'Asprak',
    description:
      'Distribusi asisten ke laboratorium.',
    color: '#34B7F1',
  },
];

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
const [fileName, setFileName] = useState<string | null>(null);
const [fileError, setFileError] = useState<string | null>(null);

const fileBusyRef = useRef(false);
const fileOperationRef = useRef(0);
const mountedRef = useRef(true);

useEffect(() => {
  mountedRef.current = true;

  return () => {
    mountedRef.current = false;
    fileOperationRef.current += 1;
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
  saving || fileBusy || commitResult !== null;
const acceptedRows = rows.filter(
  (row) =>
    row.accepted &&
    row.reviewStatus === 'accepted' &&
    row.errors.length === 0,
);

const pendingRows = rows.filter(
  (row) => row.reviewStatus === 'pending',
);

const canCommit =
  authorized &&
  isOnline &&
  !saving &&
  !fileBusy &&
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
        ...row,
        accepted: false,
        reviewStatus: 'pending',
      }));

    setRows(reviewRows);
  } catch (error) {
    setParseError(
      error instanceof Error
        ? error.message
        : 'Gagal membaca data CSV.',
    );
  }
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

      const validated = validateParsedRow(
        row,
        kind,
      );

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

  if (!INSERT_HEADERS[kind].includes(field)) {
    return;
  }

  setRows((previous) =>
    previous.map((row) => {
      if (row.rowNumber !== rowNumber) {
        return row;
      }

      const updated: ParsedRow = {
        ...row,
        values: {
          ...row.values,
          [field]: value,
        },
        accepted: false,
      };

      const validated = validateParsedRow(
        updated,
        kind,
      );

      return {
        ...validated,
        reviewStatus: 'pending',
      };
    }),
  );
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
  ...validateParsedRow(row, kind),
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
    return (
      <SafeAreaView
        style={styles.screen}
        edges={['bottom']}
      >
        {user && <UserHeader />}

        <View style={styles.container}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              Akses Terbatas
            </Text>

            <Text style={styles.description}>
              Bulk Insert hanya tersedia
              bagi pengguna dengan peran Aslab.
            </Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={styles.screen}
      edges={['bottom']}
    >
      <UserHeader />

      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>
            RUANG KERJA ASLAB
          </Text>

          <Text style={styles.heroTitle}>
            Bulk Insert
          </Text>

          <Text style={styles.heroDescription}>
            Impor, validasi, dan distribusi
            data secara massal.
          </Text>
        </View>

        {!isOnline && (
          <View style={styles.offlineCard}>
            <Text style={styles.errorText}>
              Perangkat sedang offline.
              Penyimpanan data tidak tersedia.
            </Text>
          </View>
        )}

        <Text style={styles.sectionTitle}>
          01 — Jenis Data
        </Text>

        {INSERT_OPTIONS.map((option) => (
          <Pressable
            key={option.kind}
            accessibilityRole="button"
            accessibilityState={{
              selected: kind === option.kind,
            }}
            disabled={isLocked}
            onPress={() => changeKind(option.kind)}
            style={[
              styles.optionCard,
              kind === option.kind &&
                styles.selectedCard,
            ]}
          >
            <View
              style={[
                styles.optionNumber,
                {
                  backgroundColor: option.color,
                },
              ]}
            >
              <Text style={styles.numberText}>
                {option.number}
              </Text>
            </View>

            <View style={styles.optionContent}>
              <Text style={styles.cardTitle}>
                {option.title}
              </Text>

              <Text style={styles.description}>
                {option.description}
              </Text>
            </View>

            <Text style={styles.selectionText}>
              {kind === option.kind ? '●' : '○'}
            </Text>
          </Pressable>
        ))}

        {kind !== 'laboratories' && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Laboratorium Tujuan</Text>
            {!laboratoryList.available ? (
              <Text style={styles.description}>Sumber daftar laboratorium belum terhubung.</Text>
            ) : laboratoryList.loading ? (
              <Text style={styles.description}>Memuat laboratorium...</Text>
            ) : laboratoryList.error ? (
              <Text accessibilityRole="alert" style={styles.errorText}>{laboratoryList.error}</Text>
            ) : (
              <LaboratorySelector
                laboratories={laboratoryList.data}
                selectedLabId={effectiveDestinationId}
                activeOnly
                disabled={isLocked}
                onSelect={(id) => {
                  if (savingRef.current || fileBusyRef.current || commitResult !== null) return;
                  if (!laboratoryList.data.some(lab => lab.id === id && lab.active)) return;
                  setDestinationLabId(id);
                  setCommitError(null);
                }}
              />
            )}
          </View>
        )}

        <Text style={styles.sectionTitle}>
          02 — Template dan Impor
        </Text>


<View style={styles.card}>
  <Text style={styles.cardTitle}>
    Template CSV
  </Text>

  <Text style={styles.description}>
    {template.fileName}
  </Text>

  <Pressable
    accessibilityRole="button"
    accessibilityState={{
      disabled: isLocked,
      busy: fileBusy,
    }}
    disabled={isLocked}
    onPress={handleDownloadTemplate}
    style={[
      styles.primaryButton,
      isLocked && styles.disabled,
    ]}
  >
    <Text style={styles.primaryButtonText}>
      Download Template CSV
    </Text>
  </Pressable>

  <View style={styles.templateBox}>
    <Text
      selectable
      style={styles.templateText}
    >
      {template.content.trim()}
    </Text>
  </View>

  <Pressable
    accessibilityRole="button"
    disabled={isLocked}
onPress={() => {
  if (savingRef.current || fileBusyRef.current || commitResult !== null) {
    return;
  }

  setCsvText(template.content);
    setFileName(null);
    setFileError(null);
      setRows([]);
setEditingRow(null);
setParseError(null);
    }}
    style={styles.secondaryButton}
  >
    <Text style={styles.secondaryButtonText}>
      Gunakan Header Template
    </Text>
  </Pressable>

  <Text style={styles.cardTitle}>
    Input Data CSV
  </Text>

  <Text style={styles.description}>
    Pilih file CSV atau tempelkan isi CSV sesuai format template.
  </Text>

  <Pressable
    accessibilityRole="button"
    accessibilityState={{
      disabled: isLocked || rows.length > 0,
      busy: fileBusy,
    }}
    disabled={isLocked || rows.length > 0}
    onPress={handlePickCsv}
    style={[
      styles.secondaryButton,
      (isLocked || rows.length > 0) && styles.disabled,
    ]}
  >
    <Text style={styles.secondaryButtonText}>
      Pilih File CSV
    </Text>
  </Pressable>

  <Text style={styles.description}>
    Format .csv - maksimal 2 MB.
  </Text>

  {fileName && (
    <Text style={styles.acceptText}>
      File: {fileName}
    </Text>
  )}

  {rows.length > 0 && (
    <Text style={styles.description}>
      Kosongkan input CSV sebelum memilih file baru.
      Perubahan input akan menghapus hasil review.
    </Text>
  )}

  {fileBusy && (
    <Text
      accessibilityLiveRegion="polite"
      style={styles.description}
    >
      Memproses file...
    </Text>
  )}

  {fileBusy && Platform.OS === 'web' && (
    <Pressable
      accessibilityRole="button"
      onPress={cancelFileOperation}
      style={styles.secondaryButton}
    >
      <Text style={styles.secondaryButtonText}>
        Batalkan Operasi File
      </Text>
    </Pressable>
  )}

  {fileError && (
    <Text
      accessibilityRole="alert"
      style={styles.errorText}
    >
      {fileError}
    </Text>
  )}

  <TextInput
    accessibilityLabel="Input data CSV"
    editable={!isLocked}
    multiline
    autoCapitalize="none"
    autoCorrect={false}
    textAlignVertical="top"
    placeholder="Tempelkan isi CSV di sini..."
    value={csvText}
    onChangeText={(text) => {
  if (savingRef.current || fileBusyRef.current || commitResult !== null) {
    return;
  }

  setCsvText(text);
    setFileName(null);
    setFileError(null);
      setRows([]);
setEditingRow(null);
setParseError(null);
    }}
    style={styles.csvInput}
  />

  {parseError && (
    <Text
      accessibilityRole="alert"
      style={styles.errorText}
    >
      {parseError}
    </Text>
  )}

  <Pressable
    accessibilityRole="button"
    disabled={isLocked || !csvText.trim()}
    onPress={handleParse}
    style={[
      styles.primaryButton,
      (isLocked || !csvText.trim()) && styles.disabled,
    ]}
  >
    <Text style={styles.primaryButtonText}>
      Parsing dan Validasi
    </Text>
  </Pressable>
</View>


        <Text style={styles.sectionTitle}>
          03 — Review dan Validasi
        </Text>

        <View style={styles.card}>
  <Text style={styles.cardTitle}>
    {rows.length > 0
      ? 'Hasil Validasi'
      : 'Belum Ada Data'}
  </Text>

  {rows.length > 0 ? (
    <>
      <Text style={styles.description}>
        Total baris: {rows.length}
      </Text>

      <Text style={styles.description}>
        Valid: {
          rows.filter(
            (row) => row.errors.length === 0,
          ).length
        }
      </Text>

      <Text style={styles.errorText}>
        Tidak valid: {
          rows.filter(
            (row) => row.errors.length > 0,
          ).length
        }
      </Text>
      <Text style={styles.acceptText}>
  Diterima: {
    rows.filter(
      (row) => row.reviewStatus === 'accepted',
    ).length
  }
</Text>

<Text style={styles.denyText}>
  Ditolak: {
    rows.filter(
      (row) => row.reviewStatus === 'denied',
    ).length
  }
</Text>

<Text style={styles.description}>
  Menunggu review: {
    rows.filter(
      (row) => row.reviewStatus === 'pending',
    ).length
  }
</Text>
    </>
  ) : (
    <Text style={styles.description}>
      Data hasil impor akan ditampilkan
      untuk diperiksa sebelum disimpan.
    </Text>
  )}
</View>

{rows.map((row) => (
  <View
    key={row.rowNumber}
    style={styles.card}
  >
    <View style={styles.reviewHeader}>
      <Text style={styles.cardTitle}>
        Baris {row.rowNumber}
      </Text>

      <Text
        style={[
          styles.reviewStatus,
          {
            color:
              row.reviewStatus === 'accepted'
                ? '#0F766E'
                : row.reviewStatus === 'denied'
                  ? '#B91C1C'
                  : '#475569',
          },
        ]}
      >
        {row.reviewStatus === 'accepted'
          ? 'Diterima'
          : row.reviewStatus === 'denied'
            ? 'Ditolak'
            : 'Menunggu review'}
      </Text>
    </View>

    {INSERT_HEADERS[kind].map((field) => (
      <View
        key={field}
        style={styles.reviewField}
      >
        <Text style={styles.fieldLabel}>
          {field}
        </Text>

        {editingRow === row.rowNumber ? (
          <TextInput
            accessibilityLabel={field}
            editable={!isLocked}
            value={row.values[field] ?? ''}
            onChangeText={(value) =>
              updateRowValue(
                row.rowNumber,
                field,
                value,
              )
            }
            autoCapitalize="none"
            style={styles.reviewInput}
          />
        ) : (
          <Text style={styles.fieldValue}>
            {row.values[field] || 'Belum diisi'}
          </Text>
        )}
      </View>
    ))}

    {row.errors.length > 0 && (
      <View style={styles.offlineCard}>
        {row.errors.map((error, index) => (
          <Text
            key={`${row.rowNumber}-${index}`}
            style={styles.errorText}
          >
            {error}
          </Text>
        ))}
      </View>
    )}

    <View style={styles.reviewActions}>
      <Pressable
        accessibilityRole="button"
        disabled={
          isLocked ||
          row.errors.length > 0 ||
          editingRow === row.rowNumber
        }
        onPress={() =>
          acceptRow(row.rowNumber)
        }
        style={[
          styles.reviewButton,
          styles.acceptButton,
          (isLocked || row.errors.length > 0 ||
            editingRow === row.rowNumber) &&
            styles.disabled,
        ]}
      >
        <Text style={styles.acceptText}>
          Accept
        </Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        disabled={isLocked || editingRow === row.rowNumber}
        onPress={() =>
          denyRow(row.rowNumber)
        }
        style={[
          styles.reviewButton,
          styles.denyButton,
          (isLocked || editingRow === row.rowNumber) &&
            styles.disabled,
        ]}
      >
        <Text style={styles.denyText}>
          Deny
        </Text>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        disabled={isLocked}
        onPress={() =>
          setEditingRow(
            editingRow === row.rowNumber
              ? null
              : row.rowNumber,
          )
        }
        style={[
          styles.reviewButton,
          styles.editButton,
          isLocked && styles.disabled,
        ]}
      >
        <Text style={styles.editText}>
          {editingRow === row.rowNumber
            ? 'Selesai'
            : 'Edit'}
        </Text>
      </Pressable>
    </View>
  </View>
))}


        {rows.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>
              04 — Penyimpanan Data
            </Text>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                Konfirmasi Penyimpanan
              </Text>
              <Text style={styles.description}>
                Data siap disimpan: {acceptedRows.length}
              </Text>
              {kind !== 'laboratories' && destination && (
                <Text style={styles.description}>Tujuan: {destination.name}</Text>
              )}
              <Text style={styles.description}>
                Menunggu review: {pendingRows.length}
              </Text>
              {pendingRows.length > 0 && (
                <Text style={styles.errorText}>
                  Selesaikan pemeriksaan seluruh baris sebelum menyimpan.
                </Text>
              )}
              {kind !== 'laboratories' && !effectiveDestinationId && (
                <Text style={styles.errorText}>
                  Pilih laboratorium aktif yang masih berada dalam cakupan akses.
                </Text>
              )}
              {commitError && (
                <Text
                  accessibilityRole="alert"
                  style={styles.errorText}
                >
                  {commitError}
                </Text>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{
                  disabled: !canCommit,
                  busy: saving,
                }}
                disabled={!canCommit}
                onPress={openConfirmation}
                style={[
                  styles.primaryButton,
                  !canCommit && styles.disabled,
                ]}
              >
                <Text style={styles.primaryButtonText}>
                  {saving
                    ? 'Menyimpan data...'
                    : commitResult !== null
                      ? 'Proses selesai'
                      : 'Simpan Data yang Diterima'}
                </Text>
              </Pressable>
            </View>
          </>
        )}
        {commitResult && (
          <>
            <Text style={styles.sectionTitle}>05 — Hasil Penyimpanan</Text>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Ringkasan hasil</Text>
              <Text style={styles.description}>Total data: {commitResult.total}</Text>
              <Text style={styles.acceptText}>Berhasil: {commitResult.success}</Text>
              <Text style={styles.denyText}>Gagal: {commitResult.failed}</Text>
              <Text style={styles.description}>Dilewati: {commitResult.skipped}</Text>
              {commitResult.failed > 0 && (
                <Text style={styles.errorText}>
                  Periksa data yang gagal. Jangan impor ulang baris yang sudah berhasil.
                </Text>
              )}
            </View>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Rincian Penyimpanan</Text>
              {commitResult.results.map((result) => (
                <View key={result.rowNumber} style={styles.reviewField}>
                  <Text style={styles.cardTitle}>Baris {result.rowNumber}</Text>
                  <Text style={result.status === 'success' ? styles.acceptText : result.status === 'failed' ? styles.denyText : styles.description}>
                    {result.status === 'success' ? 'Berhasil' : result.status === 'failed' ? 'Gagal' : 'Dilewati'}
                  </Text>
                  <Text style={styles.description}>{result.message}</Text>
                </View>
              ))}
            </View>
            <Text style={styles.description}>
              Memulai batch baru akan menghapus laporan dari layar, bukan data yang telah tersimpan.
            </Text>
            <Pressable accessibilityRole="button" disabled={saving} onPress={startNewBatch} style={[styles.primaryButton, saving && styles.disabled]}>
              <Text style={styles.primaryButtonText}>Mulai Bulk Insert Baru</Text>
            </Pressable>
          </>
        )}
      </ScrollView>
      <Modal
        visible={confirmation !== null}
        transparent
        animationType="fade"
        onRequestClose={closeConfirmation}
      >
        <View style={styles.confirmationBackdrop}>
          <View style={styles.confirmationCard}>
            <Text style={styles.cardTitle}>Konfirmasi Akhir Penyimpanan</Text>
            <Text style={styles.description}>
              Jenis data: {INSERT_OPTIONS.find(option => option.kind === kind)?.title}
            </Text>
            <Text style={styles.description}>
              Data siap disimpan: {acceptedRows.length}
            </Text>
            {kind !== 'laboratories' && (
              <Text style={styles.description}>
                Tujuan: {destination?.name ?? 'Tidak tersedia'}
              </Text>
            )}
            <Text style={styles.description}>
              Hanya baris yang diterima dan valid akan disimpan.
              Baris yang ditolak akan dilewati.
            </Text>
            {(!confirmationValid || !canCommit) && (
              <Text accessibilityRole="alert" style={styles.errorText}>
                Data atau kondisi penyimpanan berubah. Batalkan dan periksa kembali.
              </Text>
            )}
            <Pressable
              accessibilityRole="button"
              onPress={closeConfirmation}
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryButtonText}>Batal</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !confirmationValid || !canCommit }}
              disabled={!confirmationValid || !canCommit}
              onPress={handleCommit}
              style={[
                styles.primaryButton,
                (!confirmationValid || !canCommit) && styles.disabled,
              ]}
            >
              <Text style={styles.primaryButtonText}>Konfirmasi dan Simpan</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  confirmationBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  confirmationCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: 4,
    padding: 18,
    gap: 12,
  },
  screen: {
    flex: 1,
    backgroundColor: '#F6F8FB',
  },

  container: {
    padding: 16,
    paddingBottom: 44,
    gap: 12,
  },

  hero: {
    backgroundColor: '#1D2A6F',
    borderRadius: 4,
    padding: 18,
    gap: 8,
  },

  eyebrow: {
    color: '#F7E1A0',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },

  heroTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
  },

  heroDescription: {
    color: '#E2E8F0',
    fontSize: 13,
    lineHeight: 20,
  },

  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 4,
  },

  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE3EC',
    borderRadius: 4,
    padding: 14,
    gap: 8,
  },

  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE3EC',
    borderRadius: 4,
    padding: 14,
    gap: 12,
  },

  selectedCard: {
    borderColor: '#1D2A6F',
    backgroundColor: '#EFF6FF',
  },

  optionNumber: {
    width: 42,
    height: 42,
    flexShrink: 0,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },

  numberText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 4,
  },

  optionContent: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },

  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },

  description: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 19,
  },

  selectionText: {
    fontSize: 20,
    color: '#1D2A6F',
  },

  offlineCard: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 4,
    padding: 12,
  },

  errorText: {
    fontSize: 13,
    color: '#B91C1C',
    lineHeight: 18,
  },
  templateBox: {
  backgroundColor: '#F6F8FB',
  borderWidth: 1,
  borderColor: '#DCE3EC',
  borderRadius: 4,
  padding: 12,
},

templateText: {
  fontSize: 12,
  lineHeight: 19,
  color: '#334155',
},

csvInput: {
  minHeight: 140,
  borderWidth: 1,
  borderColor: '#CBD5E1',
  borderRadius: 4,
  padding: 12,
  backgroundColor: '#F8FAFC',
  color: '#0F172A',
  fontSize: 13,
},

secondaryButton: {
  minHeight: 44,
  borderWidth: 1,
  borderColor: '#1D2A6F',
  borderRadius: 4,
  padding: 12,
  alignItems: 'center',
  justifyContent: 'center',
},

secondaryButtonText: {
  fontSize: 13,
  fontWeight: '600',
  color: '#1D2A6F',
},

primaryButton: {
  minHeight: 44,
  backgroundColor: '#1D2A6F',
  borderRadius: 4,
  padding: 12,
  alignItems: 'center',
  justifyContent: 'center',
},

primaryButtonText: {
  fontSize: 14,
  fontWeight: '700',
  color: '#FFFFFF',
},

disabled: {
  opacity: 0.5,
},


reviewHeader: {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  flexWrap: 'wrap',
  gap: 8,
  paddingBottom: 10,
  borderBottomWidth: 1,
  borderBottomColor: '#DCE3EC',
},

reviewStatus: {
  fontSize: 12,
  fontWeight: '700',
},

reviewField: {
  gap: 5,
  paddingVertical: 4,
},

fieldLabel: {
  fontSize: 12,
  fontWeight: '600',
  color: '#475569',
},

fieldValue: {
  fontSize: 14,
  color: '#0F172A',
},

reviewInput: {
  minHeight: 44,
  borderWidth: 1,
  borderColor: '#CBD5E1',
  borderRadius: 4,
  backgroundColor: '#F8FAFC',
  padding: 10,
  fontSize: 13,
  color: '#0F172A',
},

reviewActions: {
  flexDirection: 'row',
  gap: 8,
  marginTop: 6,
},

reviewButton: {
  flex: 1,
  minWidth: 0,
  minHeight: 44,
  borderWidth: 1,
  borderRadius: 4,
  paddingVertical: 10,
  paddingHorizontal: 6,
  alignItems: 'center',
  justifyContent: 'center',
},

acceptButton: {
  borderColor: '#0F766E',
  backgroundColor: '#F0FDFA',
},

acceptText: {
  color: '#0F766E',
  fontSize: 13,
  fontWeight: '700',
},

denyButton: {
  borderColor: '#B91C1C',
  backgroundColor: '#FEF2F2',
},

denyText: {
  color: '#B91C1C',
  fontSize: 13,
  fontWeight: '700',
},

editButton: {
  borderColor: '#1D2A6F',
  backgroundColor: '#EFF6FF',
},

editText: {
  color: '#1D2A6F',
  fontSize: 13,
  fontWeight: '700',
},

});
