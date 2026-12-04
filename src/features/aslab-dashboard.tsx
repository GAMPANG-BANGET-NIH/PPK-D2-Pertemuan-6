import { useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { RoleScreen } from '../components/role-screen';
import { Chips, Metrics, SurfaceCard, UI, sheet } from '../components/presensi-ui';
import { useAuth } from '../context/auth-context';
import { useNetwork } from '../hooks/use-network';
import { useDashboard, type DashboardSubscription } from '../hooks/use-dashboard';

const money = (n:number) => `Rp${n.toLocaleString('id-ID')}`;
export default function AslabDashboardScreen({subscribe=null}: { subscribe?:DashboardSubscription | null }) {
  const {user} = useAuth();
  const {isOnline} = useNetwork();
  const [section,setSection] = useState<'main'|'history'|'fines'|'labs'>('main');
  const allowed = user?.role === 'aslab';
  const {data,available,loading,error,filter,setFilter,dateRange} = useDashboard(subscribe, allowed);
  if (!allowed) return <Text style={sheet.note}>Dashboard hanya tersedia bagi Aslab.</Text>;
  const title = {main:'Dashboard',history:'Riwayat aktivitas',fines:'Agregasi denda',labs:'Monitoring laboratorium'}[section];
  return <RoleScreen role="aslab" active="dashboard" title={title} back={section==='main'?undefined:()=>setSection('main')}>
    <Chips value={filter} onChange={setFilter} items={[{key:'hari',label:'Hari'},{key:'minggu',label:'Minggu'},{key:'bulan',label:'Bulan'}]} />
    {!isOnline && <Text style={sheet.note}>Perangkat offline. Data mungkin belum diperbarui.</Text>}
    {!available ? <Text style={sheet.note}>Sumber data belum terhubung.</Text> : loading ? <ActivityIndicator color={UI.primary} /> : error ? <Text accessibilityRole="alert" style={sheet.alert}>{error}</Text> : data && <>
      {section==='main' && <>
        <Metrics items={[["Laboratorium",data.totalLaboratories],["Praktikan",data.totalPraktikan ?? '—'],["Berlangsung",data.ongoingSessions]]} />
        {data.laboratories.flatMap(item => [...item.berlangsung.map(session=>({label:'Berlangsung',session})),...(item.berikutnya?[{label:'Berikutnya',session:item.berikutnya}]:[])].map(({label,session}) => <SurfaceCard key={`${item.laboratory.id}-${session.id}`} icon="calendar" title={`${label} · ${session.title}`} subtitle={`${item.laboratory.name} · ${session.date} · ${session.startTime}–${session.endTime}`} />))}
        {!data.ongoingSessions && <Text style={sheet.note}>Tidak ada sesi berlangsung.</Text>}
        <SurfaceCard icon="doc" title="Riwayat aktivitas" subtitle={`${data.activityHistory.length} sesi selesai dalam periode ini`} onPress={()=>setSection('history')} />
        <SurfaceCard icon="wallet" title="Agregasi denda" subtitle={data.fines?`${data.fines.totalCount} tagihan · ${money(data.fines.totalAmount)}`:'Data agregat belum tersedia'} onPress={()=>setSection('fines')} />
        <SurfaceCard icon="lab" title="Monitoring laboratorium" subtitle={`${data.activeLaboratories} aktif · ${data.inactiveLaboratories} nonaktif`} onPress={()=>setSection('labs')} />
      </>}
      {section==='history' && (data.activityHistory.length ? data.activityHistory.map(s=><SurfaceCard key={s.id} title={s.title} icon="calendar" subtitle={[data.laboratories.find(l=>l.laboratory.id===s.labId)?.laboratory.name,s.date,`${s.startTime}–${s.endTime}`].filter(Boolean).join(' · ')} pillLabel="Selesai" />) : <Text style={sheet.note}>Tidak ada riwayat pada periode ini.</Text>)}
      {section==='labs' && (data.laboratories.length ? data.laboratories.map(({laboratory:l,status,totalPraktikan})=><SurfaceCard key={l.id} title={l.name} icon="lab" subtitle={`${l.mataKuliah} · ${totalPraktikan ?? '—'} praktikan · ${l.latitude ?? '—'}, ${l.longitude ?? '—'} · Radius ${l.radiusMeters ?? '—'} m`} pillLabel={status} />) : <Text style={sheet.note}>Belum ada laboratorium dalam penugasan.</Text>)}
      {section==='fines' && (data.fines ? <>
        <Metrics items={[["Tagihan",data.fines.totalCount],["Dibayar",money(data.fines.paidAmount)],["Menunggu",money(data.fines.pendingAmount)]]} />
        <SurfaceCard icon="wallet" title={money(data.fines.totalAmount)} subtitle={`Dibayar ${money(data.fines.paidAmount)} · Menunggu ${money(data.fines.pendingAmount)}`} />
        <Text style={sheet.note}>Hanya agregat laboratorium penugasan, tanpa data pembayaran pribadi.</Text>
      </> : <Text style={sheet.note}>Data agregasi denda belum tersedia.</Text>)}
    </>}
    <Text style={sheet.note}>{dateRange.startDate} — {dateRange.endDate}</Text>
  </RoleScreen>;
}
