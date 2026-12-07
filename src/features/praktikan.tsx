import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { MonthCalendar, campusDate, longDate } from '../components/month-calendar';
import {
  AttendanceLegend,
  DonutChart,
  FieldRow,
  HomeHeroHeader,
  QuickActionsRow,
  SectionHeader,
  SessionTimelineCard,
  StatusPill,
  SurfaceCard,
  UI,
  WhiteSheet,
  currentSemester,
  sheet,
  type StatusTone,
} from '../components/presensi-ui';
import { RoleScreen } from '../components/role-screen';
import { UserHeader } from '../components/user-header';
import { usePraktikanAttendanceStanding } from '../hooks/use-keterlambatan';
import { usePresensi } from '../hooks/use-presensi';
import { formatFineStatusLabel, formatRupiah } from '../services/keterlambatan';
import { formatDistanceMeters } from '../services/lokasi';
import type { AppUser, Session } from '../types';

const titles = { home: 'Beranda', jadwal: 'Jadwal', rekap: 'Rekap', profil: 'Profil', lainnya: 'Lainnya', izin: 'Pilih sesi izin' } as const;
const status: Record<string, string> = { dibuka: 'Sesi dibuka', ditutup: 'Sesi ditutup', belum_dibuka: 'Belum dibuka' };
const days = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
const range = (s: { startTime: string; endTime: string }) => `${s.startTime}–${s.endTime}`;
const byTime = (a: Session, b: Session) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime);
const dayOfWeek = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay() || 7;
const clock = (d: Date) => d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });
const monthLabel = (month: string) => new Date(`${month}-01T12:00:00Z`).toLocaleDateString('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const weekday = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('id-ID', { weekday: 'long', timeZone: 'UTC' });

function durationLabel(start: string, end: string): string | undefined {
  const toMinutes = (value: string) => {
    const [hour, minute] = value.split(':').map(Number);
    return hour * 60 + minute;
  };
  const minutes = Math.max(0, toMinutes(end) - toMinutes(start));
  if (!minutes) return undefined;
  const hour = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hour ? `${hour} jam${rest ? ` ${rest} mnt` : ''}` : `${rest} mnt`;
}

function attendanceTone(value: string | undefined): StatusTone {
  if (value === 'hadir') return 'success';
  if (value === 'terlambat') return 'warning';
  if (value === 'izin') return 'info';
  return 'neutral';
}

function CardAction({ label, onPress, secondary = false, disabled = false }: {
  label: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.cardAction,
        secondary && s.cardActionSecondary,
        disabled && s.cardActionDisabled,
        pressed && !disabled && { opacity: 0.85 },
      ]}
    >
      <Text style={[s.cardActionText, secondary && s.cardActionTextSecondary, disabled && s.cardActionTextDisabled]}>
        {label}
      </Text>
    </Pressable>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.infoRow}>
      <Text style={s.infoLabel}>{label}</Text>
      <Text style={s.infoValue} numberOfLines={2}>{value}</Text>
    </View>
  );
}

function RecapCell({ label, value }: { label: string; value: number }) {
  return (
    <View style={s.recapCell}>
      <Text style={s.recapLabel}>{label}</Text>
      <Text style={s.recapValue}>{value}</Text>
    </View>
  );
}

export default function PraktikanScreen({ user }: { user: AppUser | null }) {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string; day?: string }>();
  const tab = Object.hasOwn(titles, params.tab ?? '') ? params.tab as keyof typeof titles : 'home';
  const { sessions, schedules, loading: loadingSessions, error: sessionsError } = usePresensi(user?.role === 'praktikan' ? user : null);
  const standing = usePraktikanAttendanceStanding(user, sessions);
  const [chosenMonth, setMonth] = useState<string | null>(null);
  const [recapDay, setRecapDay] = useState<string>();
  const [scheduleDay, setScheduleDay] = useState<string>();
  const today = campusDate();
  const ordered = [...sessions].sort(byTime);
  const date = tab === 'jadwal' && typeof params.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(params.day)
    && new Date(`${params.day}T12:00:00Z`).toJSON()?.slice(0, 10) === params.day ? params.day : undefined;
  const focus = ordered.find(s => s.date === today && s.status === 'dibuka') ?? ordered.find(s => s.date >= today) ?? ordered.at(-1);
  const month = chosenMonth ?? (date || (tab === 'jadwal' ? scheduleDay : undefined) || focus?.date || today).slice(0, 7);
  const monthly = ordered.filter(s => s.date.startsWith(month));
  const labelLab = (s: Session) => s.labId ? standing.labsById.get(s.labId)?.name ?? s.labId : '';
  const go = (href: Href) => router.push(href);
  const dayLink = (value: string) => go({ pathname: '/praktikan', params: { tab: 'jadwal', day: value } });
  const route = (pathname: '/izin' | '/presensi-lokasi', sessionId?: string) => go(sessionId ? { pathname, params: { sessionId } } : pathname);
  const error = sessionsError || standing.error;
  const loading = loadingSessions || standing.loading;
  const selectedDay = date ?? scheduleDay;
  const daySessions = selectedDay ? ordered.filter(s => s.date === selectedDay) : [];
  const weekly = schedules.filter(s => !selectedDay || s.dayOfWeek === dayOfWeek(selectedDay));
  const marked = new Set(monthly.map(s => s.date));
  const sessionCounts = new Map<string, number>();
  if (tab === 'jadwal') for (const s of monthly) sessionCounts.set(s.date, (sessionCounts.get(s.date) ?? 0) + 1);
  const orphanHistory = standing.attendanceHistory.filter(r => !sessions.some(s => s.id === r.sessionId));
  const datedHistory = orphanHistory.map(r => ({ record: r, date: r.attendedAt ? campusDate(r.attendedAt) : r.sessionDate }));
  if (tab === 'rekap') datedHistory.forEach(row => { if (row.date) marked.add(row.date); });
  const showRecap = monthly.filter(s => !recapDay || s.date === recapDay);
  const selectedRecords = datedHistory.filter(r => !r.date || (r.date.startsWith(month) && (!recapDay || r.date === recapDay)));

  const stats = { hadir: 0, terlambat: 0, izin: 0, alpa: 0, belum: 0 };
  const dotsByDate = new Map<string, string[]>();
  for (const session of monthly) {
    const entry = standing.standingBySession.get(session.id);
    const past = session.date < today || session.status === 'ditutup';
    let color: string = UI.inkSubtle;
    if (entry?.status === 'hadir') { stats.hadir += 1; color = UI.accent; }
    else if (entry?.status === 'terlambat') { stats.terlambat += 1; color = UI.yellow; }
    else if (entry?.status === 'izin') { stats.izin += 1; color = UI.sky; }
    else if (past) { stats.alpa += 1; color = UI.primary; }
    else stats.belum += 1;
    dotsByDate.set(session.date, [...(dotsByDate.get(session.date) ?? []), color]);
  }
  const totalMonth = monthly.length;
  const presentMonth = stats.hadir + stats.terlambat;
  const attendancePercent = totalMonth ? Math.round((presentMonth / totalMonth) * 100) : 0;
  const semester = currentSemester().replace('\n', ' ');
  const dayRecorded = daySessions.filter(session => {
    const entry = standing.standingBySession.get(session.id);
    return Boolean(entry?.attendedAt) || entry?.status === 'izin';
  }).length;
  const dayLabs = [...new Set(daySessions.map(labelLab).filter(Boolean))];
  const dayAspraks = [...new Set(daySessions.map(session => session.asprakName).filter(Boolean))];

  if (!user || user.role !== 'praktikan') return <Text style={sheet.note}>Silakan masuk sebagai praktikan.</Text>;
  const back = date ? () => router.canGoBack() ? router.back() : router.replace('/praktikan?tab=jadwal') : tab === 'lainnya' || tab === 'izin' ? true : undefined;
  const closeDay = typeof back === 'function' ? back : undefined;
  return <RoleScreen role="praktikan" active={tab === 'lainnya' ? 'home' : tab === 'izin' ? 'jadwal' : tab} title={date ? 'Detail hari' : titles[tab]} back={back} bare={tab === 'home'}>
    {tab === 'home' && <>
      <HomeHeroHeader
        userName={user.name}
        identityLine="Praktikan"
        semester={currentSemester()}
        ctaLabel="Presensi GPS"
        onPressCta={() => route('/presensi-lokasi')}
        onPressProfile={() => go('/praktikan?tab=profil')}
        rounded={false}
        quickActions={<QuickActionsRow tone="hero" items={[
          { key: 'presensi', label: 'Presensi', icon: 'calendar', onPress: () => route('/presensi-lokasi') },
          { key: 'izin', label: 'Izin', icon: 'doc', onPress: () => go('/praktikan?tab=izin') },
          { key: 'tagihan', label: 'Tagihan', icon: 'wallet', badge: standing.unpaidFines.length > 0 ? standing.unpaidFines.length : undefined, onPress: () => go('/tagihan') },
          { key: 'lainnya', label: 'Lainnya', icon: 'dots', onPress: () => go('/praktikan?tab=lainnya') },
        ]} />}
      />
      <WhiteSheet style={{ flexGrow: 1 }}>
        {error ? <Text accessibilityRole="alert" style={sheet.alert}>{error}</Text> : loading ? <ActivityIndicator accessibilityLabel="Memuat data praktikum" color={UI.primary} /> : null}
        {!error && !loading && <>
          <SurfaceCard icon="calendar" title={focus?.date === today ? 'Jadwal presensi hari ini' : focus && focus.date < today ? 'Sesi terakhir' : 'Jadwal presensi berikutnya'}
            subtitle={focus ? `${focus.title} · ${range(focus)}` : 'Belum ada sesi untuk kelas Anda.'} onPress={() => focus ? dayLink(focus.date) : go('/praktikan?tab=jadwal')} />
          <SurfaceCard icon="check" title="Status presensi" subtitle={focus ? `${longDate(focus.date)} · ${standing.standingBySession.get(focus.id)?.presentation.praktikanLabel ?? status[focus.status]}` : 'Belum ada catatan sesi.'} onPress={() => go('/praktikan?tab=rekap')} />
          <SurfaceCard icon="wallet" title="Tagihan denda" subtitle={standing.unpaidFines.length ? `${standing.unpaidFines.length} tagihan menunggu pembayaran · ${formatRupiah(standing.totalUnpaidAmount)}` : 'Tidak ada tagihan tertunggak.'} pillLabel={standing.unpaidFines.length ? `${standing.unpaidFines.length} belum dibayar` : undefined} pillTone={standing.unpaidFines.length ? 'warning' : undefined} onPress={() => go('/tagihan')} />
          <SurfaceCard icon="pin" title="Peta Lab" subtitle="Pantau lokasi, radius presensi, dan aktivitas laboratorium" onPress={() => go('/maps')} />
        </>}
      </WhiteSheet>
    </>}
    {(tab === 'jadwal' || tab === 'rekap') && (error ? <Text accessibilityRole="alert" style={sheet.alert}>{error}</Text> : loading ? <ActivityIndicator accessibilityLabel="Memuat data praktikum" color={UI.primary} /> : null)}
    {tab === 'izin' && (sessionsError ? <Text accessibilityRole="alert" style={sheet.alert}>{sessionsError}</Text> : loadingSessions ?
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
    {!date && tab === 'jadwal' && <MonthCalendar month={month} dates={marked} sessionCounts={sessionCounts} selected={scheduleDay}
      onChangeMonth={m => { setMonth(m); setRecapDay(undefined); }} onDay={d => setScheduleDay(d)} />}
    {tab === 'jadwal' && !selectedDay && monthly.map(s => <SurfaceCard key={s.id} icon="calendar" title={longDate(s.date)}
      subtitle={[s.title, labelLab(s), range(s)].filter(Boolean).join(' · ')} onPress={() => dayLink(s.date)} />)}
    {tab === 'jadwal' && !selectedDay && !loading && !error && !monthly.length && <Text style={sheet.note}>Belum ada sesi bertanggal pada bulan ini.</Text>}
    {tab === 'jadwal' && selectedDay && <FieldRow label="Tanggal" value={longDate(selectedDay, true)} />}
    {tab === 'jadwal' && !date && daySessions.map(s => <SurfaceCard key={s.id} icon="calendar" title={s.title}
      subtitle={`${range(s)} · ${labelLab(s) || 'Laboratorium belum ditautkan'} · Asprak: ${s.asprakName || 'belum tersedia'}`} onPress={() => dayLink(s.date)} />)}
    {tab === 'jadwal' && selectedDay && !date && !loading && !error && !daySessions.length && <Text style={sheet.note}>Tidak ada jadwal praktikum pada tanggal ini.</Text>}
    {date && <>
      <View style={s.dayHeader}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.dayKicker}>{weekday(date)}</Text>
          <Text style={s.dayTitle} numberOfLines={1}>{longDate(date, true)}</Text>
        </View>
        <StatusPill label={`${daySessions.length} sesi`} tone="info" />
        {closeDay ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Tutup detail hari" onPress={closeDay} style={s.closeBtn}>
            <Text style={s.closeText}>✕</Text>
          </Pressable>
        ) : null}
      </View>
      <View style={s.summaryCard}>
        <View style={s.summaryIcon}><Text style={s.summaryIconText}>✓</Text></View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.summaryTitle}>{daySessions.length ? `${dayRecorded} dari ${daySessions.length} sesi tercatat` : 'Tidak ada sesi'}</Text>
          <Text style={s.summarySub}>Presensi diverifikasi sesuai lokasi dan jadwal sesi.</Text>
        </View>
      </View>
      <SectionHeader title="Akademik" />
      <View style={s.academicCard}>
        <InfoRow label="Kelas" value={user.classId ?? '-'} />
        <InfoRow label="Tanggal" value={longDate(date, true)} />
        {dayLabs.length ? <InfoRow label="Laboratorium" value={dayLabs.join(', ')} /> : null}
        {dayAspraks.length ? <InfoRow label="Asprak" value={dayAspraks.join(', ')} /> : null}
      </View>
      <SectionHeader title="Kelas" />
      {daySessions.map(session => {
        const entry = standing.standingBySession.get(session.id);
        const lab = session.labId ? standing.labsById.get(session.labId) : null;
        const attended = Boolean(entry?.attendedAt) || entry?.status === 'izin';
        const canAttend = session.status === 'dibuka' && !attended;
        const subtitle = [range(session), session.classId, labelLab(session) || 'Laboratorium belum ditautkan', `Asprak: ${session.asprakName || 'belum tersedia'}`].join(' · ');
        return <SessionTimelineCard
          key={session.id}
          startTime={session.startTime}
          endTime={session.endTime}
          duration={durationLabel(session.startTime, session.endTime)}
          title={session.title}
          subtitle={subtitle}
          statusLabel={entry?.presentation.praktikanLabel ?? status[session.status]}
          statusTone={entry ? attendanceTone(entry.status) : session.status === 'dibuka' ? 'info' : 'neutral'}
        >
          {lab ? <Text style={s.sessionMeta}>{[lab.radiusMeters != null && `Radius validasi ${lab.radiusMeters} m`, lab.gracePeriodMinutes != null && `Toleransi ${lab.gracePeriodMinutes} menit`, !lab.active && 'Laboratorium nonaktif'].filter(Boolean).join(' · ')}</Text> : null}
          {entry ? <Text style={s.sessionMeta}>{[entry.attendedAt && clock(entry.attendedAt), entry.verificationMethod === 'geolocation' && 'Verifikasi GPS', typeof entry.distanceMeters === 'number' && formatDistanceMeters(entry.distanceMeters), entry.permissionStatus && `Izin ${entry.permissionStatus}`, entry.permissionReason].filter(Boolean).join(' · ')}</Text> : null}
          {entry?.fine ? <Text style={s.sessionFine}>{formatRupiah(entry.fine.amount)} · {formatFineStatusLabel(entry.fine.status)}</Text> : null}
          <View style={s.sessionActions}>
            <CardAction
              label={attended ? 'Sudah presensi' : 'Presensi GPS'}
              disabled={!canAttend}
              onPress={() => route('/presensi-lokasi', session.id)}
            />
            <CardAction label="Ajukan izin" secondary onPress={() => route('/izin', session.id)} />
          </View>
        </SessionTimelineCard>;
      })}
      {!daySessions.length && <Text style={sheet.note}>Tidak ada jadwal praktikum pada tanggal ini.</Text>}
    </>}
    {tab === 'jadwal' && !date && weekly.length > 0 && <><Text style={sheet.heading}>Jadwal mingguan kelas</Text>{weekly.map(s => <SurfaceCard key={s.id} icon="calendar" title={s.course} subtitle={[days[s.dayOfWeek - 1], range(s), s.room, s.labId && standing.labsById.get(s.labId)?.name].filter(Boolean).join(' · ')} />)}</>}
    {tab === 'rekap' && !date && <>
      <View style={s.periodCard}>
        <View pointerEvents="none" style={s.periodDecor} />
        <Text style={s.periodKicker}>Periode presensi</Text>
        <Text style={s.periodTitle}>{monthLabel(month)}</Text>
        <Text style={s.periodSub}>{semester}</Text>
        <View style={s.periodFooter}>
          <Text style={s.periodCount}>{totalMonth} sesi praktikum</Text>
          {recapDay ? <Pressable accessibilityRole="button" accessibilityLabel="Hapus pilihan tanggal" onPress={() => setRecapDay(undefined)}>
            <Text style={s.periodSelected}>{longDate(recapDay)} ✕</Text>
          </Pressable> : null}
        </View>
      </View>
      <MonthCalendar month={month} dates={marked} dots={dotsByDate} selected={recapDay}
        onChangeMonth={m => { setMonth(m); setRecapDay(undefined); }} onDay={d => setRecapDay(d === recapDay ? undefined : d)} />
      <AttendanceLegend items={[
        { label: 'Hadir', color: UI.accent },
        { label: 'Terlambat', color: UI.yellow },
        { label: 'Izin', color: UI.sky },
        { label: 'Alpa', color: UI.primary },
        { label: 'Belum', color: UI.inkSubtle },
      ]} />
      <SectionHeader title="Riwayat kehadiran" />
      <View style={s.recapGrid}>
        <RecapCell label="Total sesi" value={totalMonth} />
        <RecapCell label="Hadir" value={stats.hadir} />
        <RecapCell label="Terlambat" value={stats.terlambat} />
        <RecapCell label="Izin" value={stats.izin} />
        <RecapCell label="Alpa" value={stats.alpa} />
        <RecapCell label="Belum presensi" value={stats.belum} />
      </View>
      <View style={s.chartCard}>
        <SectionHeader title="Statistik kehadiran" />
        <View style={s.chartRow}>
          <DonutChart
            size={116}
            thickness={15}
            centerLabel={`${attendancePercent}%`}
            centerCaption="kehadiran"
            segments={[
              { value: stats.hadir, color: UI.accent },
              { value: stats.terlambat, color: UI.yellow },
              { value: stats.izin, color: UI.sky },
              { value: stats.alpa, color: UI.primary },
              { value: stats.belum, color: UI.inkSubtle },
            ]}
          />
          <View style={{ flex: 1, gap: 8 }}>
            <AttendanceLegend items={[
              { label: `Hadir · ${stats.hadir}`, color: UI.accent },
              { label: `Terlambat · ${stats.terlambat}`, color: UI.yellow },
              { label: `Izin · ${stats.izin}`, color: UI.sky },
              { label: `Alpa · ${stats.alpa}`, color: UI.primary },
              { label: `Belum · ${stats.belum}`, color: UI.inkSubtle },
            ]} />
          </View>
        </View>
        <Text style={s.chartNote}>Persentase dihitung dari {totalMonth} sesi pada periode ini.</Text>
      </View>
      <SectionHeader title="Detail sesi" />
      {showRecap.map(session => {
        const entry = standing.standingBySession.get(session.id);
        return <SurfaceCard key={session.id} icon={entry?.status === 'izin' ? 'doc' : 'check'} title={`${longDate(session.date)} · ${session.title}`}
          subtitle={[entry?.presentation.praktikanLabel, entry?.attendedAt && clock(entry.attendedAt), entry?.permissionStatus && `Izin ${entry.permissionStatus}`, entry?.fine && `${formatRupiah(entry.fine.amount)} · ${formatFineStatusLabel(entry.fine.status)}`].filter(Boolean).join(' · ') || status[session.status]}
          pillLabel={entry?.status ? entry.presentation.praktikanLabel : undefined} pillTone={attendanceTone(entry?.status)} onPress={() => dayLink(session.date)} />;
      })}
      {selectedRecords.map(({ record: r, date: d }, i) => <SurfaceCard key={r.sessionId || `${r.uid}-${i}`} icon="check" title={r.sessionId || 'Presensi'}
        subtitle={[d && longDate(d), r.presentation.praktikanLabel, r.attendedAt && clock(r.attendedAt), r.verificationMethod === 'geolocation' && 'Verifikasi GPS', typeof r.distanceMeters === 'number' && formatDistanceMeters(r.distanceMeters), r.fine && `${formatRupiah(r.fine.amount)} · ${formatFineStatusLabel(r.fine.status)}`].filter(Boolean).join(' · ')} onPress={r.fine ? () => go('/tagihan') : undefined} />)}
      {!loading && !error && !showRecap.length && !selectedRecords.length && <Text style={sheet.note}>Belum ada catatan pada periode ini.</Text>}
    </>}
  </RoleScreen>;
}

const s = StyleSheet.create({
  dayHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dayKicker: { color: UI.inkMuted, fontSize: 12, fontWeight: '600' },
  dayTitle: { color: UI.ink, fontSize: 18, fontWeight: '700' },
  closeBtn: { width: 36, height: 36, borderRadius: 999, backgroundColor: UI.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  closeText: { color: UI.ink, fontSize: 14, fontWeight: '700' },
  summaryCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border, borderRadius: 16, padding: 12 },
  summaryIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: UI.accentTint, alignItems: 'center', justifyContent: 'center' },
  summaryIconText: { color: UI.accent, fontSize: 16, fontWeight: '700' },
  summaryTitle: { color: UI.ink, fontSize: 14, fontWeight: '700' },
  summarySub: { color: UI.inkMuted, fontSize: 12, lineHeight: 17 },
  academicCard: { backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border, borderRadius: 16, paddingHorizontal: 12 },
  infoRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: UI.border },
  infoLabel: { color: UI.inkMuted, fontSize: 12 },
  infoValue: { flexShrink: 1, color: UI.ink, fontSize: 13, fontWeight: '700', textAlign: 'right' },
  sessionMeta: { color: UI.inkMuted, fontSize: 12, lineHeight: 17 },
  sessionFine: { color: UI.accentDark, fontSize: 12, fontWeight: '700' },
  sessionActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  cardAction: { minHeight: 40, paddingHorizontal: 14, borderRadius: 999, backgroundColor: UI.accent, alignItems: 'center', justifyContent: 'center' },
  cardActionSecondary: { backgroundColor: UI.surfaceMuted },
  cardActionDisabled: { backgroundColor: UI.surfaceMuted },
  cardActionText: { color: UI.surface, fontSize: 12, fontWeight: '700' },
  cardActionTextSecondary: { color: UI.primary },
  cardActionTextDisabled: { color: UI.inkSubtle },
  periodCard: { backgroundColor: UI.primary, borderRadius: 16, padding: 16, gap: 3, overflow: 'hidden' },
  periodDecor: { position: 'absolute', right: -34, top: -46, width: 150, height: 150, borderRadius: 75, backgroundColor: 'rgba(255,255,255,0.08)' },
  periodKicker: { color: 'rgba(255,255,255,0.7)', fontSize: 11, fontWeight: '600' },
  periodTitle: { color: UI.surface, fontSize: 20, fontWeight: '700' },
  periodSub: { color: 'rgba(255,255,255,0.75)', fontSize: 12 },
  periodFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 8 },
  periodCount: { color: UI.surface, fontSize: 12, fontWeight: '600' },
  periodSelected: { color: UI.yellow, fontSize: 12, fontWeight: '700' },
  recapGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  recapCell: { flexBasis: '47%', flexGrow: 1, backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border, borderRadius: 12, padding: 12, gap: 2 },
  recapLabel: { color: UI.inkMuted, fontSize: 11 },
  recapValue: { color: UI.ink, fontSize: 22, fontWeight: '700' },
  chartCard: { backgroundColor: UI.surface, borderWidth: 1, borderColor: UI.border, borderRadius: 16, padding: 14, gap: 12 },
  chartRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  chartNote: { color: UI.inkMuted, fontSize: 11, lineHeight: 16 },
});
