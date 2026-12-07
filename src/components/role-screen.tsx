import { Stack, useFocusEffect, useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { BackHandler, Platform, ScrollView, View } from 'react-native';
import type { Role } from '../types';
import { BottomNavBar, SubpageHeader, sheet, type IconKind } from './presensi-ui';

type Tab = { key: string; label: string; icon: IconKind; href: Href };
const menus: Record<Role, readonly Tab[]> = {
  praktikan: [
    { key: 'home', label: 'Beranda', icon: 'home', href: '/praktikan' },
    { key: 'jadwal', label: 'Jadwal', icon: 'calendar', href: '/praktikan?tab=jadwal' },
    { key: 'presensi', label: 'Presensi', icon: 'check', href: '/presensi-lokasi' },
    { key: 'rekap', label: 'Rekap', icon: 'chart', href: '/praktikan?tab=rekap' },
    { key: 'profil', label: 'Profil', icon: 'user', href: '/praktikan?tab=profil' },
  ],
  asprak: [
    { key: 'home', label: 'Beranda', icon: 'home', href: '/asisten' },
    { key: 'sesi', label: 'Sesi', icon: 'calendar', href: '/asprak-sesi?tab=sesi' },
    { key: 'izin', label: 'Review Izin', icon: 'doc', href: '/asisten-izin' },
    { key: 'profil', label: 'Profil', icon: 'user', href: '/asisten?tab=profil' },
  ],
  aslab: [
    { key: 'home', label: 'Beranda', icon: 'home', href: '/aslab' },
    { key: 'lab', label: 'Laboratorium', icon: 'lab', href: '/aslab-lab' },
    { key: 'dashboard', label: 'Dashboard', icon: 'chart', href: '/aslab-dashboard' },
    { key: 'profil', label: 'Profil', icon: 'user', href: '/aslab?tab=profil' },
  ],
};

export function RoleNav({ role, active, onSelect }: {
  role: Role; active?: string; onSelect?: (key: string, href: Href) => void;
}) {
  const router = useRouter();
  return <BottomNavBar items={menus[role].map(tab => ({ ...tab, active: tab.key === active,
    onPress: () => onSelect ? onSelect(tab.key, tab.href) : router.navigate(tab.href),
  }))} />;
}

/** All destinations use already protected stack entries; no preview or profile route. */
export function RoleScreen({ role, active, title, back, children, scroll = true, onSelect, bare = false }: {
  role: Role; active?: string; title: string; back?: true | (() => void);
  children: ReactNode; scroll?: boolean; onSelect?: (key: string, href: Href) => void;
  /** Tanpa app bar dan tanpa padding konten: dipakai layar beranda ber-hero penuh. */
  bare?: boolean;
}) {
  const router = useRouter();
  const scrollRef = useRef<ScrollView>(null);
  useEffect(() => { scrollRef.current?.scrollTo({ y: 0, animated: false }); }, [title]);
  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'android' || typeof back !== 'function') return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => listener.remove();
  }, [back]));
  const goBack = typeof back === 'function' ? back : back ? () => {
    if (router.canGoBack()) router.back(); else router.replace(menus[role][0].href);
  } : undefined;
  return <View style={sheet.screen}>
    <Stack.Screen options={{ headerShown: false }} />
    <StatusBar style="light" />
    {!bare && <SubpageHeader title={title} onBack={goBack} />}
    {scroll ? <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" contentContainerStyle={bare ? { paddingBottom: 24, flexGrow: 1 } : sheet.content}>{children}</ScrollView> : children}
    <RoleNav role={role} active={active} onSelect={onSelect} />
  </View>;
}
