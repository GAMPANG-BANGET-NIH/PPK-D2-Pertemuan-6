import { useEffect, useRef, useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { ConfirmDialogModal } from '@/components/presensi-ui';
import { useAuth } from '@/context/auth-context';
import { useNetwork } from '@/hooks/use-network';
import type { ClassDoc } from '@/types';
import { registrationMessage, roleLabel, type RegistrationDecision, type RegistrationRequest } from './auth/registration-model';
import { Action, Choice, FormError, RegistrationPage, styles } from './auth/registration-ui';

type Review = { row: RegistrationRequest; decision: RegistrationDecision };

export default function AslabVerifikasi() {
  const { user } = useAuth();
  return user?.role === 'aslab' ? <Queue key={user.uid} uid={user.uid} /> : null;
}

function Queue({ uid }: { uid: string }) {
  const { isOnline } = useNetwork();
  const [rows, setRows] = useState<RegistrationRequest[] | null>(null), [attempt, setAttempt] = useState(0);
  const [readError, setReadError] = useState(false), [review, setReview] = useState<Review | null>(null);
  const [classes, setClasses] = useState<ClassDoc[] | null>(null), [classId, setClassId] = useState('');
  const [classError, setClassError] = useState(false), [classAttempt, setClassAttempt] = useState(0);
  const [decisionError, setDecisionError] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const needsClass = review?.decision === 'approved' && review.row.requestedRole === 'praktikan';
  useEffect(() => {
    let active = true, stop: (() => void) | undefined;
    const fail = () => { if (active) { setRows(null); setReadError(true); } };
    void import('@/services/registration').then(({ observeQueue }) => {
      if (active) stop = observeQueue(value => { if (active) { setRows(value); setReadError(false); } }, fail);
    }).catch(fail);
    return () => { active = false; stop?.(); };
  }, [attempt]);
  useEffect(() => {
    if (!needsClass) return;
    let active = true, stop: (() => void) | undefined;
    const fail = () => { if (active) { setClasses(null); setClassError(true); } };
    void import('@/services/praktikum').then(({ subscribeClasses }) => {
      if (active) stop = subscribeClasses(value => { if (active) { setClasses(value); setClassError(false); } }, fail);
    }).catch(fail);
    return () => { active = false; stop?.(); };
  }, [needsClass, classAttempt]);
  const start = (row: RegistrationRequest, decision: RegistrationDecision) => {
    if (lock.current || row.uid === uid || !isOnline) return;
    setClassId(''); setClassError(false); setClasses(null); setDecisionError(null); setReview({ row, decision });
  };
  const stillPending = !!rows?.some(row => row.uid === review?.row.uid);
  const canDecide = isOnline && stillPending && (!needsClass || !!classes?.some(c => c.id === classId));
  const retryQueue = () => { setReadError(false); setRows(null); setAttempt(a => a + 1); };
  const retryClasses = () => { setClassError(false); setClasses(null); setClassAttempt(a => a + 1); };
  const confirm = async () => {
    if (!review || lock.current || !canDecide) return;
    lock.current = true; setBusy(true); setDecisionError(null);
    try {
      const { decideRegistration } = await import('@/services/registration');
      await decideRegistration(uid, review.row.uid, review.decision, needsClass ? classId : undefined);
      setReview(null);
    } catch (failure) { setDecisionError(registrationMessage(failure)); }
    finally { lock.current = false; setBusy(false); }
  };
  return <RegistrationPage title="Verifikasi pendaftaran" onBack={() => router.replace('/aslab')}>
    {readError ? <><FormError message="Daftar pengajuan tidak dapat dimuat." /><Action label="Coba lagi" secondary onPress={retryQueue} /></> : rows === null ? <ActivityIndicator accessibilityLabel="Memuat pengajuan" /> : rows.length === 0 ? <Text style={styles.text}>Tidak ada pengajuan yang menunggu verifikasi.</Text> : <>
      <Text style={styles.label}>Menunggu verifikasi · {rows.length}</Text>
      {rows.map(row => <View key={row.uid} style={styles.card}>
        <Text style={styles.heading}>{row.name}</Text><Text style={styles.text}>{row.email}</Text>
        <Text style={styles.label}>Peran yang diajukan: {roleLabel(row.requestedRole)}</Text>
        <View style={styles.row}>
          <Action label="Setujui" onPress={() => start(row, 'approved')} disabled={!isOnline || busy || uid === row.uid} />
          <Action label="Tolak" secondary onPress={() => start(row, 'rejected')} disabled={!isOnline || busy || uid === row.uid} />
        </View>
      </View>)}
    </>}
    {review && <ConfirmDialogModal visible title={review.decision === 'approved' ? 'Setujui pengajuan?' : 'Tolak pengajuan?'}
      confirmLabel={review.decision === 'approved' ? 'Ya, setujui' : 'Ya, tolak'} busy={busy} disabled={!canDecide}
      onConfirm={() => void confirm()} onCancel={() => { if (!lock.current) setReview(null); }}
      summaryContent={<View style={styles.group}>
        <Text style={styles.label}>{review.row.name} · {roleLabel(review.row.requestedRole)}</Text><Text style={styles.text}>{review.row.email}</Text>
        {needsClass && <><Text style={styles.label}>Kelas praktikan</Text>
          {classError ? <Action secondary label="Muat ulang kelas" onPress={retryClasses} />
            : !classes ? <ActivityIndicator accessibilityLabel="Memuat kelas" /> : !classes.length ? <Text style={styles.text}>Belum ada kelas untuk dipilih.</Text> :
              <ScrollView style={{ maxHeight: 144 }} keyboardShouldPersistTaps="handled"><View accessibilityRole="radiogroup" style={styles.row}>
                {classes.map(c => <Choice key={c.id} label={c.name === c.id ? c.name : `${c.name} (${c.id})`} selected={classId === c.id} onPress={() => setClassId(c.id)} disabled={busy} />)}
              </View></ScrollView>}</>}
        <Text style={styles.text}>{!stillPending ? 'Pengajuan sudah tidak ada di antrean.' : !isOnline ? 'Anda sedang offline.' : review.decision === 'approved' ? 'Pastikan identitas dan peran sesuai sebelum membuka akses.' : 'Akun ini tidak akan mendapat akses praktikum.'}</Text>
        <FormError message={decisionError} />
      </View>} />}
  </RegistrationPage>;
}
