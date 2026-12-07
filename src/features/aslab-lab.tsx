import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { RoleScreen } from '../components/role-screen';
import { Action, FieldRow, SurfaceCard, UI, sheet } from '../components/presensi-ui';
import { useEffect, useRef, useState } from 'react';
import AslabMembers from './aslab-members';
import { Derived, Palette } from '../constants/design';
import {
    getCurrentLocation,
    normalizeLocationError,
    openAppLocationSettings,
    type LocationErrorCode,
} from '../services/lokasi';

import {
    ActivityIndicator,
    Modal,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';

import { UserHeader } from '../components/user-header';
import { useAuth } from '../context/auth-context';

import {
    useAslabCourses,
    useAslabLaboratories,
    useAslabLaboratorium,
    useAslabMutation,
    type AslabLaboratoriesSubscription,
} from '../hooks/use-aslab';

import {
    activateAslabLaboratorium,
    createAslabLaboratorium,
    deactivateAslabLaboratorium,
    updateAslabLaboratorium,
    validateAslabLaboratoriumInput,
    type AslabLaboratorium,
    type AslabLaboratoriumInput,
} from '../services/laboratorium';

type LabFormProps = {
  initial?: AslabLaboratorium;
  saving: boolean;
  isOnline: boolean;
  courses: readonly string[];
  coursesLoading: boolean;
  coursesError: string | null;
  onSubmit: (
    input: AslabLaboratoriumInput
  ) => Promise<void>;
  onCancel: () => void;
};

function parseNumber(value: string): number | null {
  const normalized = value.trim();

  if (!normalized) return null;

  if (!/^-?\d+(\.\d+)?$/.test(normalized)) {
    return NaN;
  }

  return Number(normalized);
}

export function LabForm({
  initial,
  saving,
  isOnline,
  courses,
  coursesLoading,
  coursesError,
  onSubmit,
  onCancel,
}: LabFormProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [selectedCourse, setSelectedCourse] = useState('');

  const [latitude, setLatitude] = useState(
    String(initial?.latitude ?? '')
  );

  const [longitude, setLongitude] = useState(
    String(initial?.longitude ?? '')
  );

  const [radius, setRadius] = useState(
    String(initial?.radiusMeters ?? '')
  );

  const [gracePeriod, setGracePeriod] = useState(
    String(initial?.gracePeriodMinutes ?? '')
  );

  const [fineAmount, setFineAmount] = useState(
    String(initial?.lateFineAmount ?? '')
  );

  const [error, setError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [locationErrorCode, setLocationErrorCode] = useState<LocationErrorCode | null>(null);
  const mountedRef = useRef(true);
  const locatingRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  async function handlePickCurrentGps() {
    if (saving || locatingRef.current) return;

    locatingRef.current = true;
    setLocating(true);
    setLocationError(null);
    setLocationErrorCode(null);
    setLocationNotice(null);

    try {
      const reading = await getCurrentLocation();
      if (!mountedRef.current) return;
      setLatitude(reading.latitude.toFixed(6));
      setLongitude(reading.longitude.toFixed(6));
      setError(null);
      setLocationNotice(
        `Koordinat GPS terisi otomatis (±${Math.round(reading.accuracy)} m).`,
      );
    } catch (err) {
      if (!mountedRef.current) return;
      const normalized = normalizeLocationError(err);
      setLocationError(normalized.message);
      setLocationErrorCode(normalized.code);
    } finally {
      locatingRef.current = false;
      if (mountedRef.current) {
        setLocating(false);
      }
    }
  }

  async function handleOpenLocationSettings() {
    const opened = await openAppLocationSettings();
    if (!opened && mountedRef.current) {
      setLocationError(
        'Tidak dapat membuka Pengaturan otomatis. Buka Pengaturan perangkat dan aktifkan izin Lokasi.',
      );
    }
  }

  const mataKuliah = initial
    ? initial.mataKuliah
    : courses.length === 1
      ? courses[0]
      : courses.includes(selectedCourse) ? selectedCourse : '';
  const courseAllowed = !coursesLoading && !coursesError &&
    Boolean(mataKuliah) && courses.includes(mataKuliah);
  const disabled = saving || !isOnline || !courseAllowed;

  async function handleSubmit() {
    if (disabled) return;

    setError(null);

    const input: AslabLaboratoriumInput = {
      name: name.trim(),
      mataKuliah,
      latitude: parseNumber(latitude),
      longitude: parseNumber(longitude),
      radiusMeters: parseNumber(radius),
      gracePeriodMinutes: parseNumber(gracePeriod) ?? NaN,
      lateFineAmount: parseNumber(fineAmount) ?? NaN,
    };

    const validationError =
      validateAslabLaboratoriumInput(input);

    if (validationError) {
      setError(validationError);
      return;
    }

    try {
      await onSubmit(input);
    } catch {
      setError(
        'Penyimpanan gagal. Periksa informasi kesalahan.'
      );
    }
  }

  const locationFields = [
    ['Latitude', latitude, setLatitude, '-6.200000'],
    ['Longitude', longitude, setLongitude, '106.816666'],
  ] as const;

  const policyFields = [
    ['Radius GPS (m)', radius, setRadius, '50'],
    ['Toleransi (menit)', gracePeriod, setGracePeriod, '10'],
    ['Denda tetap (Rp)', fineAmount, setFineAmount, '15000'],
  ] as const;

  return (
    <View style={{ gap: 10 }}>
      <View style={styles.card}>
        <Text style={sheet.label}>Mata kuliah</Text>
        {coursesLoading ? (
          <>
            <ActivityIndicator color={UI.primary} />
            <Text style={sheet.note}>Memuat penugasan mata kuliah...</Text>
          </>
        ) : coursesError ? (
          <Text accessibilityRole="alert" style={styles.errorText}>{coursesError}</Text>
        ) : courses.length === 0 ? (
          <Text accessibilityRole="alert" style={styles.errorText}>Belum ada mata kuliah yang ditugaskan kepada Aslab.</Text>
        ) : initial ? (
          <>
            <Text style={sheet.value}>{initial.mataKuliah}</Text>
            <Text style={sheet.note}>Mata kuliah tidak dapat diubah.</Text>
            {!courseAllowed && <Text accessibilityRole="alert" style={styles.errorText}>Laboratorium berada di luar penugasan Aslab.</Text>}
          </>
        ) : courses.length === 1 ? (
          <>
            <Text style={sheet.value}>{mataKuliah}</Text>
            <Text style={sheet.note}>Dipilih otomatis sesuai penugasan Aslab.</Text>
          </>
        ) : (
          <>
            <Text style={sheet.note}>Pilih mata kuliah sesuai penugasan Aslab.</Text>
            {courses.map((course) => {
              const selected = mataKuliah === course;
              return (
                <Pressable key={course} accessibilityRole="radio"
                  accessibilityState={{ checked: selected, disabled: saving || !isOnline }}
                  disabled={saving || !isOnline}
                  onPress={() => { setSelectedCourse(course); setError(null); }}
                  style={[selectorStyles.option, selected && selectorStyles.selected,
                    (saving || !isOnline) && styles.disabledButton]}>
                  <Text style={selectorStyles.name}>{course}</Text>
                  {selected && <Text style={selectorStyles.selectedText}>Mata kuliah terpilih</Text>}
                </Pressable>
              );
            })}
          </>
        )}
      </View>
      <View style={[sheet.panel, sheet.field, { paddingVertical: 2 }]}>
        <Text style={[sheet.label, { flexShrink: 0 }]}>Nama laboratorium</Text>
        <TextInput accessibilityLabel="Nama laboratorium" placeholder="Contoh: Lab Basis Data"
          placeholderTextColor={Derived.inkDisabled} value={name} onChangeText={setName}
          editable={!saving} style={[sheet.value, { flex: 1, minWidth: 0, minHeight: 44 }]} />
      </View>
      <View style={styles.gpsBox}>
        <Text style={styles.gpsTitle}>Koordinat Lokasi Laboratorium</Text>
        <Text style={sheet.note}>
          Gunakan GPS perangkat saat berada di laboratorium untuk mengisi latitude dan longitude secara otomatis.
        </Text>
        <Action
          title={locating ? 'Mengambil koordinat GPS...' : 'Ambil Koordinat GPS Saat Ini'}
          secondary
          busy={locating}
          disabled={saving || locating}
          onPress={() => { void handlePickCurrentGps(); }}
        />
        {locationNotice && (
          <Text accessibilityLiveRegion="polite" style={styles.gpsSuccessText}>
            ✓ {locationNotice}
          </Text>
        )}
        {locationError && (
          <View style={styles.errorCard} accessibilityRole="alert">
            <Text style={styles.errorText}>⚠ {locationError}</Text>
            {(locationErrorCode === 'permission_blocked' || locationErrorCode === 'gps_disabled') && (
              <Action
                title="Buka Pengaturan"
                secondary
                disabled={saving}
                onPress={() => { void handleOpenLocationSettings(); }}
              />
            )}
          </View>
        )}
      </View>
      {locationFields.map(([label, value, onChangeText, placeholder]) => (
        <View key={label} style={[sheet.panel, sheet.field, { paddingVertical: 2 }]}>
          <Text style={[sheet.label, { flexShrink: 0 }]}>{label}</Text>
          <TextInput accessibilityLabel={label} placeholder={placeholder}
            placeholderTextColor={Derived.inkDisabled} value={value} onChangeText={onChangeText}
            editable={!saving && !locating} keyboardType="numbers-and-punctuation"
            style={[sheet.value, { flex: 1, minWidth: 0, minHeight: 44 }]} />
        </View>
      ))}
      {policyFields.map(([label, value, onChangeText, placeholder]) => (
        <View key={label} style={[sheet.panel, sheet.field, { paddingVertical: 2 }]}>
          <Text style={[sheet.label, { flexShrink: 0 }]}>{label}</Text>
          <TextInput accessibilityLabel={label} placeholder={placeholder}
            placeholderTextColor={Derived.inkDisabled} value={value} onChangeText={onChangeText}
            editable={!saving} keyboardType="numbers-and-punctuation"
            style={[sheet.value, { flex: 1, minWidth: 0, minHeight: 44 }]} />
        </View>
      ))}
      {!isOnline && (
        <View style={styles.errorCard}>
          <Text style={styles.errorText}>
            Perangkat offline. Penyimpanan
            sementara dinonaktifkan.
          </Text>
        </View>
      )}

      {error && (
        <View
          style={styles.errorCard}
          accessibilityRole="alert"
        >
          <Text style={styles.errorText}>
            {error}
          </Text>
        </View>
      )}

      <Action title="Simpan laboratorium" disabled={disabled} busy={saving} onPress={handleSubmit} />
      <Action title="Batal" secondary disabled={saving} onPress={onCancel} />
    </View>
  );
}

type LabEditorProps = {
  lab?: AslabLaboratorium;
  onSaved: (labId: string) => void;
  onCancel: () => void;
};

export function LabEditor({
  lab,
  onSaved,
  onCancel,
}: LabEditorProps) {
  const { user } = useAuth();
  const uid = user?.role === 'aslab' ? user.uid : null;
  const courses = useAslabCourses(uid);
  const mutation = useAslabMutation();

  async function handleSave(
    input: AslabLaboratoriumInput,
  ): Promise<void> {
    const labId = await mutation.execute(async () => {
      if (!uid || courses.loading || courses.error || !courses.data.includes(input.mataKuliah)) {
        throw new Error('Mata kuliah berada di luar penugasan Aslab.');
      }
      if (lab) {
        if (input.mataKuliah !== lab.mataKuliah) {
          throw new Error('Mata kuliah laboratorium tidak dapat diubah.');
        }
        await updateAslabLaboratorium(lab.id, input);
        return lab.id;
      }

      return createAslabLaboratorium(input);
    });

    onSaved(labId);
  }

  return (
    <View style={styles.form}>
      {mutation.error && (
        <View
          style={styles.errorCard}
          accessibilityRole="alert"
        >
          <Text style={styles.errorText}>
            {mutation.error}
          </Text>
        </View>
      )}

      <LabForm
        key={JSON.stringify([uid, lab?.id ?? 'new'])}
        initial={lab}
        saving={mutation.saving}
        isOnline={mutation.isOnline}
        courses={courses.data}
        coursesLoading={courses.loading}
        coursesError={courses.error}
        onSubmit={handleSave}
        onCancel={onCancel}
      />
    </View>
  );
}

type LabStatusControlProps = {
  lab: AslabLaboratorium;
};

export function LabStatusControl({
  lab,
}: LabStatusControlProps) {
  const mutation = useAslabMutation();

  const [pending, setPending] = useState<
    'activate' | 'deactivate' | null
  >(null);

  const disabled =
    mutation.saving || !mutation.isOnline;

  function openConfirmation() {
    if (disabled) return;

    mutation.clearError();

    setPending(
      lab.active ? 'deactivate' : 'activate',
    );
  }

  function closeConfirmation() {
    if (mutation.saving) return;

    setPending(null);
    mutation.clearError();
  }

  async function confirmStatusChange() {
    if (!pending || disabled) return;

    try {
      await mutation.execute(async () => {
        if (pending === 'deactivate') {
          await deactivateAslabLaboratorium(lab.id);
        } else {
          await activateAslabLaboratorium(lab.id);
        }
      });

      setPending(null);
    } catch {
      // Kesalahan ditampilkan melalui mutation.error.
    }
  }

  return (
    <View style={styles.form}>
      <Action secondary title={lab.active ? 'Nonaktifkan lab' : 'Aktifkan lab'} onPress={openConfirmation} disabled={disabled} />
      <Modal
        visible={pending !== null}
        transparent
        animationType="fade"
        onRequestClose={closeConfirmation}
      >
        <View style={statusStyles.backdrop}>
          <View style={statusStyles.modalCard}>
            <Text style={styles.title}>
              {pending === 'deactivate'
                ? 'Konfirmasi Penonaktifan'
                : 'Konfirmasi Aktivasi'}
            </Text>

            <Text style={statusStyles.message}>
              {pending === 'deactivate'
                ? `Nonaktifkan laboratorium "${lab.name}"? Data laboratorium tidak akan dihapus.`
                : `Aktifkan laboratorium "${lab.name}"? Pastikan seluruh konfigurasi telah lengkap.`}
            </Text>

            {!mutation.isOnline && (
              <Text style={styles.errorText}>
                Tidak ada koneksi internet.
              </Text>
            )}

            {mutation.error && (
              <View
                style={styles.errorCard}
                accessibilityRole="alert"
              >
                <Text style={styles.errorText}>
                  {mutation.error}
                </Text>
              </View>
            )}

            <View style={styles.actionRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{
                  disabled: mutation.saving,
                }}
                disabled={mutation.saving}
                onPress={closeConfirmation}
                style={[
                  styles.cancelButton,
                  mutation.saving &&
                    styles.disabledButton,
                ]}
              >
                <Text style={styles.cancelText}>
                  Batal
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityState={{
                  disabled,
                  busy: mutation.saving,
                }}
                disabled={disabled}
                onPress={() => {
                  void confirmStatusChange();
                }}
                style={[
                  styles.saveButton,
                  {
                    backgroundColor:
                      pending === 'deactivate'
                        ? Palette.navy
                        : Palette.orange,
                  },
                  disabled && styles.disabledButton,
                ]}
              >
                <Text style={styles.saveText}>
                  {mutation.saving
                    ? 'Memproses...'
                    : pending === 'deactivate'
                      ? 'Nonaktifkan'
                      : 'Aktifkan'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const statusStyles = StyleSheet.create({
  statusButton: {
    minHeight: 44,
    borderRadius: 11,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(22, 32, 83, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },

  modalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: Palette.white,
    borderRadius: 16,
    padding: 18,
    gap: 14,
  },

  message: {
    fontSize: 13,
    lineHeight: 20,
    color: Derived.inkSecondary,
  },
});
type LaboratorySelectorProps = {
  laboratories: readonly AslabLaboratorium[];
  selectedLabId: string | null;
  onSelect: (labId: string) => void;
  disabled?: boolean;
  activeOnly?: boolean;
};

export function LaboratorySelector({
  laboratories,
  selectedLabId,
  onSelect,
  disabled = false,
  activeOnly = false,
}: LaboratorySelectorProps) {
  const options = laboratories.filter(
    (lab) => !activeOnly || lab.active,
  );

  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>
        Pilih Laboratorium
      </Text>

      {options.length === 0 && (
        <Text style={pageStyles.description}>
          Tidak ada laboratorium yang tersedia.
        </Text>
      )}

      {options.map((lab) => {
        const selected = selectedLabId === lab.id;

        return (
          <Pressable
            key={lab.id}
            accessibilityRole="radio"
            accessibilityState={{
              checked: selected,
              disabled,
            }}
            disabled={disabled}
            onPress={() => onSelect(lab.id)}
            style={[
              selectorStyles.option,
              selected && selectorStyles.selected,
              disabled && styles.disabledButton,
            ]}
          >
            <View style={selectorStyles.header}>
              <Text style={selectorStyles.name}>
                {lab.name}
              </Text>

              <Text
                style={[
                  pageStyles.status,
                  {
                    color: lab.active
                      ? Derived.orangeDark
                      : Derived.inkSecondary,
                  },
                ]}
              >
                {lab.active ? '● Aktif' : '■ Nonaktif'}
              </Text>
            </View>

            <Text style={pageStyles.description}>
              {lab.mataKuliah || 'Mata kuliah belum diatur'}
            </Text>

            {selected && (
              <Text style={selectorStyles.selectedText}>
                Laboratorium terpilih
              </Text>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const selectorStyles = StyleSheet.create({
  option: {
    borderWidth: 1,
    borderColor: Derived.borderTint,
    borderRadius: 12,
    backgroundColor: Palette.white,
    padding: 12,
    minHeight: 64,
    gap: 6,
  },

  selected: {
    borderColor: Palette.navy,
    backgroundColor: Derived.skyTint,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },

  name: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    fontWeight: '700',
    color: Palette.navy,
  },

  selectedText: {
    fontSize: 12,
    fontWeight: '600',
    color: Palette.navy,
  },
});
type AslabLabScreenProps = {
  subscribeLaboratories?: AslabLaboratoriesSubscription | null;
  scopeKey?: string | null;
};

export default function AslabLabScreen({
  subscribeLaboratories = null,
  scopeKey = null,
}: AslabLabScreenProps) {
  const { user } = useAuth();
  const authorized = user?.role === 'aslab';
  const { labId, view } = useLocalSearchParams<{ labId?: string; view?: string }>();
  const linkedId = typeof labId === 'string' ? labId.trim() || null : null;
  const membersView = view === 'members';

  return (
    <AslabLabContent
      key={JSON.stringify([
        authorized ? user.uid : null, scopeKey, linkedId, membersView,
      ])}
      linkedId={linkedId}
      membersView={membersView}
      subscribeLaboratories={subscribeLaboratories}
      scopeKey={scopeKey}
    />
  );
}

function AslabLabContent({
  subscribeLaboratories = null,
  scopeKey = null,
  linkedId, membersView,
}: AslabLabScreenProps & { linkedId: string | null; membersView: boolean }) {
  const { user } = useAuth();

  const router = useRouter();
  const [pendingId, setPendingId] = useState(linkedId);
  const [selectedLabId, setSelectedLabId] = useState<string | null>(null);
  const [mode, setMode] = useState<'view' | 'create' | 'edit' | 'members' | 'add'>('view');

  const authorized =
    user !== null &&
    user !== undefined &&
    String(user.role) === 'aslab';

  const laboratoryList = useAslabLaboratories(
    authorized ? subscribeLaboratories : null,
    authorized ? scopeKey : null,
  );
  const scopeReady = authorized && laboratoryList.available && !laboratoryList.loading && !laboratoryList.error;
  // Scope changes publish an empty list first. Never subscribe using the URL alone.
  if (pendingId && scopeReady && laboratoryList.data.some(lab => lab.id === pendingId)) {
    setSelectedLabId(pendingId);
    setPendingId(null);
    setMode(membersView ? 'members' : 'view');
  }
  const allowed = scopeReady && laboratoryList.data.some(lab => lab.id === selectedLabId);
  const effectiveLabId = allowed ? selectedLabId : null;
  if (selectedLabId !== null && !laboratoryList.loading && !allowed) {
    setSelectedLabId(null);
    setMode('view');
  }

  const {
    data: lab,
    loading,
    error,
    retry: retryLab,
  } = useAslabLaboratorium(
    effectiveLabId,
  );

  function handleSaved(labId: string) {
    setSelectedLabId(laboratoryList.data.some((item) => item.id === labId) ? labId : null);
    setMode('view');
  }

  if (!authorized) {
    return (
      <SafeAreaView
        style={pageStyles.screen}
        edges={['bottom']}
      >
        {user && <UserHeader />}

        <View style={pageStyles.container}>
          <Text style={styles.title}>
            Akses Terbatas
          </Text>

          <Text style={pageStyles.description}>
            Halaman ini hanya tersedia bagi Aslab.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const title = mode === 'edit' || mode === 'create' ? 'Form laboratorium' : mode === 'add' ? 'Tambah anggota' : mode === 'members' ? 'Anggota laboratorium' : effectiveLabId ? 'Detail laboratorium' : 'Laboratorium';
  function back() {
    if (mode === 'add') setMode('members');
    else if (mode !== 'view') setMode('view');
    else setSelectedLabId(null);
  }
  return <RoleScreen role="aslab" active="lab" title={title} back={selectedLabId || mode !== 'view' ? back : undefined}>
    {mode === 'create' ? <LabEditor onSaved={handleSaved} onCancel={back} /> : !laboratoryList.available ? <Text style={sheet.note}>Sumber daftar laboratorium belum terhubung.</Text> : laboratoryList.loading || loading ? <ActivityIndicator color={UI.primary} /> : laboratoryList.error || error ? <>
      <Text accessibilityRole="alert" style={sheet.alert}>{laboratoryList.error || error}</Text>
      {error && retryLab && <Action title="Coba lagi" secondary onPress={retryLab} />}
    </> : allowed && lab && lab.id === effectiveLabId ? (
      mode === 'edit' ? <LabEditor key={lab.id} lab={lab} onSaved={handleSaved} onCancel={back} /> : mode === 'members' || mode === 'add' ? <>
        <FieldRow label="Laboratorium" value={lab.name} />
        <AslabMembers key={lab.id} labId={lab.id} active={lab.active} laboratories={laboratoryList.data} adding={mode === 'add'} onAdd={() => setMode('add')} onList={() => setMode('members')} />
      </> : <>
        <FieldRow label="Laboratorium" value={[lab.name,lab.mataKuliah].filter(Boolean).join(' · ')} />
        <SurfaceCard title="Lokasi & radius" icon="pin" subtitle={`${lab.latitude ?? '—'}, ${lab.longitude ?? '—'} · Radius ${lab.radiusMeters ?? '—'} m`} pillLabel={lab.active?'Aktif':'Nonaktif'} pillTone={lab.active?'success':'neutral'} />
        <SurfaceCard title="Kebijakan presensi" icon="check" subtitle={`Toleransi ${lab.gracePeriodMinutes ?? '—'} menit · Denda ${lab.lateFineAmount == null ? 'belum diatur' : 'Rp'+lab.lateFineAmount.toLocaleString('id-ID')}`} />
        <Action title="Ubah konfigurasi" onPress={() => setMode('edit')} />
        <Action title="Lihat di Peta Lab" secondary onPress={() => router.push({ pathname: '/maps', params: { labId: lab.id } } as Href)} />
        <Action title="Lihat anggota" secondary onPress={() => setMode('members')} />
        <LabStatusControl key={lab.id} lab={lab} />
      </>
    ) : <>
      {allowed && !lab && <Text style={sheet.note}>Detail laboratorium tidak tersedia.</Text>}
      {membersView && <Text style={sheet.note}>Pilih laboratorium untuk melihat anggotanya.</Text>}
      {laboratoryList.data.map(item => <SurfaceCard key={item.id} icon="lab" title={item.name} subtitle={[item.mataKuliah,item.radiusMeters != null && `Radius ${item.radiusMeters} m`].filter(Boolean).join(' · ')}
        pillLabel={item.active?'Aktif':'Nonaktif'} pillTone={item.active?'success':'neutral'} onPress={() => { setPendingId(null); setSelectedLabId(item.id); setMode(membersView ? 'members' : 'view'); }} />)}
      {!laboratoryList.data.length && <Text style={sheet.note}>Belum ada laboratorium dalam penugasan.</Text>}
      <Action title="Tambah laboratorium" onPress={() => { setPendingId(null); setMode('create'); }} />
      <Action title="Bulk Insert" secondary onPress={() => router.push('/aslab-bulk')} />
    </>}
  </RoleScreen>;
}

const pageStyles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Derived.surfaceAlt,
  },

  container: {
    padding: 16,
    paddingBottom: 44,
    gap: 14,
  },

  hero: {
    backgroundColor: Palette.navy,
    borderRadius: 14,
    padding: 18,
    gap: 8,
  },

  heroTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: Palette.white,
  },

  heroDescription: {
    fontSize: 13,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.75)',
  },

  description: {
    fontSize: 13,
    lineHeight: 20,
    color: Derived.inkSecondary,
  },

  detailHeader: {
    gap: 6,
  },

  status: {
    fontSize: 13,
    fontWeight: '700',
  },

  detailRow: {
    gap: 5,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Derived.navyTint,
  },

  detailValue: {
    fontSize: 14,
    color: Palette.navy,
  },
});

const styles = StyleSheet.create({
  form: {
    gap: 12,
  },

  title: {
    fontSize: 20,
    fontWeight: '700',
    color: Palette.navy,
  },

  card: {
    backgroundColor: Palette.white,
    borderWidth: 1,
    borderColor: Derived.navyTint,
    borderRadius: 14,
    padding: 14,
    gap: 12,
  },

  gpsBox: {
    backgroundColor: Derived.skyTint,
    borderWidth: 1,
    borderColor: Derived.skyBorder,
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },

  gpsTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Palette.navy,
  },

  gpsSuccessText: {
    fontSize: 13,
    fontWeight: '600',
    color: Palette.navy,
    lineHeight: 18,
  },

  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Palette.navy,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: Derived.navyTint,
  },

  field: {
    gap: 6,
  },

  label: {
    fontSize: 13,
    fontWeight: '600',
    color: Derived.inkSecondary,
  },

  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: Derived.borderTint,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: Palette.white,
    color: Palette.navy,
    fontSize: 14,
  },

  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },

  cancelButton: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1,
    borderColor: Derived.borderTint,
    backgroundColor: Derived.navyTint,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },

  cancelText: {
    fontSize: 14,
    fontWeight: '700',
    color: Palette.navy,
  },

  saveButton: {
    flex: 1,
    minHeight: 48,
    backgroundColor: Palette.orange,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },

  saveText: {
    fontSize: 14,
    fontWeight: '700',
    color: Palette.white,
  },

  disabledButton: {
    opacity: 0.5,
  },

  errorCard: {
    backgroundColor: Derived.orangeTint,
    borderWidth: 1,
    borderColor: Derived.orangeBorder,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },

  errorText: {
    fontSize: 13,
    fontWeight: '600',
    color: Palette.navy,
    lineHeight: 18,
  },
});