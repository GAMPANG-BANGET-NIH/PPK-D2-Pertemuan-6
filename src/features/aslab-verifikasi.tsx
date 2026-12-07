
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Text,
  View,
} from 'react-native';

import { ConfirmDialogModal } from '@/components/presensi-ui';
import { useAuth } from '@/context/auth-context';
import { useNetwork } from '@/hooks/use-network';
import type { ClassDoc } from '@/types';

import {
  registrationMessage,
  roleLabel,
  type RegistrationDecision,
  type RegistrationRequest,
  type RequestedRole,
} from './auth/registration-model';

import {
  Action,
  Choice,
  FormError,
  RegistrationPage,
  styles,
} from './auth/registration-ui';

type Review = {
  row: RegistrationRequest;
  decision: RegistrationDecision;
};

const FINAL_ROLES: RequestedRole[] = [
  'praktikan',
  'asprak',
];

export default function AslabVerifikasi() {
  const { user } = useAuth();

  return user?.role === 'aslab'
    ? <Queue key={user.uid} uid={user.uid} />
    : null;
}

function Queue({ uid }: { uid: string }) {
  const { isOnline } = useNetwork();

  const [rows, setRows] =
    useState<RegistrationRequest[] | null>(null);

  const [attempt, setAttempt] = useState(0);
  const [readError, setReadError] = useState(false);

  const [review, setReview] =
    useState<Review | null>(null);

  const [finalRole, setFinalRole] =
    useState<RequestedRole | null>(null);

  const [classes, setClasses] =
    useState<ClassDoc[] | null>(null);

  const [classId, setClassId] = useState('');
  const [classError, setClassError] = useState(false);
  const [classAttempt, setClassAttempt] = useState(0);

  const [decisionError, setDecisionError] =
    useState<string | null>(null);

  const [busy, setBusy] = useState(false);

  const lock = useRef(false);

  const needsClass =
    review?.decision === 'approved' &&
    finalRole === 'praktikan';

  // ================================================
  // OBSERVE REGISTRATION QUEUE
  // ================================================

  useEffect(() => {
    let active = true;
    let stop: (() => void) | undefined;

    const fail = () => {
      if (active) {
        setRows(null);
        setReadError(true);
      }
    };

    void import('@/services/registration')
      .then(({ observeQueue }) => {
        if (active) {
          stop = observeQueue(value => {
            if (active) {
              setRows(value);
              setReadError(false);
            }
          }, fail);
        }
      })
      .catch(fail);

    return () => {
      active = false;
      stop?.();
    };
  }, [attempt]);

  // ================================================
  // OBSERVE CLASSES
  // ================================================

  useEffect(() => {
    if (!needsClass) return;

    let active = true;
    let stop: (() => void) | undefined;

    const fail = () => {
      if (active) {
        setClasses(null);
        setClassError(true);
      }
    };

    void import('@/services/praktikum')
      .then(({ subscribeClasses }) => {
        if (active) {
          stop = subscribeClasses(value => {
            if (active) {
              setClasses(value);
              setClassError(false);
            }
          }, fail);
        }
      })
      .catch(fail);

    return () => {
      active = false;
      stop?.();
    };
  }, [needsClass, classAttempt]);

  // ================================================
  // START REVIEW
  // ================================================

  const start = (
    row: RegistrationRequest,
    decision: RegistrationDecision,
  ) => {
    if (
      lock.current ||
      row.uid === uid ||
      !isOnline
    ) {
      return;
    }

    setClassId('');
    setClassError(false);
    setClasses(null);
    setDecisionError(null);

    // Default final role follows the requested role.
    // Aslab can change it before confirmation.
    setFinalRole(
      decision === 'approved'
        ? row.requestedRole
        : null,
    );

    setReview({ row, decision });
  };

  // ================================================
  // CHANGE FINAL ROLE
  // ================================================

  const changeFinalRole = (
    role: RequestedRole,
  ) => {
    if (
      lock.current ||
      busy ||
      !isOnline ||
      review?.decision !== 'approved' ||
      role === finalRole
    ) {
      return;
    }

    setFinalRole(role);

    // Clear the previous class when changing roles.
    setClassId('');
    setClasses(null);
    setClassError(false);
    setDecisionError(null);
  };

  const stillPending =
    !!rows?.some(
      row => row.uid === review?.row.uid,
    );

  const validRole =
    review?.decision === 'rejected' ||
    finalRole === 'praktikan' ||
    finalRole === 'asprak';

  const validClass =
    !needsClass ||
    (
      !classError &&
      !!classes?.some(c => c.id === classId)
    );

  const canDecide =
    !!review &&
    isOnline &&
    stillPending &&
    validRole &&
    validClass &&
    !busy;

  const retryQueue = () => {
    setReadError(false);
    setRows(null);
    setAttempt(a => a + 1);
  };

  const retryClasses = () => {
    setClassError(false);
    setClasses(null);
    setClassId('');
    setClassAttempt(a => a + 1);
  };

  // ================================================
  // CONFIRM REGISTRATION DECISION
  // ================================================

  const confirm = async () => {
    if (
      !review ||
      lock.current ||
      !canDecide
    ) {
      return;
    }

    lock.current = true;
    setBusy(true);
    setDecisionError(null);

    try {
      const { decideRegistration } =
        await import('@/services/registration');

      await decideRegistration(
        uid,
        review.row.uid,
        review.decision,

        needsClass
          ? classId
          : undefined,

        review.decision === 'approved'
          ? finalRole ?? undefined
          : undefined,
      );

      setReview(null);
      setFinalRole(null);
      setClassId('');
      setClasses(null);

    } catch (failure) {
      setDecisionError(
        registrationMessage(failure),
      );

    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const cancel = () => {
    if (lock.current) return;

    setReview(null);
    setFinalRole(null);
    setClassId('');
    setClasses(null);
    setClassError(false);
    setDecisionError(null);
  };

  // ================================================
  // REGISTRATION QUEUE UI
  // ================================================

  return (
    <RegistrationPage
      title="Verifikasi pendaftaran"
      onBack={() => router.replace('/aslab')}
    >
      {readError ? (
        <>
          <FormError
            message="Daftar pengajuan tidak dapat dimuat."
          />

          <Action
            label="Coba lagi"
            secondary
            onPress={retryQueue}
          />
        </>
      ) : rows === null ? (
        <ActivityIndicator
          accessibilityLabel="Memuat pengajuan"
        />
      ) : rows.length === 0 ? (
        <Text style={styles.text}>
          Tidak ada pengajuan yang menunggu verifikasi.
        </Text>
      ) : (
        <>
          <Text style={styles.label}>
            Menunggu verifikasi · {rows.length}
          </Text>

          {rows.map(row => (
            <View
              key={row.uid}
              style={styles.card}
            >
              <Text style={styles.heading}>
                {row.name}
              </Text>

              <Text style={styles.text}>
                {row.email}
              </Text>

              <Text style={styles.label}>
                Peran yang diajukan:{' '}
                {roleLabel(row.requestedRole)}
              </Text>

              <View style={styles.row}>
                <Action
                  label="Setujui"
                  onPress={() =>
                    start(row, 'approved')
                  }
                  disabled={
                    !isOnline ||
                    busy ||
                    uid === row.uid
                  }
                />

                <Action
                  label="Tolak"
                  secondary
                  onPress={() =>
                    start(row, 'rejected')
                  }
                  disabled={
                    !isOnline ||
                    busy ||
                    uid === row.uid
                  }
                />
              </View>
            </View>
          ))}
        </>
      )}

      {/* =========================================
          CONFIRMATION DIALOG
          ========================================= */}

      {review && (
        <ConfirmDialogModal
          visible
          title={
            review.decision === 'approved'
              ? 'Setujui pengajuan?'
              : 'Tolak pengajuan?'
          }
          confirmLabel={
            review.decision === 'approved'
              ? 'Ya, setujui'
              : 'Ya, tolak'
          }
          busy={busy}
          disabled={!canDecide}
          onConfirm={() => void confirm()}
          onCancel={cancel}

          summaryContent={
            <View style={styles.group}>

              {/* Applicant identity */}

              <Text style={styles.heading}>
                {review.row.name}
              </Text>

              <Text style={styles.text}>
                {review.row.email}
              </Text>

              <Text style={styles.label}>
                Peran yang diajukan:{' '}
                {roleLabel(
                  review.row.requestedRole,
                )}
              </Text>

              {/* Final role selection */}

              {review.decision === 'approved' && (
                <>
                  <Text style={styles.label}>
                    Peran akhir
                  </Text>

                  <View
                    accessibilityRole="radiogroup"
                    style={styles.row}
                  >
                    {FINAL_ROLES.map(role => (
                      <Choice
                        key={role}
                        label={roleLabel(role)}
                        selected={finalRole === role}
                        onPress={() =>
                          changeFinalRole(role)
                        }
                        disabled={busy || !isOnline}
                      />
                    ))}
                  </View>

                  {finalRole === 'asprak' && (
                    <Text style={styles.text}>
                      Asprak tidak memerlukan kelas.
                    </Text>
                  )}
                </>
              )}

              {/* Class selection */}

              {needsClass && (
                <>
                  <Text style={styles.label}>
                    Kelas praktikan
                  </Text>

                  {classError ? (
                    <Action
                      secondary
                      label="Muat ulang kelas"
                      onPress={retryClasses}
                      disabled={busy || !isOnline}
                    />
                  ) : !classes ? (
                    <ActivityIndicator
                      accessibilityLabel="Memuat kelas"
                    />
                  ) : !classes.length ? (
                    <Text style={styles.text}>
                      Belum ada kelas untuk dipilih.
                    </Text>
                  ) : (
                    <ScrollView
                      style={{ maxHeight: 144 }}
                      keyboardShouldPersistTaps="handled"
                    >
                      <View
                        accessibilityRole="radiogroup"
                        style={styles.row}
                      >
                        {classes.map(c => (
                          <Choice
                            key={c.id}
                            label={
                              c.name === c.id
                                ? c.name
                                : `${c.name} (${c.id})`
                            }
                            selected={
                              classId === c.id
                            }
                            onPress={() => {
                              if (lock.current) return;
                              setClassId(c.id);
                              setDecisionError(null);
                            }}
                            disabled={
                              busy || !isOnline
                            }
                          />
                        ))}
                      </View>
                    </ScrollView>
                  )}
                </>
              )}

              {/* Final decision summary */}

              {review.decision === 'approved' &&
                finalRole && (
                  <View style={styles.card}>
                    <Text style={styles.label}>
                      Ringkasan keputusan
                    </Text>

                    <Text style={styles.text}>
                      Peran akhir:{' '}
                      {roleLabel(finalRole)}
                    </Text>

                    <Text style={styles.text}>
                      Kelas:{' '}
                      {needsClass
                        ? classes?.find(
                            c => c.id === classId,
                          )?.name ?? 'Belum dipilih'
                        : 'Tidak diperlukan'}
                    </Text>

                    {finalRole !==
                      review.row.requestedRole && (
                        <Text style={styles.text}>
                          Peran akhir berbeda dari
                          peran yang diajukan.
                        </Text>
                    )}
                  </View>
                )}

              {/* Decision status */}

              <Text style={styles.text}>
                {!stillPending
                  ? 'Pengajuan sudah tidak ada di antrean.'
                  : !isOnline
                    ? 'Anda sedang offline.'
                    : review.decision === 'approved'
                      ? 'Pastikan identitas, peran akhir, dan kelas sesuai sebelum membuka akses.'
                      : 'Akun ini tidak akan mendapat akses praktikum.'}
              </Text>

              <FormError
                message={decisionError}
              />

            </View>
          }
        />
      )}
    </RegistrationPage>
  );
}
