import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, View } from 'react-native';

import { RoleScreen } from '@/components/role-screen';
import { Action, Chips, FieldRow, sheet, SurfaceCard, UI } from '@/components/presensi-ui';
import { useAuth } from '@/context/auth-context';
import { useNetwork } from '@/hooks/use-network';
import { aiReviewText, filterPermissions, PermissionReviewError } from '@/lib/izin-review-policy';
import type { PermissionDecision, ReviewFilter } from '@/lib/izin-review-policy';
import { decidePermission, subscribeAllPermissions } from '@/services/izin-review';
import { subscribeAsprakWorkspace } from '@/services/sesi';
import type { AppUser, PermissionRequest } from '@/types';
import { getErrorMessage } from '@/utils/errors';

const labels: Record<ReviewFilter, string> = {
  semua: 'Semua', menunggu: 'Menunggu', disetujui: 'Disetujui', ditolak: 'Ditolak',
};
const message = (error: unknown) => error instanceof PermissionReviewError ? error.message : getErrorMessage(error);
const time = (date: Date | null) => date ? date.toLocaleString('id-ID') : 'Belum tersedia';

type Confirmation = { id: string; decision: PermissionDecision };

export default function IzinReviewView() {
  const { user, loading: authLoading } = useAuth();
  if (authLoading || !user || user.role !== 'asprak') {
    return <Text>Halaman ini khusus Asprak.</Text>;
  }
  return <ReviewPermissions key={user.uid} user={user} />;
}

function ReviewPermissions({ user }: { user: AppUser }) {
  const { isOnline } = useNetwork();
  const [rows, setRows] = useState<PermissionRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [filter, setFilter] = useState<ReviewFilter>('menunggu');
  const [detailId, setDetailId] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [probes, setProbes] = useState<string[] | null>(null);
  const writing = useRef(false);
  const latest = useRef({ user, isOnline, rows, confirmation });
  const mounted = useRef(false);
  useEffect(() => { latest.current = { user, isOnline, rows, confirmation }; });
  const uid = user.uid;

  // Scope review izin (SRS-F11): hanya izin pada sesi milik workspace penugasan Asprak
  // (laboratories/{labId}/asprak/{uid}), konsisten dengan PendingLeaveCard di beranda Asprak.
  useEffect(() => {
    mounted.current = true;
    const stopScope = subscribeAsprakWorkspace(uid, workspace => {
      if (!mounted.current) return;
      setProbes(workspace.sessions.map(session => session.id));
    }, () => { if (mounted.current) setProbes([]); });
    return () => { mounted.current = false; stopScope(); };
  }, [uid]);

  useEffect(() => {
    mounted.current = true;
    let active = true;
    const failed = (error: unknown) => {
      if (active) { setLoadError(message(error)); setLoading(false); }
    };
    let unsubscribe: (() => void) | undefined;
    try {
      unsubscribe = subscribeAllPermissions(permissions => {
        if (active) { setRows(permissions); setLoading(false); setLoadError(''); }
      }, failed, probes === null ? undefined : { sessionIds: probes });
    } catch (error) { failed(error); }
    return () => { active = false; mounted.current = false; unsubscribe?.(); };
  }, [uid, retry, probes]);

  const requestDecision = (row: PermissionRequest, decision: PermissionDecision) => {
    if (writing.current || row.status !== 'menunggu') return;
    setFeedback('');
    if (!latest.current.isOnline) { setFeedback('Anda sedang offline. Hubungkan internet sebelum memutuskan izin.'); return; }
    setConfirmation({ id: row.id, decision });
  };
  const cancel = () => { if (!writing.current) setConfirmation(null); };
  const confirm = async () => {
    if (writing.current) return;
    const current = latest.current;
    const choice = current.confirmation;
    const row = current.rows.find(item => item.id === choice?.id);
    if (!choice || !current.user || current.user.role !== 'asprak') return;
    if (!current.isOnline) { setFeedback('Anda sedang offline. Hubungkan internet sebelum memutuskan izin.'); return; }
    if (!row || row.status !== 'menunggu') {
      setConfirmation(null); setFeedback('Izin sudah diputuskan atau tidak lagi tersedia.'); return;
    }
    writing.current = true;
    setSubmitting(true);
    setFeedback('');
    try {
      await decidePermission(row.id, choice.decision, current.user.uid);
      if (!mounted.current || latest.current.user.uid !== current.user.uid) return;
      // Successful transaction acknowledgement, not an optimistic backend claim.
      setRows(previous => previous.map(item => item.id === row.id ? {
        ...item, status: choice.decision, decidedBy: current.user.uid,
      } : item));
      setConfirmation(null);
      setFeedback('Keputusan izin tersimpan.');
    } catch (error) {
      if (mounted.current && latest.current.user.uid === current.user.uid) setFeedback(message(error));
    } finally { writing.current = false; if (mounted.current) setSubmitting(false); }
  };

  const visible = filterPermissions(rows, filter);
  const selected = rows.find(row => row.id === confirmation?.id);
  const canConfirm = !!selected && selected.status === 'menunggu' && isOnline && !submitting;

  const row = rows.find(item => item.id === detailId);
  return <RoleScreen role="asprak" title={row ? 'Detail pengajuan' : 'Review Izin'} active="izin" back={row ? () => setDetailId(null) : undefined}>
    {!isOnline && <Text style={sheet.note}>Offline: keputusan tidak dapat disimpan.</Text>}
    {!!feedback && <Text accessibilityLiveRegion="polite" style={sheet.note}>{feedback}</Text>}
    {loading ? <><ActivityIndicator color={UI.primary} /><Text style={sheet.note}>Memuat izin...</Text></> : loadError ? <>
      <Text accessibilityRole="alert" style={sheet.alert}>{loadError}</Text><Action title="Coba lagi" onPress={() => { setLoading(true); setLoadError(''); setRetry(value => value + 1); }} />
    </> : row ? <>
      <FieldRow label="Pengajuan" value={`${row.name} · ${row.sessionTitle}`} />
      <SurfaceCard icon="doc" title="Alasan praktikan" subtitle={row.reason} />
      <SurfaceCard icon="chart" title="Saran AI lokal" subtitle={`${aiReviewText(row.aiResult)} · ${row.aiResult.model}${row.aiResult.experimental ? ' (eksperimental)' : ''}. Saran bukan keputusan akhir.`} />
      {row.status === 'menunggu' ? <>
        <Action title="Setujui izin" disabled={submitting || !isOnline} onPress={() => requestDecision(row,'disetujui')} />
        <Action title="Tolak izin" secondary disabled={submitting || !isOnline} onPress={() => requestDecision(row,'ditolak')} />
      </> : <SurfaceCard title="Keputusan terkunci" subtitle={`${row.decidedBy ?? 'Belum tersedia'} · ${time(row.decidedAt)}`} pillLabel={labels[row.status]} pillTone={row.status==='disetujui'?'success':'danger'} />}
      <Text style={sheet.note}>Kelas {row.classId} · {row.sessionId} · Diajukan {time(row.createdAt)}</Text>
    </> : <>
      <Chips value={filter} onChange={setFilter} items={(['menunggu','disetujui','ditolak','semua'] as const).map(key => ({key,label:labels[key]}))} />
      {!visible.length && <Text style={sheet.note}>Belum ada pengajuan izin untuk filter {labels[filter]}.</Text>}
      {visible.map(item => <SurfaceCard key={item.id} icon="doc" title={`${item.name} · ${item.sessionTitle}`} subtitle={`${time(item.createdAt)} · ${item.classId}`} pillLabel={labels[item.status]} pillTone={item.status==='menunggu'?'warning':item.status==='disetujui'?'success':'danger'} onPress={() => setDetailId(item.id)} />)}
    </>}
    <Modal visible={confirmation !== null} transparent animationType="fade" onRequestClose={cancel}>
      <View style={styles.overlay}><View style={sheet.panel}>
        <Text accessibilityRole="header" style={sheet.heading}>Konfirmasi keputusan</Text>
        <Text style={sheet.note}>{confirmation?.decision === 'disetujui' ? 'Setujui' : 'Tolak'} izin {selected?.name ?? ''} untuk {selected?.sessionTitle ?? ''}? Keputusan final tidak dapat diubah.</Text>
        {selected && <Text selectable style={sheet.note}>{selected.reason}</Text>}
        {!canConfirm && !submitting && <Text style={sheet.alert}>Kondisi pengajuan berubah atau perangkat offline.</Text>}
        {!!feedback && <Text accessibilityLiveRegion="polite" style={sheet.note}>{feedback}</Text>}
        <Action title={confirmation?.decision === 'disetujui' ? 'Ya, setujui' : 'Ya, tolak'} disabled={!canConfirm} busy={submitting} onPress={confirm} />
        <Action title="Batal" secondary disabled={submitting} onPress={cancel} />
      </View></View>
    </Modal>
  </RoleScreen>;
}

const styles = StyleSheet.create({ overlay: { flex: 1, padding: 20, justifyContent: 'center', backgroundColor: 'rgba(18,36,65,0.45)' } });
