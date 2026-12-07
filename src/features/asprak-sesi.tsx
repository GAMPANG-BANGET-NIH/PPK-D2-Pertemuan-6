import { useLocalSearchParams, usePathname, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { subscribeAllPermissions } from '../services/izin-review';
import { ActivityIndicator, Text } from 'react-native';
import { RoleScreen } from '../components/role-screen';
import { Action, Chips, FieldRow, HomeHeroHeader, QuickActionsRow, SurfaceCard, UI, sheet } from '../components/presensi-ui';
import { campusDate, longDate } from '../components/month-calendar';
import { UserHeader } from '../components/user-header';
import { useAuth } from '../context/auth-context';
import { useAsprakWorkspace, useSessionTransition } from '../hooks/use-sesi';
import { formatRupiah } from '../services/keterlambatan';
import type { AsprakSessionItem } from '../services/sesi';
import type { AppUser, SessionStatus } from '../types';
import { RekapKehadiranContent } from './rekap-kehadiran';

type WorkspaceTab = 'sesi' | 'kelas' | 'jadwal' | 'rekap';
type SessionStatusFilter = 'semua' | SessionStatus;

type PendingTransition = {
  session: AsprakSessionItem;
  target: 'dibuka' | 'ditutup';
};

const NEXT_TRANSITION: Record<SessionStatus, 'dibuka' | 'ditutup' | null> = {
  belum_dibuka: 'dibuka',
  dibuka: 'ditutup',
  ditutup: null,
};

const labels = { belum_dibuka: 'Belum dibuka', dibuka: 'Dibuka', ditutup: 'Ditutup' };
const DAY_NAMES = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
  'Minggu',
] as const;

function formatDay(dayOfWeek: number): string {
  return DAY_NAMES[dayOfWeek - 1] ?? `Hari ke-${dayOfWeek}`;
}

function formatClock(date: Date | null): string {
  if (!date) return '-';
  return date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function firstParam(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) {
    return value[0]?.trim() || null;
  }
  return value?.trim() || null;
}

export type AsprakSesiScreenProps = {
  user?: AppUser | null;
  initialSessionId?: string | null;
  initialTab?: WorkspaceTab;
};

function PendingLeaveCard({ sessions, onPress }: { sessions: AsprakSessionItem[]; onPress: () => void }) {
  const [pending, setPending] = useState<{ sessionId: string; classId: string }[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    const stop = subscribeAllPermissions(rows => {
      if (!current) return;
      setPending(rows.filter(row => row.status === 'menunggu').map(({ sessionId, classId }) => ({ sessionId, classId })));
      setFailed(false);
    }, () => { if (current) setFailed(true); });
    return () => { current = false; stop(); };
  }, []);
  const allowed = new Map(sessions.map(s => [s.id, s.classId]));
  const rows = pending?.filter(row => allowed.get(row.sessionId) === row.classId);
  const classes = [...new Set(rows?.map(row => row.classId))];
  const subtitle = failed ? 'Ringkasan belum tersedia · buka Review Izin' : !rows ? 'Memuat pengajuan…' : rows.length
    ? `${rows.length} pengajuan pada ${classes.length === 1 ? `kelas ${classes[0]}` : `${classes.length} kelas`}`
    : 'Tidak ada pengajuan menunggu pada sesi penugasan.';
  return <SurfaceCard title="Izin menunggu review" subtitle={subtitle} icon="doc" onPress={onPress} />;
}

export default function AsprakSesiScreen(props: AsprakSesiScreenProps = {}) {
  const { user: authUser } = useAuth();
  const user = props.user !== undefined ? props.user : authUser;
  const router = useRouter();
  const params = useLocalSearchParams<{
    sessionId?: string | string[];
    tab?: string | string[];
  }>();

  const paramSessionId = props.initialSessionId ?? firstParam(params.sessionId);
  const rawTab = props.initialTab ?? firstParam(params.tab);
  const pathname = usePathname();
  const home = pathname !== '/asprak-sesi' && !rawTab && !paramSessionId;
  const profile = rawTab === 'profil';
  const activeTab: WorkspaceTab = rawTab === 'jadwal' || rawTab === 'kelas' || rawTab === 'rekap' ? rawTab : 'sesi';
  const snapshot = useAsprakWorkspace(user);
  // Fallback Sprint sebelumnya bukan penugasan dan tidak memberi hak mengelola sesi.
  const workspace = snapshot.scopeMode === 'assigned_labs' ? snapshot : {
    ...snapshot, classes: [], schedules: [], sessions: [], labs: [], responsibleLabs: [],
  };
  const transition = useSessionTransition();

  const [selectedLabFilter, setSelectedLabFilter] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<SessionStatusFilter>('semua');
  const [manualSessionId, setManualSessionId] = useState<string | null>(
    paramSessionId ?? null,
  );
  const [pending, setPending] = useState<PendingTransition | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  const classMap = useMemo(
    () => new Map(workspace.classes.map((c) => [c.id, c.name])),
    [workspace.classes],
  );
  const labMap = useMemo(
    () => new Map(workspace.labs.map((l) => [l.id, l])),
    [workspace.labs],
  );

  const resolveClassName = (classId: string) => classMap.get(classId) ?? (classId || '-');

  const filteredSessions = useMemo(
    () =>
      workspace.sessions.filter(
        (s) =>
          (selectedLabFilter === null || s.labId === selectedLabFilter) &&
          (statusFilter === 'semua' || s.status === statusFilter),
      ),
    [workspace.sessions, selectedLabFilter, statusFilter],
  );

  const selectedSession = useMemo<AsprakSessionItem | null>(() => {
    if (manualSessionId) {
      const explicit = workspace.sessions.find((s) => s.id === manualSessionId);
      if (explicit) return explicit;
    }
    const openFirst = filteredSessions.find((s) => s.status === 'dibuka');
    if (openFirst) return openFirst;
    const upcoming = filteredSessions.find((s) => s.status === 'belum_dibuka');
    return upcoming ?? filteredSessions[0] ?? workspace.sessions[0] ?? null;
  }, [manualSessionId, workspace.sessions, filteredSessions]);

  const pendingLiveSession = useMemo(() => {
    if (!pending) return null;
    return workspace.sessions.find((s) => s.id === pending.session.id) ?? null;
  }, [pending, workspace.sessions]);

  const openCount = useMemo(
    () => workspace.sessions.filter((s) => s.status === 'dibuka').length,
    [workspace.sessions],
  );

  function requestSessionTransition(session: AsprakSessionItem) {
    const next = NEXT_TRANSITION[session.status];
    if (!next) return;
    setFeedbackBanner(null);
    setModalError(null);
    setPending({ session, target: next });
  }

  function cancelTransitionModal() {
    if (transition.busy) return;
    setPending(null);
    setModalError(null);
  }

  async function confirmSessionTransition() {
    if (!pending) return;
    const { session, target } = pending;

    if (!pendingLiveSession || !transition.isOnline || transition.busy) {
      setModalError('Sesi tidak tersedia atau perangkat offline.'); return;
    }
    if (pendingLiveSession.status !== session.status) {
      setModalError(
        `Status sesi telah berubah menjadi "${labels[pendingLiveSession.status]}". Tutup dialog ini dan periksa status terbaru.`,
      );
      return;
    }

    const res =
      target === 'dibuka'
        ? await transition.open(session.id)
        : await transition.close(session.id);

    if (!res.ok) {
      setModalError(res.message);
      return;
    }

    setPending(null);
    setModalError(null);
    setManualSessionId(session.id);
    setFeedbackBanner(
      target === 'dibuka'
        ? `Sesi "${session.title}" (${resolveClassName(session.classId)}) berhasil dibuka. Status tersinkron langsung ke aplikasi praktikan.`
        : `Sesi "${session.title}" (${resolveClassName(session.classId)}) berhasil ditutup permanen.`,
    );
  }

  const detail = !!paramSessionId && activeTab === 'sesi';
  const session = paramSessionId ? workspace.sessions.find(s => s.id === paramSessionId) : selectedSession;
  const lab = session?.labId ? labMap.get(session.labId) : null;
  function openTab(tab: WorkspaceTab, sessionId?: string) {
    const params = { tab, ...(sessionId && { sessionId }) };
    router.push({ pathname:'/asprak-sesi', params });
  }
  if (!user || user.role !== 'asprak') return <Text style={sheet.note}>Halaman khusus Asprak.</Text>;
  const today = campusDate();
  const next = workspace.sessions.filter(s => s.date >= today && s.status !== 'ditutup').sort((a,b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime))[0];
  const row = next ?? selectedSession;
  const title = pending ? 'Konfirmasi sesi' : profile ? 'Profil' : home ? 'Beranda' : detail ? 'Detail sesi' : activeTab === 'rekap' ? 'Rekap sesi' : 'Sesi';
  const recap = () => session ? router.push({pathname:'/rekap',params:{sessionId:session.id}}) : openTab('sesi');
  return <RoleScreen role="asprak" title={title} active={home ? 'home' : profile ? 'profil' : 'sesi'} back={pending ? cancelTransitionModal : detail || activeTab === 'rekap' ? true : undefined}>
    {profile ? <UserHeader profile detail={workspace.responsibleLabs.map(l => l.name).join(', ')} /> : <>
      {home && <><HomeHeroHeader ctaLabel="Lihat sesi" onPressCta={() => openTab('sesi')} />
        <QuickActionsRow items={[
          {key:'sesi',label:'Sesi',icon:'calendar',accent:true,onPress:() => openTab('sesi')},
          {key:'izin',label:'Review Izin',icon:'doc',onPress:() => router.push('/asisten-izin')},
          {key:'rekap',label:'Rekap',icon:'chart',onPress:recap},
          {key:'maps',label:'Peta Lab',icon:'pin',onPress:() => router.push('/maps')},
        ]} /></>}
      {!transition.isOnline && <Text style={sheet.alert}>Perangkat offline. Perubahan status sesi dinonaktifkan.</Text>}
      {!!feedbackBanner && <Text accessibilityLiveRegion="polite" style={sheet.note}>{feedbackBanner}</Text>}
      {workspace.loading ? <ActivityIndicator color={UI.primary} /> : workspace.error ? <><Text accessibilityRole="alert" style={sheet.alert}>{workspace.error}</Text><Action title="Muat ulang data" onPress={workspace.retry} /></> : home ? <>
        <SurfaceCard title={row?.date === today ? 'Sesi hari ini' : 'Jadwal sesi'} subtitle={row ? `${row.title} · ${longDate(row.date)} · ${row.startTime}–${row.endTime}` : 'Belum ada sesi dalam penugasan.'} icon="calendar" onPress={() => openTab('sesi',row?.id)} />
        <PendingLeaveCard key={user.uid} sessions={workspace.sessions} onPress={() => router.push('/asisten-izin')} />
        <SurfaceCard title="Pantau rekap sesi" subtitle={`${openCount} sesi dibuka · ${workspace.responsibleLabs.length} laboratorium penugasan`} icon="chart" onPress={recap} />
        <SurfaceCard title="Peta Lab" subtitle="Pantau lokasi laboratorium, radius presensi, dan aktivitas realtime" icon="pin" onPress={() => router.push('/maps')} />
      </> : !workspace.responsibleLabs.length ? <Text style={sheet.note}>Belum ada penugasan laboratorium. Hubungi Aslab.</Text> : pending ? <>
        <SurfaceCard icon="calendar" title={pending.target === 'dibuka' ? 'Buka sesi praktikum?' : 'Tutup sesi praktikum?'} subtitle={`${pending.session.title} · ${resolveClassName(pending.session.classId)} · ${longDate(pending.session.date)} · ${pending.session.startTime}`} pillLabel={labels[pendingLiveSession?.status ?? pending.session.status]} />
        {pending.target === 'ditutup' && <Text style={sheet.note}>Sesi yang ditutup tidak dapat dibuka ulang.</Text>}
        {pendingLiveSession && pendingLiveSession.status !== pending.session.status && (
          <Text accessibilityRole="alert" style={sheet.alert}>
            Status sesi telah berubah menjadi &quot;{labels[pendingLiveSession.status]}&quot;. Kembali untuk melihat status terbaru.
          </Text>
        )}
        {!pendingLiveSession && (
          <Text accessibilityRole="alert" style={sheet.alert}>
            Sesi tidak lagi tersedia dalam daftar penugasan Anda.
          </Text>
        )}
        {!!modalError && <Text accessibilityRole="alert" style={sheet.alert}>{modalError}</Text>}
        <Action title={pending.target === 'dibuka' ? 'Ya, buka sesi' : 'Ya, tutup sesi'} busy={transition.busy} disabled={!transition.isOnline || pendingLiveSession?.status !== pending.session.status} onPress={confirmSessionTransition} />
        <Action title="Batal" secondary disabled={transition.busy} onPress={cancelTransitionModal} />
      </> : activeTab === 'rekap' ? <RekapKehadiranContent sessionId={session?.id ?? null} classLabel={session ? resolveClassName(session.classId) : undefined} onBackToSessions={() => openTab('sesi')} /> : detail ? (session ? <>
        <FieldRow label="Kelas" value={`${session.title} · ${resolveClassName(session.classId)}`} />
        <SurfaceCard icon="calendar" title={[longDate(session.date), lab?.name ?? session.labId].filter(Boolean).join(' · ')}
          subtitle={[`${session.startTime}–${session.endTime}`, lab?.gracePeriodMinutes != null && `Toleransi ${lab.gracePeriodMinutes} menit`].filter(Boolean).join(' · ')}
          pillLabel={labels[session.status]} pillTone={session.status === 'dibuka' ? 'success' : 'neutral'} />
        <Action title="Lihat rekap" onPress={recap} />
        {NEXT_TRANSITION[session.status] && <Action title={session.status === 'dibuka' ? 'Tutup sesi' : 'Buka sesi'} secondary disabled={!transition.isOnline || transition.busy} onPress={() => requestSessionTransition(session)} />}
        <Text style={sheet.note}>Sesi yang ditutup tidak dapat dibuka ulang.</Text>
        {session.openedAt && <Text style={sheet.note}>Dibuka {formatClock(session.openedAt)}{session.closedAt && ` · Ditutup ${formatClock(session.closedAt)}`}</Text>}
      </> : <Text style={sheet.note}>Sesi tidak ditemukan dalam penugasan Anda.</Text>) : <>
        <Chips value={activeTab} items={[{key:'kelas',label:'Kelas'},{key:'jadwal',label:'Jadwal'},{key:'sesi',label:'Sesi'}]} onChange={key => router.setParams({tab:key, sessionId:''})} />
        {activeTab === 'kelas' ? <>
          {workspace.responsibleLabs.map(l => <SurfaceCard icon="lab" key={l.id} title={l.name} subtitle={[l.mataKuliah,l.radiusMeters != null && `Radius ${l.radiusMeters} m`,l.gracePeriodMinutes != null && `Toleransi ${l.gracePeriodMinutes} menit`,l.lateFineAmount != null && formatRupiah(l.lateFineAmount)].filter(Boolean).join(' · ')} pillLabel={l.active ? '● Aktif' : '■ Nonaktif'} pillTone={l.active?'success':'neutral'} onPress={() => router.push({ pathname: '/maps', params: { labId: l.id } })} />)}
          {workspace.classes.map(c => <SurfaceCard key={c.id} title={c.name} icon="user" />)}
          <Action title="Kelola kelas" secondary onPress={() => router.push({ pathname: '/kelola', params: { tab: 'kelas' } })} />
        </> : activeTab === 'jadwal' ? <>
          <Action title="Kelola jadwal" secondary onPress={() => router.push({ pathname: '/kelola', params: { tab: 'jadwal' } })} />
          {!workspace.schedules.length && <Text style={sheet.note}>Belum ada jadwal praktikum.</Text>}
          {workspace.schedules.map(s => <SurfaceCard icon="calendar" key={s.id} title={s.course} subtitle={[formatDay(s.dayOfWeek),`${s.startTime}–${s.endTime}`,resolveClassName(s.classId),s.room,s.labId && labMap.get(s.labId)?.name].filter(Boolean).join(' · ')} />)}
        </> : <>
          <Action title="Kelola sesi" secondary onPress={() => router.push({ pathname: '/kelola', params: { tab: 'sesi' } })} />
          <Text style={sheet.label}>Filter laboratorium</Text>
          <Chips value={selectedLabFilter ?? ''} items={[{key:'',label:'Semua lab'},...workspace.responsibleLabs.map(l => ({key:l.id,label:l.name}))]} onChange={id => setSelectedLabFilter(id || null)} />
          <Chips value={statusFilter} items={(['semua','dibuka','belum_dibuka','ditutup'] as const).map(key => ({key,label:key === 'semua'?'Semua':labels[key]}))} onChange={setStatusFilter} />
          {filteredSessions.map(s => <SurfaceCard key={s.id} icon="calendar" title={`${s.title} · ${resolveClassName(s.classId)}`} subtitle={`${longDate(s.date)} · ${s.startTime}–${s.endTime}`} pillLabel={labels[s.status]} pillTone={s.status === 'dibuka'?'success':'neutral'} onPress={() => openTab('sesi',s.id)} />)}
          {!filteredSessions.length && <Text style={sheet.note}>Tidak ada sesi pada filter ini.</Text>}
        </>}
      </>}
    </>}
  </RoleScreen>;
}
