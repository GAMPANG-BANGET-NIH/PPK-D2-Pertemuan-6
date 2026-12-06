
import { useState } from 'react';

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

  const [validationError, setValidationError] =
    useState<string | null>(null);

  const [success, setSuccess] =
    useState<string | null>(null);

  const members = useLabMembers(labId, role);
  const mutation = useAslabMutation();

  const disabled =
    mutation.saving ||
    !mutation.isOnline ||
    !active;

  function resetForm() {
    setEmail('');
    setValidationError(null);
    setSuccess(null);
    mutation.clearError();
  }

  function changeRole(nextRole: LabMemberRole) {
    if (mutation.saving) return;

    setRole(nextRole);
    resetForm();
  }

  function handleOpenForm() {
    if (disabled) return;

    resetForm();
    onAdd();
  }

  function handleCancel() {
    if (mutation.saving) return;

    resetForm();
    onList();
  }

  async function handleAdd() {
    if (disabled) return;

    setValidationError(null);
    setSuccess(null);
    mutation.clearError();

    const normalizedEmail = email.trim().toLowerCase();

    // Validasi email kosong.
    if (!normalizedEmail) {
      setValidationError(
        'Email pengguna wajib diisi.',
      );
      return;
    }

    // Validasi format email.
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setValidationError(
        'Format email tidak valid.',
      );
      return;
    }

    try {
      await mutation.execute(async () => {
        // Cari profil pengguna berdasarkan email.
        const snapshot = await getDocsFromServer(
          query(
            collection(db, 'users'),
            where('email', '==', normalizedEmail),
            limit(2),
          ),
        );

        // Email tidak terdaftar.
        if (snapshot.empty) {
          throw new Error(
            'Pengguna dengan email tersebut tidak ditemukan.',
          );
        }

        // Mencegah pemilihan profil yang ambigu.
        if (snapshot.size > 1) {
          throw new Error(
            'Email terdaftar pada lebih dari satu profil.',
          );
        }

        const userDoc = snapshot.docs[0];
        const profile = userDoc.data();

        // Validasi kesesuaian role.
        if (profile.role !== role) {
          throw new Error(
            `Role pengguna tidak sesuai. Pilih email ${
              role === 'praktikan'
                ? 'Praktikan'
                : 'Asprak'
            }.`,
          );
        }

        // Ambil data anggota secara otomatis.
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

        // Gunakan validasi service yang sudah tersedia.
        const error = validateLabMemberInput(
          input,
          role,
        );

        if (error) {
          throw new Error(error);
        }

        // Gunakan service Single Insert yang sudah ada.
        await addLabMember(labId, role, input);
      });

      setEmail('');
      setSuccess('Anggota berhasil ditambahkan.');
      onList();
    } catch {
      // Error ditampilkan melalui mutation.error.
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
              onChangeText={(value) => {
                setEmail(value);
                setValidationError(null);
                mutation.clearError();
              }}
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
            yang telah terdaftar. Data pengguna akan
            diambil secara otomatis.
          </Text>

          <Action
            title="Simpan anggota"
            disabled={disabled}
            busy={mutation.saving}
            onPress={handleAdd}
          />

          <Action
            title="Batal"
            secondary
            disabled={mutation.saving}
            onPress={handleCancel}
          />
        </>
      ) : (
        <>
          {members.loading ? (
            <ActivityIndicator color={UI.primary} />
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
