import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { MonthCalendar, campusDate, longDate } from '../components/month-calendar';
import { Action, FieldRow, HomeHeroHeader, QuickActionsRow, StatusPill, SurfaceCard, UI, sheet } from '../components/presensi-ui';
import { RoleScreen } from '../components/role-screen';
import { UserHeader } from '../components/user-header';
import { usePraktikanAttendanceStanding } from '../hooks/use-keterlambatan';
import { usePresensi } from '../hooks/use-presensi';
import { formatFineStatusLabel, formatRupiah } from '../services/keterlambatan';
import { formatDistanceMeters } from '../services/lokasi';
import type { AppUser, Session } from '../types';

const titles = { home: 'Beranda', jadwal: 'Jadwal', rekap: 'Rekap', profil: 'Profil', lainnya: 'Lainnya', izin: 'Pilih sesi izin' } as const;
const status = { dibuka: 'Sesi dibuka', ditutup: 'Sesi ditutup', belum_dibuka: 'Belum dibuka' };
const days = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
const range = (s: {startTime: string; endTime: string}) => `${s.startTime}–${s.endTime}`;
const byTime = (a: Session,b: Session) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime);
const dayOfWeek = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay() || 7;
const clock = (d: Date) => d.toLocaleTimeString('id-ID', {hour:'2-digit', minute:'2-digit', timeZone:'Asia/Jakarta'});

export default function PraktikanScreen({ user }: { user: AppUser | null }) {
  const router = useRouter();
  const params = useLocalSearchParams<{tab?:string; day?:string}>();
  const tab = Object.hasOwn(titles,params.tab ?? '') ? params.tab as keyof typeof titles : 'home';
  const { sessions, schedules, loading: loadingSessions, error: sessionsError, retry: retrySessions } = usePresensi(user?.role === 'praktikan' ? user : null);
  const standing = usePraktikanAttendanceStanding(user, sessions);
  const [chosenMonth, setMonth] = useState<string | null>(null);
  const [recapDay, setRecapDay] = useState<string>();
  const [scheduleDay, setScheduleDay] = useState<string>();
  const today = campusDate();
  const ordered = [...sessions].sort(byTime);
  const date = tab === 'jadwal' && typeof params.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(params.day)
    && new Date(`${params.day}T12:00:00Z`).toJSON()?.slice(0,10) === params.day ? params.day : undefined;
  const focus = ordered.find(s => s.date === today && s.status === 'dibuka') ?? ordered.find(s => s.date >= today) ?? ordered.at(-1);
  const month = chosenMonth ?? (date || (tab === 'jadwal' ? scheduleDay : undefined) || focus?.date || today).slice(0,7);
  const monthly = ordered.filter(s => s.date.startsWith(month));
  const labelLab = (s: Session) => s.labId ? standing.labsById.get(s.labId)?.name ?? s.labId : '';
  const go = (href: Href) => router.push(href);
  const dayLink = (value: string) => go({ pathname:'/praktikan',params:{tab:'jadwal',day:value} });
  const route = (pathname: '/izin' | '/presensi-lokasi', sessionId?: string) => go(sessionId ? {pathname,params:{sessionId}} : pathname);
  const error = sessionsError || standing.error;
  const retryAll = retrySessions || standing.retry ? () => { retrySessions?.(); standing.retry?.(); } : undefined;
  const loading = loadingSessions || standing.loading;
  const selectedDay = date ?? scheduleDay;
  const daySessions = selectedDay ? ordered.filter(s => s.date === selectedDay) : [];
  const weekly = schedules.filter(s => !selectedDay || s.dayOfWeek === dayOfWeek(selectedDay));
  const marked = new Set(monthly.map(s => s.date));
  const sessionCounts = new Map<string, number>();
  if (tab === 'jadwal') for (const s of monthly) sessionCounts.set(s.date, (sessionCounts.get(s.date) ?? 0) + 1);
  const orphanHistory = standing.attendanceHistory.filter(r => !sessions.some(s => s.id === r.sessionId));
  const datedHistory = orphanHistory.map(r => ({ record:r, date:r.attendedAt ? campusDate(r.attendedAt) : r.sessionDate }));
  if (tab === 'rekap') datedHistory.forEach(row => { if (row.date) marked.add(row.date); });
  const showRecap = monthly.filter(s => !recapDay || s.date === recapDay);
  const selectedRecords = datedHistory.filter(r => !r.date || (r.date.startsWith(month) && (!recapDay || r.date === recapDay)));
  if (!user || user.role !== 'praktikan') return <Text style={sheet.note}>Silakan masuk sebagai praktikan.</Text>;
  const back = date ? () => router.canGoBack() ? router.back() : router.replace('/praktikan?tab=jadwal') : tab === 'lainnya' || tab === 'izin' ? true : undefined;
  return <RoleScreen role="praktikan" active={tab === 'lainnya' ? 'home' : tab === 'izin' ? 'jadwal' : tab} title={date ? 'Detail hari' : titles[tab]} back={back}>
    {tab === 'home' && <>
      <HomeHeroHeader ctaLabel="Presensi GPS" onPressCta={() => route('/presensi-lokasi')} />
      <QuickActionsRow items={[
        { key:'presensi', label:'Presensi', icon:'check', accent: true, onPress:() => route('/presensi-lokasi') },
        { key:'izin', label:'Izin', icon:'doc', onPress:() => go('/praktikan?tab=izin') },
        { key:'tagihan', label:'Tagihan', icon:'wallet', badge: standing.unpaidFines.length > 0 ? standing.unpaidFines.length : undefined, onPress:() => go('/tagihan') },
        { key:'lainnya', label:'Lainnya', icon:'dots', onPress:() => go('/praktikan?tab=lainnya') },
      ]} />
    </>}
    {(tab === 'jadwal' || tab === 'rekap' || tab === 'home') && (error ? <>
      <Text accessibilityRole="alert" style={sheet.alert}>{error}</Text>
      {retryAll && <Action title="Coba lagi" secondary onPress={retryAll} />}
    </> : loading ? <ActivityIndicator accessibilityLabel="Memuat data praktikum" color={UI.primary} /> : null)}
    {tab === 'home' && !error && !loading && <>
      <SurfaceCard icon="calendar" title={focus?.date === today ? 'Jadwal presensi hari ini' : focus && focus.date < today ? 'Sesi terakhir' : 'Jadwal presensi berikutnya'}
        subtitle={focus ? `${focus.title} · ${range(focus)}` : 'Belum ada sesi untuk kelas Anda.'} onPress={() => focus ? dayLink(focus.date) : go('/praktikan?tab=jadwal')} />
      <SurfaceCard icon="check" title="Status presensi" subtitle={focus ? `${longDate(focus.date)} · ${standing.standingBySession.get(focus.id)?.presentation.praktikanLabel ?? status[focus.status]}` : 'Belum ada catatan sesi.'} onPress={() => go('/praktikan?tab=rekap')} />
      <SurfaceCard icon="wallet" title="Tagihan denda" subtitle={standing.unpaidFines.length ? `${standing.unpaidFines.length} tagihan menunggu pembayaran · ${formatRupiah(standing.totalUnpaidAmount)}` : 'Tidak ada tagihan tertunggak.'} pillLabel={standing.unpaidFines.length ? `${standing.unpaidFines.length} belum dibayar` : undefined} pillTone={standing.unpaidFines.length ? 'warning' : undefined} onPress={() => go('/tagihan')} />
      <SurfaceCard icon="pin" title="Peta Lab" subtitle="Pantau lokasi, radius presensi, dan aktivitas laboratorium" onPress={() => go('/maps')} />
    </>}
    {tab === 'izin' && (sessionsError ? <>
      <Text accessibilityRole="alert" style={sheet.alert}>{sessionsError}</Text>
      {retrySessions && <Action title="Coba lagi" secondary onPress={retrySessions} />}
    </> : loadingSessions ?
      <ActivityIndicator accessibilityLabel="Memuat sesi kelas" color={UI.primary} /> : ordered.length ? ordered.map(s =>
      <SurfaceCard key={s.id} icon="calendar" title={s.title} subtitle={`${longDate(s.date)} · ${range(s)} · ${s.classId}`}
        pillLabel={status[s.status]} pillTone={s.status === 'dibuka' ? 'success' : 'neutral'} onPress={() => route('/izin', s.id)} />)
      : <Text style={sheet.note}>Belum ada sesi untuk kelas Anda.</Text>)}
    {tab === 'profil' && <UserHeader profile />}
    {tab === 'lainnya' && <>
      <SurfaceCard icon="pin" title="Peta Lab" subtitle="Lokasi, radius dan aktivitas lab" onPress={() => go('/maps')} />
      <SurfaceCard icon="doc" title="Izin" subtitle="Ajukan izin dan cek status" onPress={() => go('/praktikan?tab=izin')} />
      <SurfaceCard icon="wallet" title="Tagihan" subtitle="Denda dan riwayat pembayaran" onPress={() => go('/tagihan')} />
      <SurfaceCard icon="wallet" title="Riwayat pembayaran" onPress={() => go('/riwayat-pembayaran')} />
    </>}
    {!date && (tab === 'jadwal' || tab === 'rekap') && <MonthCalendar month={month} dates={marked} sessionCounts={tab === 'jadwal' ? sessionCounts : undefined} selected={tab === 'rekap' ? recapDay : scheduleDay}
      onChangeMonth={m => {setMonth(m); setRecapDay(undefined);}} onDay={d => tab === 'jadwal' ? setScheduleDay(d) : setRecapDay(d === recapDay ? undefined : d)} />}
    {tab === 'jadwal' && !selectedDay && monthly.map(s => <SurfaceCard key={s.id} icon="calendar" title={longDate(s.date)}
      subtitle={[s.title,labelLab(s),range(s)].filter(Boolean).join(' · ')} onPress={() => dayLink(s.date)} />)}
    {tab === 'jadwal' && !selectedDay && !loading && !error && !monthly.length && <Text style={sheet.note}>Belum ada sesi bertanggal pada bulan ini.</Text>}
    {tab === 'jadwal' && selectedDay && <FieldRow label="Tanggal" value={longDate(selectedDay,true)} />}
    {tab === 'jadwal' && !date && daySessions.map(s => <SurfaceCard key={s.id} icon="calendar" title={s.title}
      subtitle={`${range(s)} · ${labelLab(s) || 'Laboratorium belum ditautkan'} · Asprak: ${s.asprakName || 'belum tersedia'}`} onPress={() => dayLink(s.date)} />)}
    {date && daySessions.map(s => {
      const st = standing.standingBySession.get(s.id), lab = s.labId ? standing.labsById.get(s.labId) : null;
      return <View key={s.id} style={{gap:10}}>
        <SurfaceCard icon="calendar" title={s.title} subtitle={`${range(s)} · ${s.classId} · Asprak: ${s.asprakName || 'belum tersedia'}`} pillLabel={status[s.status]} pillTone={s.status === 'dibuka' ? 'success' : 'neutral'} />
        <SurfaceCard icon="pin" title={labelLab(s) || 'Laboratorium belum ditautkan'} subtitle={lab ? [lab.radiusMeters != null && `Radius validasi ${lab.radiusMeters} m`, lab.gracePeriodMinutes != null && `Toleransi ${lab.gracePeriodMinutes} menit`, !lab.active && 'Nonaktif'].filter(Boolean).join(' · ') : undefined}
          onPress={s.labId ? () => go({pathname:'/maps',params:{labId:s.labId}}) : undefined} />
        <Action title="Presensi GPS" onPress={() => route('/presensi-lokasi',s.id)} />
        <Action secondary title={st?.permissionStatus ? 'Status izin' : 'Ajukan izin'} onPress={() => route('/izin',s.id)} />
        {st && <SurfaceCard icon="check" title={st.presentation.praktikanLabel} subtitle={[st.attendedAt && clock(st.attendedAt),st.verificationMethod === 'geolocation' && 'Verifikasi GPS',typeof st.distanceMeters === 'number' && formatDistanceMeters(st.distanceMeters),st.permissionStatus && `Izin ${st.permissionStatus}`,st.permissionReason].filter(Boolean).join(' · ')} />}
        {st?.fine && <SurfaceCard icon="wallet" title={formatRupiah(st.fine.amount)} subtitle={formatFineStatusLabel(st.fine.status)} onPress={() => go('/tagihan')} />}
      </View>;
    })}
    {tab === 'jadwal' && selectedDay && !loading && !error && !daySessions.length && <Text style={sheet.note}>Tidak ada jadwal praktikum pada tanggal ini.</Text>}
    {tab === 'jadwal' && weekly.length > 0 && <><Text style={sheet.heading}>Jadwal mingguan kelas</Text>{weekly.map(s => <SurfaceCard key={s.id} icon="calendar" title={s.course} subtitle={[days[s.dayOfWeek-1],range(s),s.room,s.labId && standing.labsById.get(s.labId)?.name].filter(Boolean).join(' · ')} />)}</>}
    {tab === 'rekap' && <>
      <View style={{flexDirection:'row',flexWrap:'wrap',gap:7}}><StatusPill label="Hadir" tone="success" /><StatusPill label="Terlambat" tone="warning" /><StatusPill label="Izin" tone="info" /></View>
      {showRecap.map(s => { const st = standing.standingBySession.get(s.id);
        return <SurfaceCard key={s.id} icon={st?.status === 'izin' ? 'doc' : 'check'} title={`${longDate(s.date)} · ${s.title}`}
          subtitle={[st?.presentation.praktikanLabel,st?.attendedAt && clock(st.attendedAt),st?.permissionStatus && `Izin ${st.permissionStatus}`,st?.fine && `${formatRupiah(st.fine.amount)} · ${formatFineStatusLabel(st.fine.status)}`].filter(Boolean).join(' · ') || status[s.status]}
          onPress={() => dayLink(s.date)} />; })}
      {selectedRecords.map(({record:r,date:d},i) => <SurfaceCard key={r.sessionId || `${r.uid}-${i}`} icon="check" title={r.sessionId || 'Presensi'}
        subtitle={[d && longDate(d),r.presentation.praktikanLabel,r.attendedAt && clock(r.attendedAt),r.verificationMethod === 'geolocation' && 'Verifikasi GPS',typeof r.distanceMeters === 'number' && formatDistanceMeters(r.distanceMeters),r.fine && `${formatRupiah(r.fine.amount)} · ${formatFineStatusLabel(r.fine.status)}`].filter(Boolean).join(' · ')} onPress={r.fine ? () => go('/tagihan') : undefined} />)}
      {!loading && !error && !showRecap.length && !selectedRecords.length && <Text style={sheet.note}>Belum ada catatan pada periode ini.</Text>}
    </>}
  </RoleScreen>;
}
