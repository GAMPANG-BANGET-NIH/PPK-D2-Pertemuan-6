import { useState } from 'react';

import {
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';

import { useAslabMutation } from '../hooks/use-aslab';

import {
    movePraktikanToLab,
    type LabMember,
} from '../services/aslab';

import {
    type AslabLaboratorium,
} from '../services/laboratorium';

type AslabMemberTransferProps = {
  member: LabMember;
  fromLabId: string;
  laboratories: AslabLaboratorium[];
};

export default function AslabMemberTransfer({
  member,
  fromLabId,
  laboratories,
}: AslabMemberTransferProps) {
  const mutation = useAslabMutation();

  const [visible, setVisible] = useState(false);

  const [destinationId, setDestinationId] =
    useState<string | null>(null);

  const [confirming, setConfirming] =
    useState(false);

  const destinations = laboratories.filter(
    (lab) =>
      lab.id !== fromLabId &&
      lab.active,
  );

  const destination = destinations.find(
  (lab) => lab.id === destinationId,
);

if (destinationId !== null && !destination) {
  setDestinationId(null);
  setConfirming(false);
}
  const disabled =
    mutation.saving || !mutation.isOnline;

  function openModal() {
    if (disabled) return;

    setDestinationId(null);
    setConfirming(false);
    mutation.clearError();
    setVisible(true);
  }

  function closeModal() {
    if (mutation.saving) return;

    setVisible(false);
    setDestinationId(null);
    setConfirming(false);
    mutation.clearError();
  }

  async function handleTransfer() {
    if (
      disabled ||
      !confirming ||
      !destination
    ) {
      return;
    }

    try {
      await mutation.execute(() =>
        movePraktikanToLab(
          member.uid,
          fromLabId,
          destination.id,
        ),
      );

      setVisible(false);
      setDestinationId(null);
      setConfirming(false);
    } catch {
      // Error ditampilkan melalui mutation.error.
    }
  }

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={openModal}
        style={[
          styles.transferButton,
          disabled && styles.disabled,
        ]}
      >
        <Text style={styles.transferText}>
          Pindahkan Praktikan
        </Text>
      </Pressable>

      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={closeModal}
      >
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.title}>
              {confirming
                ? 'Konfirmasi Pemindahan'
                : 'Pindahkan Praktikan'}
            </Text>

            <View style={styles.memberCard}>
              <Text style={styles.memberName}>
                {member.name}
              </Text>

              <Text style={styles.description}>
                UID: {member.uid}
              </Text>

              <Text style={styles.description}>
                Kelas: {member.classId ?? '—'}
              </Text>
            </View>

            {!confirming && (
              <>
                <Text style={styles.label}>
                  Pilih laboratorium tujuan
                </Text>

                {destinations.length === 0 && (
                  <Text style={styles.description}>
                    Belum ada laboratorium tujuan
                    yang tersedia.
                  </Text>
                )}

                <ScrollView
                  style={styles.destinationList}
                  keyboardShouldPersistTaps="handled"
                >
                  {destinations.map((lab) => (
                    <Pressable
                      key={lab.id}
                      accessibilityRole="button"
                      accessibilityState={{
                        selected:
                          destinationId === lab.id,
                        disabled: mutation.saving,
                      }}
                      disabled={mutation.saving}
                      onPress={() => {
                        if (mutation.saving) return;
                        setDestinationId(lab.id);
                        mutation.clearError();
                      }}
                      style={[
                        styles.destinationCard,
                        destinationId === lab.id &&
                          styles.selectedCard,
                      ]}
                    >
                      <Text style={styles.memberName}>
                        {lab.name}
                      </Text>

                      <Text style={styles.description}>
                        {lab.mataKuliah}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </>
            )}

            {confirming && (
              <View style={styles.warningCard}>
                <Text style={styles.warningText}>
                  Pindahkan {member.name} ke
                  laboratorium{' '}
                  {destination?.name ??
                    'yang tidak lagi tersedia'}?
                </Text>

                <Text style={styles.description}>
                  Jadwal, sesi, dan kelas praktikan
                  tidak akan berubah.
                </Text>
              </View>
            )}

            {!mutation.isOnline && (
              <Text style={styles.errorText}>
                Perangkat sedang offline.
              </Text>
            )}

            {mutation.error && (
              <Text
                accessibilityRole="alert"
                style={styles.errorText}
              >
                {mutation.error}
              </Text>
            )}

            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{
                  disabled: mutation.saving,
                }}
                disabled={mutation.saving}
                onPress={() => {
                  if (confirming) {
                    setConfirming(false);
                    mutation.clearError();
                  } else {
                    closeModal();
                  }
                }}
                style={[
                  styles.cancelButton,
                  mutation.saving &&
                    styles.disabled,
                ]}
              >
                <Text style={styles.cancelText}>
                  {confirming ? 'Kembali' : 'Batal'}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityState={{
                  disabled: disabled || !destination,
                  busy: mutation.saving,
                }}
                disabled={disabled || !destination}
                onPress={() => {
                  if (confirming) {
                    void handleTransfer();
                  } else {
                    setConfirming(true);
                  }
                }}
                style={[
                  styles.confirmButton,
                  (disabled || !destination) &&
                    styles.disabled,
                ]}
              >
                <Text style={styles.confirmText}>
                  {mutation.saving
                    ? 'Memproses...'
                    : confirming
                      ? 'Pindahkan'
                      : 'Lanjutkan'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  transferButton: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: '#1D2A6F',
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },

  transferText: {
    color: '#1D2A6F',
    fontSize: 13,
    fontWeight: '600',
  },

  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },

  modalCard: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '90%',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 18,
    gap: 12,
  },

  title: {
    fontSize: 19,
    fontWeight: '700',
    color: '#1D2A6F',
  },

  memberCard: {
    backgroundColor: '#F6F7FB',
    borderWidth: 1,
    borderColor: '#DDE0EE',
    borderRadius: 12,
    padding: 12,
    gap: 5,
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

  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#3D4883',
  },

  destinationList: {
    maxHeight: 220,
    flexGrow: 0,
    flexShrink: 1,
  },

  destinationCard: {
    borderWidth: 1,
    borderColor: '#DDE0EE',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    gap: 4,
  },

  selectedCard: {
    borderColor: '#1D2A6F',
    backgroundColor: '#E7F6FD',
  },

  warningCard: {
    backgroundColor: '#FCF3D9',
    borderWidth: 1,
    borderColor: '#FBEECB',
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },

  warningText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1D2A6F',
    lineHeight: 20,
  },

  errorText: {
    fontSize: 13,
    color: '#1D2A6F',
  },

  actions: {
    flexDirection: 'row',
    gap: 10,
  },

  cancelButton: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderColor: '#DDE0EE',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  cancelText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#3D4883',
  },

  confirmButton: {
    flex: 1,
    minHeight: 44,
    backgroundColor: '#1D2A6F',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  confirmText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  disabled: {
    opacity: 0.5,
  },
});
