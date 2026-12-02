
import { useState } from 'react';

import {
    ActivityIndicator,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';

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
  labId: string;
  active: boolean;
  laboratories?: AslabLaboratorium[];
};

export default function AslabMembers({
  labId,
  active,
  laboratories = [],
}: AslabMembersProps) {
  const [role, setRole] =
    useState<LabMemberRole>('praktikan');

  const [uid, setUid] = useState('');
  const [name, setName] = useState('');
  const [classId, setClassId] = useState('');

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

  function changeRole(nextRole: LabMemberRole) {
    if (mutation.saving) return;

    setRole(nextRole);
    setUid('');
    setName('');
    setClassId('');
    setValidationError(null);
    setSuccess(null);
    mutation.clearError();
  }

  async function handleAdd() {
    if (disabled) return;

    setValidationError(null);
    setSuccess(null);
    mutation.clearError();

    const input: LabMemberInput = {
      uid: uid.trim(),
      name: name.trim(),
      ...(role === 'praktikan'
        ? { classId: classId.trim() }
        : {}),
    };

    const error = validateLabMemberInput(
      input,
      role,
    );

    if (error) {
      setValidationError(error);
      return;
    }

    try {
      await mutation.execute(() =>
        addLabMember(labId, role, input),
      );

      setUid('');
      setName('');
      setClassId('');
      setSuccess('Anggota berhasil ditambahkan.');
    } catch {
      // Error ditampilkan melalui mutation.error.
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>
        Pengelolaan Anggota
      </Text>

      <View style={styles.tabs}>
        {(['praktikan', 'asprak'] as const).map(
          (item) => (
            <Pressable
              key={item}
              accessibilityRole="button"
              accessibilityState={{
                selected: role === item,
                disabled: mutation.saving,
              }}
              disabled={mutation.saving}
              onPress={() => changeRole(item)}
              style={[
                styles.tab,
                role === item && styles.activeTab,
              ]}
            >
              <Text
                style={[
                  styles.tabText,
                  role === item &&
                    styles.activeTabText,
                ]}
              >
                {item === 'praktikan'
                  ? 'Praktikan'
                  : 'Asprak'}
              </Text>
            </Pressable>
          ),
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          Tambah {role === 'praktikan'
            ? 'Praktikan'
            : 'Asprak'}
        </Text>

        <Text style={styles.label}>
          UID pengguna
        </Text>

        <TextInput
          accessibilityLabel="UID pengguna"
          style={styles.input}
          value={uid}
          onChangeText={setUid}
          placeholder="Masukkan UID pengguna"
          autoCapitalize="none"
          autoCorrect={false}
          editable={!disabled}
        />

        <Text style={styles.label}>
          Nama lengkap
        </Text>

        <TextInput
          accessibilityLabel="Nama lengkap"
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="Masukkan nama lengkap"
          editable={!disabled}
        />

        {role === 'praktikan' && (
          <>
            <Text style={styles.label}>
              ID kelas
            </Text>

            <TextInput
              accessibilityLabel="ID kelas"
              style={styles.input}
              value={classId}
              onChangeText={setClassId}
              placeholder="Masukkan ID kelas"
              autoCapitalize="none"
              editable={!disabled}
            />
          </>
        )}

        {!active && (
          <Text style={styles.errorText}>
            Laboratorium sedang nonaktif.
          </Text>
        )}

        {!mutation.isOnline && (
          <Text style={styles.errorText}>
            Perangkat sedang offline.
          </Text>
        )}

        {(validationError || mutation.error) && (
          <Text
            accessibilityRole="alert"
            style={styles.errorText}
          >
            {validationError || mutation.error}
          </Text>
        )}

        {success && (
          <Text
            accessibilityLiveRegion="polite"
            style={styles.successText}
          >
            {success}
          </Text>
        )}

        <Pressable
          accessibilityRole="button"
          accessibilityState={{
            disabled,
            busy: mutation.saving,
          }}
          disabled={disabled}
          onPress={() => {
            void handleAdd();
          }}
          style={[
            styles.button,
            disabled && styles.disabled,
          ]}
        >
          <Text style={styles.buttonText}>
            {mutation.saving
              ? 'Menyimpan...'
              : '+ Tambah Anggota'}
          </Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          Daftar {role === 'praktikan'
            ? 'Praktikan'
            : 'Asprak'}
        </Text>

        {members.loading && (
          <>
            <ActivityIndicator color="#1D2A6F" />
            <Text style={styles.description}>
              Memuat daftar anggota...
            </Text>
          </>
        )}

        {!members.loading && members.error && (
          <Text
            accessibilityRole="alert"
            style={styles.errorText}
          >
            {members.error}
          </Text>
        )}

        {!members.loading && !members.error && (
          <>
            <Text style={styles.description}>
              Total anggota: {members.data.length}
            </Text>

            {members.data.length === 0 && (
              <Text style={styles.description}>
                Belum ada anggota terdaftar.
              </Text>
            )}

            {members.data.map((member) => (
              <View
                key={member.uid}
                style={styles.memberRow}
              >
                <Text style={styles.memberName}>
                  {member.name}
                </Text>

                <Text style={styles.description}>
                  UID: {member.uid}
                </Text>

                {role === 'praktikan' && (
                  <>
                    <Text style={styles.description}>
                      Kelas: {member.classId ?? '—'}
                    </Text>

                    <AslabMemberTransfer
                      member={member}
                      fromLabId={labId}
                      laboratories={laboratories}
                    />
                  </>
                )}
              </View>
            ))}
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },

  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1D2A6F',
  },

  tabs: {
    flexDirection: 'row',
    gap: 8,
  },

  tab: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    padding: 12,
    borderWidth: 1,
    borderColor: '#DDE0EE',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  activeTab: {
    backgroundColor: '#1D2A6F',
    borderColor: '#1D2A6F',
  },

  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#3D4883',
  },

  activeTabText: {
    color: '#FFFFFF',
  },

  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DDE0EE',
    borderRadius: 12,
    padding: 14,
    gap: 10,
  },

  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1D2A6F',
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

  button: {
    minHeight: 44,
    backgroundColor: '#1D2A6F',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  buttonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  disabled: {
    opacity: 0.5,
  },

  memberRow: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#DDE0EE',
    gap: 4,
  },

  memberName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1D2A6F',
  },

  description: {
    fontSize: 12,
    lineHeight: 18,
    color: '#6A72A0',
  },

  errorText: {
    fontSize: 13,
    color: '#1D2A6F',
  },

  successText: {
    fontSize: 13,
    color: '#E0461C',
  },
});
