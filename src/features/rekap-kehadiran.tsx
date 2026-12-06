import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { useAuth } from '../context/auth-context';
import { useSessionRecap } from '../hooks/use-keterlambatan';
import { useAsprakSessions } from '../hooks/use-sesi';
import { describeAttendanceStatus, formatFineStatusLabel, formatRupiah, type ResolvedAttendanceStatus } from '../services/keterlambatan';
import { Action, Chips, FieldRow, Metrics, SurfaceCard, UI, sheet } from '../components/presensi-ui';
import { RoleScreen } from '../components/role-screen';
import { longDate } from '../components/month-calendar';

type RecapFilter = 'semua' | ResolvedAttendanceStatus;
export type RekapKehadiranContentProps = {
  sessionId: string | null;
  classLabel?: string;
  onBackToSessions?: () => void;
};

/**
 * Panel isi rekap kehadiran yang dapat dipasang langsung di dalam `/asprak-sesi`
 * maupun dirender sebagai halaman penuh pada `/rekap?sessionId=<id>`.
 */
export function RekapKehadiranContent({
  sessionId,
  classLabel,
  onBackToSessions,
}: RekapKehadiranContentProps) {
  const recap = useSessionRecap(sessionId, Boolean(sessionId));
  const [statusFilter, setStatusFilter] = useState<RecapFilter>('semua');

  const [expanded,setExpanded] = useState(false);
  if (!sessionId) return <><Text style={sheet.note}>Pilih sesi untuk dipantau.</Text>{onBackToSessions && <Action title="Pilih dari daftar sesi" onPress={onBackToSessions} />}</>;
  if (recap.loading) return <ActivityIndicator accessibilityLabel="Memuat rekap sesi" color={UI.primary} />;
  if (recap.error) return <><Text accessibilityRole="alert" style={sheet.alert}>{recap.error}</Text><Action title="Muat ulang rekap" onPress={recap.retry} /></>;
  if (!recap.session) return <Text style={sheet.note}>Sesi tidak ditemukan.</Text>;
  const { session, lab, rows, summary } = recap;
  const visible = rows.filter(r => statusFilter === 'semua' || statusFilter === r.status);
  return <>
    <FieldRow label="Sesi" value={`${session.title} · ${longDate(session.date)}`} />
    <Metrics items={[["Hadir",summary.hadir],["Terlambat",summary.terlambat],["Izin",summary.izin]]} />
    <Text style={sheet.note}>Belum hadir: {summary.belumHadir} · Total: {summary.total}</Text>
    {visible.map(row => {
      const presentation = describeAttendanceStatus(row.status, row.lateMinutes);
      const pillTone =
        row.status === 'hadir'
          ? 'success'
          : row.status === 'terlambat'
            ? 'warning'
            : row.status === 'izin'
              ? 'info'
              : 'neutral';
      return <SurfaceCard key={row.uid} icon={row.status === 'izin' ? 'doc' : row.status === 'belum_hadir' ? 'user' : 'check'} title={row.name}
        pillLabel={presentation.recapLabel} pillTone={pillTone}
        subtitle={[row.attendedAt?.toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'}),row.classId,typeof row.distanceMeters === 'number' && `GPS ${Math.round(row.distanceMeters)} m`,row.permissionReason,row.fine && `${formatRupiah(row.fine.amount)} · ${formatFineStatusLabel(row.fine.status)}`].filter(Boolean).join(' · ') || undefined} />;
    })}
    {!visible.length && <Text style={sheet.note}>{summary.total ? 'Tidak ada praktikan pada filter ini.' : 'Belum ada peserta terdaftar.'}</Text>}
    <Action title={expanded ? 'Tutup filter dan aturan sesi' : 'Filter dan aturan sesi'} secondary onPress={() => setExpanded(!expanded)} />
    {expanded && <><Chips value={statusFilter} items={[{key:'semua',label:'Semua'},{key:'hadir',label:'Hadir'},{key:'terlambat',label:'Terlambat'},{key:'izin',label:'Izin'},{key:'belum_hadir',label:'Belum hadir'}]} onChange={setStatusFilter} />
      <SurfaceCard title={lab?.name ?? session.labId ?? 'Laboratorium belum ditautkan'} subtitle={[classLabel ?? session.classId,`${session.startTime}–${session.endTime}`,session.status.replace('_',' '),recap.gracePeriodMinutes == null ? 'Toleransi belum diatur' : `Toleransi ${recap.gracePeriodMinutes} menit`,recap.lateFineAmount != null && formatRupiah(recap.lateFineAmount)].filter(Boolean).join(' · ')} />
      <Text style={sheet.note}>Daftar peserta: {recap.rosterSource === 'lab_members' ? 'anggota lab' : 'kelas'}. Izin disetujui bebas denda; pembayaran tidak mengubah catatan keterlambatan.</Text></>}
  </>;
}
export default function RekapKehadiranScreen() {
  const { user } = useAuth();
  const params = useLocalSearchParams<{ sessionId?: string | string[] }>();
  const id = (Array.isArray(params.sessionId) ? params.sessionId[0] : params.sessionId)?.trim();
  const scope = useAsprakSessions(user?.role === 'asprak' && id ? user.uid : null);
  if (user?.role !== 'asprak') return <Text style={sheet.note}>Halaman khusus Asprak.</Text>;
  return <RoleScreen role="asprak" title="Rekap sesi" active="sesi" back>
    {!id ? <Text style={sheet.note}>Pilih sesi untuk dipantau.</Text> : scope.error ? <>
      <Text accessibilityRole="alert" style={sheet.alert}>{scope.error}</Text>
      <Action secondary title="Muat ulang penugasan" onPress={scope.retry} />
    </> : scope.loading ? <ActivityIndicator accessibilityLabel="Memuat penugasan" color={UI.primary} /> :
      scope.sessions.some(session => session.id === id)
        ? <RekapKehadiranContent key={`${user.uid}:${id}`} sessionId={id} />
        : <Text style={sheet.note}>Sesi tidak tersedia dalam penugasan Anda.</Text>}
  </RoleScreen>;
}
