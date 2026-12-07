import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { longDate } from '../components/month-calendar';
import {
  NavGlyph,
  SectionHeader,
  StatCard,
  SurfaceCard,
  UI,
  WhiteSheet,
  currentSemester,
  sheet,
  type IconKind,
} from '../components/presensi-ui';
import { RoleScreen } from '../components/role-screen';
import { UserHeader } from '../components/user-header';
import { useAuth } from '../context/auth-context';
import { useNetwork } from '../hooks/use-network';
import { useAslabLaboratories, type AslabLaboratoriesSubscription } from '../hooks/use-aslab';
import { useDashboard, type DashboardSubscription } from '../hooks/use-dashboard';
import { subscribeScopedLabSessions, type AslabLaboratorium } from '../services/laboratorium';

type AslabHomeProps = {
  subscribeLaboratories?: AslabLaboratoriesSubscription | null;
  scopeKey?: string | null;
  subscribeDashboard?: DashboardSubscription | null;
};

function initials(name: string | undefined): string {
  return (name ?? '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('') || '?';
}

function FeaturedLab({ lab, onPress }: { lab: { id: string; name: string; active: boolean }; onPress: () => void }) {
  const [activity, setActivity] = useState('Memuat sesi…');
  useEffect(() => {
    let current = true;
    const stop = subscribeScopedLabSessions(lab.id, sessions => {
      if (current) setActivity(`${sessions.filter(s => s.status === 'dibuka').length} sesi berlangsung`);
    }, () => { if (current) setActivity('Aktivitas belum tersedia'); });
    return () => { current = false; stop(); };
  }, [lab.id]);
  return <SurfaceCard icon="lab" title={lab.name} subtitle={`${lab.active ? 'Aktif' : 'Nonaktif'} · ${activity}`} onPress={onPress} />;
}

function LabHeroHeader({
  userName,
  labName,
  sessionCount,
  onPressProfile,
  onNavigate,
}: {
  userName?: string;
  labName: string;
  sessionCount?: number;
  onPressProfile: () => void;
  onNavigate: (href: Href) => void;
}) {
  const insets = useSafeAreaInsets();
  const nav: { key: string; label: string; icon: IconKind; href: Href }[] = [
    { key: 'jadwal', label: 'Jadwal', icon: 'calendar', href: '/aslab-lab' },
    { key: 'praktikum', label: 'Praktikum', icon: 'lab', href: '/aslab-bulk' },
    { key: 'presensi', label: 'Presensi', icon: 'check', href: '/aslab-dashboard' },
    { key: 'menu', label: 'Menu', icon: 'dots', href: '/aslab?tab=profil' },
  ];
  return (
    <View style={[s.hero, { paddingTop: insets.top + 12 }]}>
      <View style={s.heroTopRow}>
        <View style={s.heroLabIcon}><NavGlyph kind="lab" color={UI.primary} size={22} /></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.heroTitle} numberOfLines={1}>{labName}</Text>
          <Text style={s.heroSubtitle}>Universitas Diponegoro</Text>
        </View>
        <View style={s.heroChip}>
          <NavGlyph kind="calendar" color={UI.surface} size={12} />
          <Text style={s.heroChipText}>{typeof sessionCount === 'number' ? `${sessionCount} sesi` : 'Kehadiran'}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Buka profil" onPress={onPressProfile}
          style={({ pressed }) => [s.heroAvatar, pressed && { opacity: 0.8 }]}>
          <Text style={s.heroAvatarText}>{initials(userName)}</Text>
        </Pressable>
      </View>
      <View style={s.heroNav}>
        {nav.map(item => (
          <Pressable key={item.key} accessibilityRole="button" accessibilityLabel={item.label} onPress={() => onNavigate(item.href)}
            style={({ pressed }) => [s.heroNavItem, pressed && { opacity: 0.75 }]}>
            <NavGlyph kind={item.icon} color={UI.surface} size={20} />
            <Text style={s.heroNavLabel}>{item.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function LocationCard({ lab, online, onPress }: { lab?: AslabLaboratorium; online: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Lokasi praktikum" onPress={onPress}
      style={({ pressed }) => [s.locationCard, pressed && { opacity: 0.9 }]}>
      <View style={s.locationIcon}><NavGlyph kind="pin" color={UI.surface} size={22} /></View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={s.locationTitle}>Lokasi Praktikum</Text>
        <Text style={s.locationSubtitle} numberOfLines={2}>
          {lab
            ? `${lab.radiusMeters != null ? `Radius validasi ${lab.radiusMeters} m` : 'Radius belum diatur'}${online ? '' : ' · Perangkat offline'}`
            : 'Belum ada laboratorium dalam penugasan.'}
        </Text>
      </View>
      <View style={s.locationBadge}>
        <Text style={s.locationBadgeText}>{lab?.active ? 'AKTIF' : 'INFO'}</Text>
      </View>
    </Pressable>
  );
}

function QuickTile({ label, icon, accent = false, onPress }: { label: string; icon: IconKind; accent?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [s.quickTile, pressed && { opacity: 0.8 }]}>
      <View style={[s.quickTileIcon, accent && s.quickTileIconAccent]}>
        <NavGlyph kind={icon} color={accent ? UI.accent : UI.primary} size={22} />
      </View>
      <Text style={s.quickTileLabel} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

function AslabHomeContent({ subscribeLaboratories = null, scopeKey = null, subscribeDashboard = null }: AslabHomeProps) {
  const router = useRouter();
  const { user } = useAuth();
  const { isOnline } = useNetwork();
  const authorized = user?.role === 'aslab';
  const labs = useAslabLaboratories(
    authorized ? subscribeLaboratories : null,
    authorized && scopeKey ? JSON.stringify([user.uid, scopeKey]) : null,
  );
  const dashboard = useDashboard(subscribeDashboard, authorized);
  const ready = authorized && labs.available && !labs.loading && !labs.error;
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const profile = tab === 'profil';
  if (!authorized) return <Text style={sheet.note}>Halaman khusus Aslab.</Text>;
  const go = (href: Href) => router.push(href);
  const members = () => go('/aslab-lab?view=members');
  const primaryLab = labs.data[0];
  const stats = dashboard.data;
  const nextSession = stats?.upcomingSessions[0];
  const labNameById = new Map((stats?.laboratories ?? []).map(({ laboratory }) => [laboratory.id, laboratory.name]));
  return <RoleScreen role="aslab" active={profile ? 'profil' : 'home'} title={profile ? 'Profil' : 'Beranda'} bare={!profile}>
    {profile ? <UserHeader profile detail={ready ? [...new Set(labs.data.map(l => l.mataKuliah).filter(Boolean))].join(', ') : undefined} /> : <>
      <LabHeroHeader
        userName={user.name}
        labName={primaryLab?.name ?? 'Lab Informatika'}
        sessionCount={stats?.ongoingSessions}
        onPressProfile={() => go('/aslab?tab=profil')}
        onNavigate={go}
      />
      <WhiteSheet style={{ flexGrow: 1 }}>
        <LocationCard lab={primaryLab} online={isOnline} onPress={() => primaryLab ? go({ pathname: '/maps', params: { labId: primaryLab.id } }) : go('/aslab-lab')} />
        <View style={s.quickGrid}>
          <QuickTile label="Verifikasi" icon="doc" onPress={() => go('/aslab-verifikasi' as Href)} />
          <QuickTile label="Kehadiran" icon="check" accent onPress={() => go('/aslab-dashboard')} />
          <QuickTile label="Anggota" icon="user" onPress={members} />
          <QuickTile label="Peta Lab" icon="pin" onPress={() => go('/maps' as Href)} />
          <QuickTile label="Bulk Insert" icon="doc" onPress={() => go('/aslab-bulk')} />
          <QuickTile label="Detail Lab" icon="lab" onPress={() => go('/aslab-lab')} />
          <QuickTile label="Dashboard" icon="chart" onPress={() => go('/aslab-dashboard')} />
          <QuickTile label="Profil" icon="user" onPress={() => go('/aslab?tab=profil')} />
        </View>
        <SectionHeader title="Ringkasan Kehadiran" />
        <Text style={s.summaryPeriod}>{currentSemester().replace('\n', ' ')}</Text>
        {dashboard.loading ? <ActivityIndicator accessibilityLabel="Memuat ringkasan" color={UI.primary} /> : dashboard.error ? (
          <Text accessibilityRole="alert" style={sheet.alert}>{dashboard.error}</Text>
        ) : (
          <View style={s.statRow}>
            <StatCard tone="orange" icon="check" value={stats?.ongoingSessions ?? 0} label="Sesi dibuka" />
            <StatCard tone="yellow" icon="clock" value={stats?.upcomingSessions.length ?? 0} label="Mendatang" />
            <StatCard tone="navy" icon="user" value={stats?.totalPraktikan ?? 0} label="Praktikan" />
          </View>
        )}
        <SectionHeader title="Praktikum Berikutnya" />
        {nextSession ? (
          <SurfaceCard
            icon="lab"
            title={nextSession.title}
            subtitle={`${nextSession.classId} · ${longDate(nextSession.date)} · ${nextSession.startTime}–${nextSession.endTime}`}
            pillLabel={nextSession.labId ? labNameById.get(nextSession.labId) ?? 'Lab' : undefined}
            pillTone="info"
            onPress={() => go(nextSession.labId ? { pathname: '/aslab-lab', params: { labId: nextSession.labId } } : '/aslab-lab')}
          />
        ) : (
          <SurfaceCard icon="calendar" title="Belum ada praktikum mendatang" subtitle="Jadwal sesi baru akan tampil di sini." onPress={() => go('/aslab-lab')} />
        )}
        {!isOnline && <Text style={sheet.alert}>Perangkat offline. Penyimpanan tidak tersedia.</Text>}
        {labs.loading ? <ActivityIndicator color={UI.primary} /> : labs.error ? <Text accessibilityRole="alert" style={sheet.alert}>{labs.error}</Text> : !labs.available ? <Text style={sheet.note}>Sumber daftar laboratorium belum terhubung.</Text> :
          primaryLab ? <FeaturedLab key={primaryLab.id} lab={primaryLab} onPress={() => go({ pathname: '/aslab-lab', params: { labId: primaryLab.id } })} /> :
            <SurfaceCard icon="lab" title="Laboratorium" subtitle="Belum ada laboratorium dalam penugasan." onPress={() => go('/aslab-lab')} />}
        <SurfaceCard title="Distribusi anggota" icon="user" subtitle="Praktikan dan asprak per laboratorium" onPress={members} />
      </WhiteSheet>
    </>}
  </RoleScreen>;
}

export default function AslabScreen(props: AslabHomeProps) {
  const { user } = useAuth();
  const authorized = user?.role === 'aslab';
  return <AslabHomeContent
    key={JSON.stringify([authorized ? user.uid : null, props.scopeKey ?? null])}
    {...props}
  />;
}

const s = StyleSheet.create({
  hero: {
    backgroundColor: UI.primary,
    paddingHorizontal: 16,
    paddingBottom: 40,
    gap: 14,
    overflow: 'hidden',
  },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heroLabIcon: {
    width: 42, height: 42, borderRadius: 12, backgroundColor: UI.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  heroTitle: { color: UI.surface, fontSize: 17, fontWeight: '700' },
  heroSubtitle: { color: 'rgba(255,255,255,0.72)', fontSize: 11 },
  heroChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)', backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 8, paddingVertical: 4,
  },
  heroChipText: { color: UI.surface, fontSize: 10, fontWeight: '600' },
  heroAvatar: {
    width: 38, height: 38, borderRadius: 999, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.85)',
    backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center',
  },
  heroAvatarText: { color: UI.surface, fontSize: 12, fontWeight: '700' },
  heroNav: { flexDirection: 'row', justifyContent: 'space-between' },
  heroNavItem: { flex: 1, alignItems: 'center', gap: 4, minHeight: 48, justifyContent: 'center' },
  heroNavLabel: { color: 'rgba(255,255,255,0.92)', fontSize: 11, fontWeight: '600' },
  locationCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: UI.heroTop,
    borderRadius: 14, padding: 14,
  },
  locationIcon: {
    width: 44, height: 44, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)', alignItems: 'center', justifyContent: 'center',
  },
  locationTitle: { color: UI.surface, fontSize: 14, fontWeight: '700' },
  locationSubtitle: { color: 'rgba(255,255,255,0.75)', fontSize: 11, lineHeight: 16 },
  locationBadge: {
    borderRadius: 999, backgroundColor: UI.skyTint, paddingHorizontal: 8, paddingVertical: 3,
  },
  locationBadgeText: { color: UI.primary, fontSize: 9, fontWeight: '700' },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quickTile: { flexBasis: '22%', flexGrow: 1, alignItems: 'center', gap: 5, paddingVertical: 2 },
  quickTileIcon: {
    width: 56, height: 56, borderRadius: 14, backgroundColor: UI.surfaceMuted,
    alignItems: 'center', justifyContent: 'center',
  },
  quickTileIconAccent: { backgroundColor: UI.accentTint },
  quickTileLabel: { color: UI.inkMuted, fontSize: 10, fontWeight: '600', textAlign: 'center' },
  summaryPeriod: { color: UI.inkMuted, fontSize: 12, marginTop: -6 },
  statRow: { flexDirection: 'row', gap: 10 },
});
