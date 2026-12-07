import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  Action,
  Chips,
  FieldRow,
  SurfaceCard,
  UI,
  sheet,
} from '../components/presensi-ui';
import {
  useAslabMutation,
  useLabMembers,
} from '../hooks/use-aslab';
import {
  addLabMember,
  isValidEmail,
  lookupUserByEmail,
  validateLabMemberInput,
  type LabMemberInput,
  type LabMemberRole,
  type ResolvedLabMemberCandidate,
} from '../services/aslab';
import type { AslabLaboratorium } from '../services/laboratorium';
import AslabMemberTransfer from './aslab-member-transfer';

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
  const [role, setRole] = useState<LabMemberRole>('praktikan');
  const [email, setEmail] = useState('');
  const [candidate, setCandidate] = useState<ResolvedLabMemberCandidate | null>(null);
  const [searching, setSearching] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const searchingRef = useRef(false);
  const lookupOpRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      lookupOpRef.current += 1;
      searchingRef.current = false;
    };
  }, []);

  const members = useLabMembers(labId, role);
  const mutation = useAslabMutation();

  const labName = laboratories.find((lab) => lab.id === labId)?.name ?? labId;
  const disabled = mutation.saving || searching || !mutation.isOnline || !active;

  function resetForm() {
    lookupOpRef.current += 1;
    searchingRef.current = false;
    setSearching(false);
    setEmail('');
    setCandidate(null);
    setValidationError(null);
    setSuccess(null);
    mutation.clearError();
  }

  function changeRole(nextRole: LabMemberRole) {
    if (mutation.saving || searchingRef.current) return;
    setRole(nextRole);
    resetForm();
  }

  function handleOpenForm() {
    if (disabled) return;
    resetForm();
    onAdd();
  }

  function handleCancel() {
    if (mutation.saving || searchingRef.current) return;
    resetForm();
    onList();
  }

  /** Langkah 1: Cari akun berdasarkan email lalu tampilkan preview Nama & Kelas untuk konfirmasi. */
  async function handleLookup() {
    if (disabled || searchingRef.current) return;

    setValidationError(null);
    setSuccess(null);
    setCandidate(null);
    mutation.clearError();

    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail) {
      setValidationError('Email pengguna wajib diisi.');
      return;
    }

    if (!isValidEmail(normalizedEmail)) {
      setValidationError('Format email tidak valid.');
      return;
    }

    const opId = ++lookupOpRef.current;
    searchingRef.current = true;
    setSearching(true);
    try {
      const found = await lookupUserByEmail(normalizedEmail, role);
      if (!mountedRef.current || opId !== lookupOpRef.current) return;

      if (members.data.some((item) => item.uid === found.uid)) {
        setValidationError('Pengguna sudah terdaftar di laboratorium ini.');
        return;
      }

      const input: LabMemberInput = {
        uid: found.uid,
        name: found.name,
        ...(role === 'praktikan' ? { classId: found.classId } : {}),
      };
      const inputError = validateLabMemberInput(input, role);
      if (inputError) {
        setValidationError(inputError);
        return;
      }

      setCandidate(found);
    } catch (err) {
      if (!mountedRef.current || opId !== lookupOpRef.current) return;
      setValidationError(
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Gagal mencari akun pengguna.',
      );
    } finally {
      if (opId === lookupOpRef.current) {
        searchingRef.current = false;
        if (mountedRef.current) {
          setSearching(false);
        }
      }
    }
  }

  /** Langkah 2: Konfirmasi dan simpan anggota setelah Aslab memverifikasi Nama & Kelas. */
  async function handleConfirmAdd() {
    if (disabled || !candidate) return;

    setValidationError(null);
    setSuccess(null);
    mutation.clearError();

    const input: LabMemberInput = {
      uid: candidate.uid,
      email: candidate.email,
      name: candidate.name,
      ...(role === 'praktikan' ? { classId: candidate.classId } : {}),
    };

    try {
      await mutation.execute(async () => {
        await addLabMember(labId, role, input);
      });

      const addedName = candidate.name;
      setEmail('');
      setCandidate(null);
      setSuccess(`Anggota "${addedName}" berhasil ditambahkan.`);
      onList();
    } catch {
      // Kesalahan ditampilkan melalui mutation.error.
    }
  }

  return (
    <>
      <Chips
        value={role}
        onChange={changeRole}
        items={[
          { key: 'praktikan', label: 'Praktikan' },
          { key: 'asprak', label: 'Asprak' },
        ]}
      />

      {adding ? (
        <>
          <View style={sheet.panel}>
            <Text style={sheet.label}>Email pengguna</Text>

            <TextInput
              accessibilityLabel="Email pengguna"
              placeholder="nama@praktikum.test"
              placeholderTextColor={UI.inkMuted}
              editable={!disabled}
              value={email}
              onChangeText={(value) => {
                setEmail(value);
                setCandidate(null);
                setValidationError(null);
                mutation.clearError();
              }}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              style={{
                fontSize: 16,
                color: UI.ink,
                minHeight: 40,
              }}
            />
          </View>

          {!candidate ? (
            <>
              <Text style={sheet.note}>
                Masukkan email {role === 'praktikan' ? 'Praktikan' : 'Asprak'} yang telah
                terdaftar, lalu tekan &quot;Cari Akun&quot; untuk memeriksa Nama
                {role === 'praktikan' ? ' dan Kelas' : ''} sebelum ditambahkan.
              </Text>

              <Action
                title="Cari Akun"
                disabled={disabled || !email.trim()}
                busy={searching}
                onPress={() => {
                  void handleLookup();
                }}
              />

              <Action
                title="Batal"
                secondary
                disabled={mutation.saving || searching}
                onPress={handleCancel}
              />
            </>
          ) : (
            <View style={{ gap: 10 }}>
              <View style={[sheet.panel, { backgroundColor: UI.softBlue }]}>
                <Text style={sheet.heading}>Konfirmasi Data Anggota</Text>
                <Text style={sheet.note}>
                  Periksa kembali identitas akun berikut sebelum menambahkannya ke {labName}.
                </Text>
              </View>

              <FieldRow label="Nama Lengkap" value={candidate.name} />
              <FieldRow label="Email" value={candidate.email} />
              <FieldRow
                label="Peran"
                value={candidate.role === 'praktikan' ? 'Praktikan' : 'Asprak'}
              />
              {candidate.role === 'praktikan' && (
                <FieldRow
                  label="Kelas"
                  value={
                    candidate.className && candidate.className !== candidate.classId
                      ? `${candidate.className} (${candidate.classId})`
                      : candidate.classId || '-'
                  }
                />
              )}
              <FieldRow label="Laboratorium Tujuan" value={labName} />

              <Action
                title="Ya, Tambahkan"
                disabled={disabled}
                busy={mutation.saving}
                onPress={() => {
                  void handleConfirmAdd();
                }}
              />

              <Action
                title="Ubah Email"
                secondary
                disabled={mutation.saving}
                onPress={() => {
                  setCandidate(null);
                  setValidationError(null);
                  mutation.clearError();
                }}
              />

              <Action
                title="Batal"
                secondary
                disabled={mutation.saving}
                onPress={handleCancel}
              />
            </View>
          )}
        </>
      ) : (
        <>
          {members.loading ? (
            <ActivityIndicator color={UI.primary} />
          ) : members.error ? (
            <>
              <Text style={sheet.alert} accessibilityRole="alert">
                {members.error}
              </Text>
              {members.retry && (
                <Action title="Coba lagi" secondary onPress={members.retry} />
              )}
            </>
          ) : (
            <>
              {members.data.map((member) => (
                <View key={member.uid} style={{ gap: 4 }}>
                  <SurfaceCard
                    icon="user"
                    title={member.name}
                    subtitle={[
                      role === 'praktikan' ? 'Praktikan' : 'Asprak',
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
                <Text style={sheet.note}>Belum ada anggota terdaftar.</Text>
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
        <Text style={sheet.alert}>Laboratorium sedang nonaktif.</Text>
      )}

      {!mutation.isOnline && (
        <Text style={sheet.alert}>Perangkat sedang offline.</Text>
      )}

      {!!(validationError || mutation.error) && (
        <Text accessibilityRole="alert" style={sheet.alert}>
          {validationError || mutation.error}
        </Text>
      )}

      {!!success && (
        <Text accessibilityLiveRegion="polite" style={sheet.note}>
          {success}
        </Text>
      )}
    </>
  );
}
