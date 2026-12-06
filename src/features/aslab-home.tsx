import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { subscribeScopedLabSessions } from '../services/laboratorium';
import { HomeHeroHeader, QuickActionsRow, SurfaceCard, UI, sheet } from '../components/presensi-ui';
import { RoleScreen } from '../components/role-screen';
import { UserHeader } from '../components/user-header';
import { useAuth } from '../context/auth-context';
import { useNetwork } from '../hooks/use-network';
import { useAslabLaboratories, type AslabLaboratoriesSubscription } from '../hooks/use-aslab';

type AslabHomeProps = {
  subscribeLaboratories?: AslabLaboratoriesSubscription | null;
  scopeKey?: string | null;
};

export default function AslabScreen(props: AslabHomeProps) {
  const { user } = useAuth();
  const authorized = user?.role === 'aslab';
  return <AslabHomeContent key={JSON.stringify([authorized ? user.uid : null, props.scopeKey ?? null])} {...props} />;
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

function AslabHomeContent({ subscribeLaboratories = null, scopeKey = null }: AslabHomeProps) {
  const router = useRouter();
  const { user } = useAuth();
  const { isOnline } = useNetwork();
  const authorized = user?.role === 'aslab';
  const labs = useAslabLaboratories(
    authorized ? subscribeLaboratories : null,
    authorized && scopeKey ? JSON.stringify([user.uid, scopeKey]) : null,
  );
  const ready = authorized && labs.available && !labs.loading && !labs.error;
  const {tab} = useLocalSearchParams<{tab?:string}>();
  const profile = tab === 'profil';
  if (!authorized) return <Text style={sheet.note}>Halaman khusus Aslab.</Text>;
  const go = (path: Href) => router.push(path);
  const members = () => go('/aslab-lab?view=members');
  return <RoleScreen role="aslab" active={profile?'profil':'home'} title={profile?'Profil':'Beranda'}>
    {profile ? <UserHeader profile detail={ready ? [...new Set(labs.data.map(l => l.mataKuliah).filter(Boolean))].join(', ') : undefined} /> : <>
      <HomeHeroHeader ctaLabel="Kelola lab" onPressCta={() => go('/aslab-lab')} />
      <QuickActionsRow items={[
        {key:'lab',label:'Laboratorium',icon:'lab',onPress:() => go('/aslab-lab')},
        {key:'anggota',label:'Anggota',icon:'user',onPress:members},
        {key:'bulk',label:'Bulk Insert',icon:'doc',onPress:() => go('/aslab-bulk')},
        {key:'dashboard',label:'Dashboard',icon:'chart',onPress:() => go('/aslab-dashboard')},
      ]} />
      {!isOnline && <Text style={sheet.alert}>Perangkat offline. Penyimpanan tidak tersedia.</Text>}
      {labs.loading ? <ActivityIndicator color={UI.primary} /> : labs.error ? <Text accessibilityRole="alert" style={sheet.alert}>{labs.error}</Text> : !labs.available ? <Text style={sheet.note}>Sumber daftar laboratorium belum terhubung.</Text> :
        labs.data[0] ? <FeaturedLab key={labs.data[0].id} lab={labs.data[0]} onPress={() => go({ pathname: '/aslab-lab', params: { labId: labs.data[0].id } })} /> :
        <SurfaceCard icon="lab" title="Laboratorium" subtitle="Belum ada laboratorium dalam penugasan." onPress={() => go('/aslab-lab')} />}
      <SurfaceCard title="Distribusi anggota" icon="user" subtitle="Praktikan dan asprak per laboratorium" onPress={members} />
      <SurfaceCard title="Peta Lab" icon="pin" subtitle="Pantau posisi marker, radius, dan aktivitas lab" onPress={() => go('/maps' as Href)} />
      <SurfaceCard title="Dashboard keberlangsungan" icon="chart" subtitle="Aktivitas praktikum dan agregasi denda" onPress={() => go('/aslab-dashboard')} />
      <SurfaceCard title="Verifikasi pendaftaran" icon="doc" subtitle="Tinjau permohonan akun praktikum" onPress={() => go('/aslab-verifikasi' as Href)} />
    </>}
  </RoleScreen>;
}
