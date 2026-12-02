import { useState } from 'react';
import AslabMembers from './aslab-members';

import {
    ActivityIndicator,
    Modal,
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

import {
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
  onSubmit,
  onCancel,
}: LabFormProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [mataKuliah, setMataKuliah] = useState(
    initial?.mataKuliah ?? ''
  );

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

  const disabled = saving || !isOnline;

  async function handleSubmit() {
    if (disabled) return;

    setError(null);

    const input: AslabLaboratoriumInput = {
      name: name.trim(),
      mataKuliah: mataKuliah.trim(),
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

  const sections = [
    {
      title: 'Identitas Laboratorium',
      fields: [
        {
          label: 'Nama laboratorium',
          value: name,
          setter: setName,
          placeholder: 'Nama laboratorium',
        },
        {
          label: 'Mata kuliah',
          value: mataKuliah,
          setter: setMataKuliah,
          placeholder: 'Nama mata kuliah',
        },
      ],
    },
    {
      title: 'Konfigurasi Lokasi',
      fields: [
        {
          label: 'Latitude',
          value: latitude,
          setter: setLatitude,
          placeholder: 'Koordinat latitude',
        },
        {
          label: 'Longitude',
          value: longitude,
          setter: setLongitude,
          placeholder: 'Koordinat longitude',
        },
        {
          label: 'Radius GPS (meter)',
          value: radius,
          setter: setRadius,
          placeholder: 'Radius presensi',
        },
      ],
    },
    {
      title: 'Konfigurasi Keterlambatan',
      fields: [
        {
          label: 'Toleransi keterlambatan (menit)',
          value: gracePeriod,
          setter: setGracePeriod,
          placeholder: 'Jumlah menit',
        },
        {
          label: 'Nominal denda (Rp)',
          value: fineAmount,
          setter: setFineAmount,
          placeholder: 'Nominal dalam rupiah',
        },
      ],
    },
  ];

  return (
    <View style={styles.form}>
      <Text style={styles.title}>
        {initial
          ? 'Edit Laboratorium'
          : 'Tambah Laboratorium'}
      </Text>

      {sections.map((section) => (
        <View
          key={section.title}
          style={styles.card}
        >
          <Text style={styles.sectionTitle}>
            {section.title}
          </Text>

          {section.fields.map((field) => (
            <View
              key={field.label}
              style={styles.field}
            >
              <Text style={styles.label}>
                {field.label}
              </Text>

              <TextInput
                accessibilityLabel={field.label}
                style={styles.input}
                value={field.value}
                onChangeText={field.setter}
                placeholder={field.placeholder}
                placeholderTextColor="#A5AAC5"
                editable={!saving}
              />
            </View>
          ))}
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

      <View style={styles.actionRow}>
        <Pressable
          accessibilityRole="button"
          disabled={saving}
          onPress={onCancel}
          style={[
            styles.cancelButton,
            saving && styles.disabledButton,
          ]}
        >
          <Text style={styles.cancelText}>
            Batal
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={() => {
            void handleSubmit();
          }}
          style={[
            styles.saveButton,
            disabled && styles.disabledButton,
          ]}
        >
          <Text style={styles.saveText}>
            {saving ? 'Menyimpan...' : 'Simpan'}
          </Text>
        </Pressable>
      </View>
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
  const mutation = useAslabMutation();

  async function handleSave(
    input: AslabLaboratoriumInput,
  ): Promise<void> {
    const labId = await mutation.execute(async () => {
      if (lab) {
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
        key={lab?.id ?? 'new'}
        initial={lab}
        saving={mutation.saving}
        isOnline={mutation.isOnline}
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
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={openConfirmation}
        style={[
          statusStyles.statusButton,
          {
            backgroundColor: lab.active
              ? '#1D2A6F'
              : '#E0461C',
          },
          disabled && styles.disabledButton,
        ]}
      >
        <Text style={styles.saveText}>
          {lab.active
            ? 'Nonaktifkan Laboratorium'
            : 'Aktifkan Laboratorium'}
        </Text>
      </Pressable>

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
                        ? '#1D2A6F'
                        : '#E0461C',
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
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },

  modalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 18,
    gap: 14,
  },

  message: {
    fontSize: 13,
    lineHeight: 20,
    color: '#3D4883',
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
                      ? '#E0461C'
                      : '#1D2A6F',
                  },
                ]}
              >
                {lab.active ? 'Aktif' : 'Nonaktif'}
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
    borderColor: '#DDE0EE',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    padding: 12,
    minHeight: 64,
    gap: 6,
  },

  selected: {
    borderColor: '#1D2A6F',
    backgroundColor: '#E8EAF1',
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
    color: '#1D2A6F',
  },

  selectedText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1D2A6F',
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

  const authorized =
    !!user && String(user.role) === 'aslab';

  return (
    <AslabLabContent
      key={JSON.stringify([
        authorized ? user.uid : null,
        scopeKey,
      ])}
      subscribeLaboratories={subscribeLaboratories}
      scopeKey={scopeKey}
    />
  );
}

function AslabLabContent({
  subscribeLaboratories = null,
  scopeKey = null,
}: AslabLabScreenProps) {
  const { user } = useAuth();

  const [selectedLabId, setSelectedLabId] =
    useState<string | null>(null);

  const [mode, setMode] = useState<
    'view' | 'create' | 'edit'
  >('view');

  const authorized =
    user !== null &&
    user !== undefined &&
    String(user.role) === 'aslab';

  const laboratoryList = useAslabLaboratories(
    authorized ? subscribeLaboratories : null,
    authorized ? scopeKey : null,
  );
  const allowed = authorized && laboratoryList.available &&
    !laboratoryList.loading && !laboratoryList.error &&
    laboratoryList.data.some((item) => item.id === selectedLabId);
  const effectiveLabId = allowed ? selectedLabId : null;
  if (selectedLabId !== null && !allowed) {
    setSelectedLabId(null);
    if (mode === 'edit') setMode('view');
  }

  const {
    data: lab,
    loading,
    error,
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

  return (
    <SafeAreaView
      style={pageStyles.screen}
      edges={['bottom']}
    >
      <UserHeader />

      <ScrollView
        contentContainerStyle={pageStyles.container}
        keyboardShouldPersistTaps="handled"
      >
        <View style={pageStyles.hero}>
          <Text style={pageStyles.heroTitle}>
            Kelola Laboratorium
          </Text>

          <Text style={pageStyles.heroDescription}>
            Pengelolaan identitas, lokasi, dan
            konfigurasi presensi laboratorium.
          </Text>
        </View>

        {mode === 'create' && (
          <LabEditor
            key="create"
            onSaved={handleSaved}
            onCancel={() => setMode('view')}
          />
        )}

        {mode === 'edit' && allowed && lab && !loading && !error && (
          <LabEditor
            key={`edit-${lab.id}`}
            lab={lab}
            onSaved={handleSaved}
            onCancel={() => setMode('view')}
          />
        )}

        {mode === 'edit' && allowed && (loading || error || !lab) && (
          <View style={styles.card}>
            {loading ? (
              <>
                <ActivityIndicator color="#1D2A6F" />
                <Text style={pageStyles.description}>
                  Memuat data laboratorium...
                </Text>
              </>
            ) : error ? (
              <Text
                accessibilityRole="alert"
                style={styles.errorText}
              >
                {error}
              </Text>
            ) : (
              <Text style={pageStyles.description}>
                Data laboratorium tidak tersedia.
              </Text>
            )}

            <Pressable
              accessibilityRole="button"
              style={styles.cancelButton}
              onPress={() => setMode('view')}
            >
              <Text style={styles.cancelText}>
                Kembali
              </Text>
            </Pressable>
          </View>
        )}

        {(mode === 'view' || (mode === 'edit' && !allowed)) && (
          <>
            <Pressable
              accessibilityRole="button"
              style={styles.saveButton}
              onPress={() => setMode('create')}
            >
              <Text style={styles.saveText}>
                + Tambah Laboratorium
              </Text>
            </Pressable>

            {!laboratoryList.available && (
              <Text style={pageStyles.description}>
                Sumber daftar laboratorium belum terhubung.
              </Text>
            )}
            {laboratoryList.loading && (
              <ActivityIndicator color="#1D2A6F" />
            )}
            {laboratoryList.error && (
              <Text style={styles.errorText} accessibilityRole="alert">
                {laboratoryList.error}
              </Text>
            )}
            {laboratoryList.available && !laboratoryList.loading && !laboratoryList.error && (
              <LaboratorySelector
                laboratories={laboratoryList.data}
                selectedLabId={effectiveLabId}
                onSelect={(id) => {
                  setSelectedLabId(id);
                  setMode('view');
                }}
              />
            )}

            {loading && (
              <View style={styles.card}>
                <ActivityIndicator
                  color="#1D2A6F"
                />
                <Text style={pageStyles.description}>
                  Memuat data laboratorium...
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

            {!loading && !error && !lab && (
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>
                  Belum Ada Laboratorium Dipilih
                </Text>

                <Text style={pageStyles.description}>
                  Pilih laboratorium dari daftar yang tersedia.
                </Text>
              </View>
            )}

            {!loading && !error && lab && (
              <View style={styles.card}>
                <View style={pageStyles.detailHeader}>
                  <Text style={styles.title}>
                    {lab.name}
                  </Text>

                  <Text
                    style={[
                      pageStyles.status,
                      {
                        color: lab.active
                          ? '#E0461C'
                          : '#1D2A6F',
                      },
                    ]}
                  >
                    {lab.active
                      ? 'Aktif'
                      : 'Nonaktif'}
                  </Text>
                </View>

                {[
                  ['Mata kuliah', lab.mataKuliah],
                  ['Latitude', lab.latitude],
                  ['Longitude', lab.longitude],
                  ['Radius GPS (m)', lab.radiusMeters],
                  [
                    'Toleransi (menit)',
                    lab.gracePeriodMinutes,
                  ],
                  [
                    'Nominal denda (Rp)',
                    lab.lateFineAmount,
                  ],
                ].map(([label, value]) => (
                  <View
                    key={String(label)}
                    style={pageStyles.detailRow}
                  >
                    <Text style={styles.label}>
                      {label}
                    </Text>

                    <Text style={pageStyles.detailValue}>
                      {value === null || value === ''
                        ? 'Belum diatur'
                        : String(value)}
                    </Text>
                  </View>
                ))}

                <Pressable
                  accessibilityRole="button"
                  style={styles.cancelButton}
                  onPress={() => setMode('edit')}
                >
                  <Text style={styles.cancelText}>
                    Edit Laboratorium
                  </Text>
                </Pressable>

                <LabStatusControl
  key={lab.id}
  lab={lab}
/>

<AslabMembers
  key={`members-${lab.id}`}
  labId={lab.id}
  active={lab.active}
  laboratories={laboratoryList.data}
/>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const pageStyles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F6F7FB',
  },

  container: {
    padding: 16,
    paddingBottom: 44,
    gap: 14,
  },

  hero: {
    backgroundColor: '#1D2A6F',
    borderRadius: 12,
    padding: 18,
    gap: 8,
  },

  heroTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  heroDescription: {
    fontSize: 13,
    lineHeight: 20,
    color: '#EDEEF3',
  },

  description: {
    fontSize: 13,
    lineHeight: 20,
    color: '#6A72A0',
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
    borderBottomColor: '#DDE0EE',
  },

  detailValue: {
    fontSize: 14,
    color: '#1D2A6F',
  },
});

const styles = StyleSheet.create({
  form: {
    gap: 12,
  },

  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1D2A6F',
  },

  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DDE0EE',
    borderRadius: 12,
    padding: 14,
    gap: 12,
  },

  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1D2A6F',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#DDE0EE',
  },

  field: {
    gap: 6,
  },

  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#3D4883',
  },

  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: '#DDE0EE',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#F6F7FB',
    color: '#1D2A6F',
    fontSize: 14,
  },

  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },

  cancelButton: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderColor: '#DDE0EE',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },

  cancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#3D4883',
  },

  saveButton: {
    flex: 1,
    minHeight: 44,
    backgroundColor: '#1D2A6F',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },

  saveText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  disabledButton: {
    opacity: 0.5,
  },

  errorCard: {
    backgroundColor: '#EDEEF3',
    borderWidth: 1,
    borderColor: '#DDE0EE',
    borderRadius: 12,
    padding: 12,
  },

  errorText: {
    fontSize: 13,
    color: '#1D2A6F',
    lineHeight: 18,
  },
});
