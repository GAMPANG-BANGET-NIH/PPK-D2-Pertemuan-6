import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Text, View } from 'react-native';

import { Action, sheet, StatusPill, UI } from '../components/presensi-ui';
import { RoleScreen } from '../components/role-screen';
import { usePembayaran } from '../hooks/use-pembayaran';
import { checkPaymentStatus } from '../services/pembayaran';
import type { AppUser, FineStatus } from '../types';
import { getErrorMessage } from '../utils/errors';

const labels: Record<FineStatus, string> = {
  pending: 'Menunggu pembayaran', paid: 'Lunas (terverifikasi)', failed: 'Pembayaran gagal', dibatalkan: 'Dibatalkan',
};
const tones = { pending: 'warning', paid: 'success', failed: 'danger', dibatalkan: 'neutral' } as const;

export default function TagihanScreen({ user }: { user: AppUser | null }) {
  return <Tagihan key={user?.uid} uid={user?.uid ?? null} />;
}

function Tagihan({ uid }: { uid: string | null }) {
  const { fines, loadingFines, finesError, retry, isOnline, payFine } = usePembayaran(uid);
  const [action, setAction] = useState<{ id: string; kind: 'pay' | 'check' } | null>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const busy = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  async function run(id: string, kind: 'pay' | 'check') {
    if (!uid || busy.current || !isOnline || finesError) return;
    busy.current = true;
    setAction({ id, kind }); setNotice(null);
    try {
      if (kind === 'check') {
        const status = await checkPaymentStatus(id);
        if (mounted.current) setNotice({ text: status === 'no-session' ? 'Belum ada pesanan untuk tagihan ini.' :
          status === 'pending' ? 'Menunggu konfirmasi Midtrans. Periksa lagi setelah selesai membayar.' : labels[status] });
      } else {
        const { redirectUrl } = await payFine(id);
        if (!mounted.current) return;
        setNotice({ text: 'Setelah kembali dari Midtrans, periksa status tagihan. Menutup checkout tidak menandakan lunas.' });
        // Same-tab redirect on web: no popup lost while awaiting the callable.
        if (Platform.OS === 'web') window.location.assign(redirectUrl);
        else await WebBrowser.openBrowserAsync(redirectUrl);
      }
    } catch (err) {
      if (mounted.current) setNotice({ error: true, text: err instanceof Error && !('code' in err) ? err.message : getErrorMessage(err) });
    } finally {
      busy.current = false;
      if (mounted.current) setAction(null);
    }
  }

  return <RoleScreen role="praktikan" title="Tagihan Denda" back>
    <View style={[sheet.panel, { backgroundColor: UI.softBlue }]}>
      <Text style={sheet.heading}>Midtrans Snap Sandbox</Text>
      <Text style={sheet.note}>SIMULASI — Tidak ada uang nyata yang ditarik. Pembayaran tidak mengubah presensi.</Text>
    </View>
    <Action title="Riwayat Pembayaran" secondary onPress={() => router.push('/riwayat-pembayaran')} />
    {!isOnline && <Text style={sheet.note}>Perangkat offline. Sambungkan internet untuk membayar atau memeriksa status.</Text>}
    {notice && <Text accessibilityLiveRegion="polite" accessibilityRole={notice.error ? 'alert' : undefined}
      style={notice.error ? sheet.alert : sheet.note}>{notice.text}</Text>}
    {loadingFines ? <ActivityIndicator accessibilityLabel="Memuat tagihan" color={UI.primary} /> : finesError ?
      <View style={sheet.panel}><Text accessibilityRole="alert" style={sheet.alert}>Tagihan tidak dapat dimuat. {finesError}</Text>
        <Action title="Coba lagi" secondary onPress={retry} /></View> : !fines.length ?
      <Text style={sheet.note}>{isOnline ? 'Belum ada tagihan denda.' : 'Daftar tagihan belum dapat dipastikan saat offline.'}</Text> :
      fines.map(fine => {
        const amount = `Rp${fine.amount.toLocaleString('id-ID')}`;
        const canPay = fine.status === 'pending' || fine.status === 'failed';
        return <View key={fine.id} style={sheet.panel}>
          <View style={{ alignSelf: 'flex-start' }}><StatusPill label={labels[fine.status]} tone={tones[fine.status]} /></View>
          <Text style={sheet.heading}>{fine.sessionTitle}</Text>
          <Text style={sheet.count}>{amount}</Text>
          <Text style={sheet.note}>Tanggal tagihan: {fine.createdAt?.toLocaleDateString('id-ID') ?? '—'}</Text>
          {!!fine.canceledReason && <Text style={sheet.note}>{fine.canceledReason}</Text>}
          {canPay && <>
            <Action title={`Bayar ${amount}`} busy={action?.id === fine.id && action.kind === 'pay'}
              disabled={!isOnline || !!action || !Number.isSafeInteger(fine.amount) || fine.amount <= 0} onPress={() => void run(fine.id, 'pay')} />
            <Action title="Cek Status Pembayaran" secondary busy={action?.id === fine.id && action.kind === 'check'}
              disabled={!isOnline || !!action} onPress={() => void run(fine.id, 'check')} />
          </>}
        </View>;
      })}
  </RoleScreen>;
}
