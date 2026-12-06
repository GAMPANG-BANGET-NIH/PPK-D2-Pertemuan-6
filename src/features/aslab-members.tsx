
import { useRef, useState } from 'react';

import {
  Action,
  Chips,
  SurfaceCard,
  UI,
  sheet,
} from '../components/presensi-ui';

import {
  ActivityIndicator,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  collection,
  getDocsFromServer,
  limit,
  query,
  where,
} from 'firebase/firestore';

import { db } from '../lib/firebase';

import {
  useAslabMutation,
  useLabMembers,
} from '../hooks/use-aslab';

import {
  addLabMember,
  validateLabMemberInput,
  type LabMemberInput,
  type LabMemberRole,
} from '../services/aslab';

import AslabMemberTransfer from './aslab-member-transfer';

import type {
  AslabLaboratorium,
} from '../services/laboratorium';

type AslabMembersProps = {
  adding: boolean;
  onAdd: () => void;
  onList: () => void;
  labId: string;
  active: boolean;
  laboratories?: AslabLaboratorium[];
};

type MemberPreview = {
  email: string;
  role: LabMemberRole;
  labId: string;
  input: LabMemberInput;
};

// Pencarian profil saja, tanpa menulis ke Firestore.
async function findMemberByEmail(
  email: string,
  role: LabMemberRole,
): Promise<LabMemberInput> {
  const snapshot = await getDocsFromServer(
    query(
      collection(db, 'users'),
      where('email', '==', email),
      limit(2),
    ),
  );

  if (snapshot.empty) {
    throw new Error(
      'Pengguna dengan email tersebut tidak ditemukan.',
    );
  }

  if (snapshot.size > 1) {
    throw new Error(
      'Email terdaftar pada lebih dari satu profil.',
    );
  }

  const userDoc = snapshot.docs[0];
  const profile = userDoc.data();

  if (profile.role !== role) {
    throw new Error(
      `Role pengguna tidak sesuai. Pilih email ${
        role === 'praktikan'
          ? 'Praktikan'
          : 'Asprak'
      }.`,
    );
  }

  const input: LabMemberInput = {
    uid: userDoc.id,

    name:
      typeof profile.name === 'string'
        ? profile.name.trim()
        : '',

    ...(role === 'praktikan'
      ? {
          classId:
            typeof profile.classId === 'string'
              ? profile.classId.trim()
              : '',
        }
      : {}),
  };

  const error = validateLabMemberInput(
    input,
    role,
  );

  if (error) {
    throw new Error(error);
  }

  return input;
}

export default function AslabMembers({
  labId,
  active,
  laboratories = [],
  adding,
  onAdd,
  onList,
}: AslabMembersProps) {
  const [role, setRole] =
    useState<LabMemberRole>('praktikan');

  const [email, setEmail] = useState('');

  const [preview, setPreview] =
    useState<MemberPreview | null>(null);

  const [searching, setSearching] =
    useState(false);

  const [validationError, setValidationError] =
    useState<string | null>(null);

  const [success, setSuccess] =
    useState<string | null>(null);

  // Mencegah aksi ganda sebelum React selesai render.
  const actionLock = useRef(false);

  const members = useLabMembers(labId, role);
  const mutation = useAslabMutation();

  const busy = searching || mutation.saving;

  const disabled =
    busy ||
    !mutation.isOnline ||
    !active;

  const validPreview =
    preview !== null &&
    preview.labId === labId &&
    preview.role === role &&
    preview.email === email.trim().toLowerCase();

  function resetForm() {
    setEmail('');
    setPreview(null);
    setValidationError(null);
    setSuccess(null);
    mutation.clearError();
  }

  function changeRole(nextRole: LabMemberRole) {
    if (busy || actionLock.current) return;

    setRole(nextRole);
    resetForm();
  }

  function handleEmailChange(value: string) {
    if (busy || actionLock.current) return;

    setEmail(value);
    setPreview(null);
    setValidationError(null);
    setSuccess(null);
    mutation.clearError();
  }

  function handleOpenForm() {
    if (disabled || actionLock.current) return;

    resetForm();
    onAdd();
  }

  function handleCancel() {
    if (busy || actionLock.current) return;

    resetForm();
    onList();
  }

  // TAHAP 1: Cari pengguna dan tampilkan preview.
  // Tidak ada penulisan data anggota pada tahap ini.
  async function handleSearch() {
    if (disabled || actionLock.current) return;

    setPreview(null);
    setValidationError(null);
    setSuccess(null);
    mutation.clearError();

    const normalizedEmail =
      email.trim().toLowerCase();

    if (!normalizedEmail) {
      setValidationError(
        'Email pengguna wajib diisi.',
      );
      return;
    }

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        normalizedEmail,
      )
    ) {
      setValidationError(
        'Format email tidak valid.',
      );
      return;
    }

    actionLock.current = true;
    setSearching(true);

    try {
      await mutation.execute(async () => {
        const input = await findMemberByEmail(
          normalizedEmail,
          role,
        );

        if (
          members.data.some(
            (member) => member.uid === input.uid,
          )
        ) {
          throw new Error(
            'Pengguna sudah menjadi anggota laboratorium ini.',
          );
        }

        setPreview({
          email: normalizedEmail,
          role,
          labId,
          input,
        });
      });
    } catch {
      setPreview(null);
      // Error ditampilkan melalui mutation.error.
    } finally {
      setSearching(false);
      actionLock.current = false;
    }
  }

  // TAHAP 2: Konfirmasi identitas dan simpan.
  async function handleConfirmAdd() {
    if (
      disabled ||
      actionLock.current ||
      !preview ||
      !validPreview
    ) {
      return;
    }

    const confirmed = preview;

    setValidationError(null);
    setSuccess(null);
    mutation.clearError();

    actionLock.current = true;

    try {
      await mutation.execute(async () => {
        // Baca ulang profil dari server sebelum menyimpan.
        const latestInput = await findMemberByEmail(
          confirmed.email,
          confirmed.role,
        );

        const identityChanged =
          latestInput.uid !== confirmed.input.uid ||
          latestInput.name !== confirmed.input.name ||
          latestInput.classId !==
            confirmed.input.classId;

        if (identityChanged) {
          setPreview(null);

          throw new Error(
            'Data pengguna telah berubah. Silakan cari ulang dan konfirmasi kembali.',
          );
        }

        // Service tetap melakukan validasi akhir:
        // kewenangan Aslab, lab aktif, role,
        // kelas, dan anggota ganda.
        await addLabMember(
          confirmed.labId,
          confirmed.role,
          latestInput,
        );
      });

      setEmail('');
      setPreview(null);
      setSuccess(
        'Anggota berhasil ditambahkan.',
      );

      onList();
    } catch {
      // Error ditampilkan melalui mutation.error.
    } finally {
      actionLock.current = false;
    }
  }

  return (
    <>
      <Chips
        value={role}
        onChange={changeRole}
        items={[
          {
            key: 'praktikan',
            label: 'Praktikan',
          },
          {
            key: 'asprak',
            label: 'Asprak',
          },
        ]}
      />

      {adding ? (
        <>
          <View style={sheet.panel}>
            <Text style={sheet.label}>
              Email pengguna
            </Text>

            <TextInput
              accessibilityLabel="Email pengguna"
              placeholder="nama@praktikum.test"
              placeholderTextColor={UI.inkMuted}
              editable={!disabled}
              value={email}
              onChangeText={handleEmailChange}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              style={{
                fontSize: 16,
                color: UI.ink,
                minHeight: 36,
              }}
            />
          </View>

          <Text style={sheet.note}>
            Masukkan email{' '}
            {role === 'praktikan'
              ? 'Praktikan'
              : 'Asprak'}{' '}
            yang telah terdaftar. Cari pengguna
            dan periksa identitasnya sebelum
            menyimpan.
          </Text>

          <Action
            title={
              validPreview
                ? 'Cari ulang pengguna'
                : 'Cari pengguna'
            }
            disabled={disabled}
            busy={searching}
            onPress={handleSearch}
          />

          {preview && validPreview && (
            <>
              <View
                style={[
                  sheet.panel,
                  { gap: 12 },
                ]}
              >
                <Text style={sheet.label}>
                  Pengguna ditemukan
                </Text>

                <SurfaceCard
                  icon="user"
                  title={preview.input.name}
                  subtitle={
                    preview.role === 'praktikan'
                      ? 'Praktikan'
                      : 'Asprak'
                  }
                />

                <View style={{ gap: 4 }}>
                  <Text style={sheet.label}>
                    Nama lengkap
                  </Text>

                  <Text
                    style={{
                      fontSize: 15,
                      color: UI.ink,
                    }}
                  >
                    {preview.input.name}
                  </Text>
                </View>

                <View style={{ gap: 4 }}>
                  <Text style={sheet.label}>
                    Email
                  </Text>

                  <Text
                    style={{
                      fontSize: 15,
                      color: UI.ink,
                    }}
                  >
                    {preview.email}
                  </Text>
                </View>

                <View style={{ gap: 4 }}>
                  <Text style={sheet.label}>
                    Peran
                  </Text>

                  <Text
                    style={{
                      fontSize: 15,
                      color: UI.ink,
                    }}
                  >
                    {preview.role === 'praktikan'
                      ? 'Praktikan'
                      : 'Asprak'}
                  </Text>
                </View>

                <View style={{ gap: 4 }}>
                  <Text style={sheet.label}>
                    Kelas
                  </Text>

                  <Text
                    style={{
                      fontSize: 15,
                      color: UI.ink,
                    }}
                  >
                    {preview.role === 'praktikan'
                      ? preview.input.classId
                      : 'Tidak berlaku untuk Asprak'}
                  </Text>
                </View>
              </View>

              <Text style={sheet.note}>
                Pastikan identitas pengguna sudah
                benar. Data anggota belum disimpan
                sampai Anda melakukan konfirmasi.
              </Text>

              <Action
                title="Konfirmasi & Simpan"
                disabled={disabled || !validPreview}
                busy={mutation.saving && !searching}
                onPress={handleConfirmAdd}
              />
            </>
          )}

          <Action
            title="Batal"
            secondary
            disabled={busy}
            onPress={handleCancel}
          />
        </>
      ) : (
        <>
          {members.loading ? (
            <ActivityIndicator
              color={UI.primary}
            />
          ) : members.error ? (
            <Text
              style={sheet.alert}
              accessibilityRole="alert"
            >
              {members.error}
            </Text>
          ) : (
            <>
              {members.data.map((member) => (
                <View
                  key={member.uid}
                  style={{ gap: 4 }}
                >
                  <SurfaceCard
                    icon="user"
                    title={member.name}
                    subtitle={[
                      role === 'praktikan'
                        ? 'Praktikan'
                        : 'Asprak',
                      member.classId,
                      member.uid,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  />

                  {role === 'praktikan' && (
                    <AslabMemberTransfer
                      member={member}
                      fromLabId={labId}
                      laboratories={laboratories}
                    />
                  )}
                </View>
              ))}

              {!members.data.length && (
                <Text style={sheet.note}>
                  Belum ada anggota terdaftar.
                </Text>
              )}
            </>
          )}

          <Action
            title="Tambah anggota"
            disabled={disabled}
            onPress={handleOpenForm}
          />
        </>
      )}

      {!active && (
        <Text style={sheet.alert}>
          Laboratorium sedang nonaktif.
        </Text>
      )}

      {!mutation.isOnline && (
        <Text style={sheet.alert}>
          Perangkat sedang offline.
        </Text>
      )}

      {!!(validationError || mutation.error) && (
        <Text
          accessibilityRole="alert"
          style={sheet.alert}
        >
          {validationError || mutation.error}
        </Text>
      )}

      {!!success && (
        <Text
          accessibilityLiveRegion="polite"
          style={sheet.note}
        >
          {success}
        </Text>
      )}
    </>
  );
}
