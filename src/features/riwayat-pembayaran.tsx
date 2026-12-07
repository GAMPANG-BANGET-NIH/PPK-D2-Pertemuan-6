import { useMemo } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { Action, sheet, StatusPill, UI } from '../components/presensi-ui';
import { RoleScreen } from '../components/role-screen';
import { usePembayaran } from '../hooks/use-pembayaran';
import type { AppUser } from '../types';

const labels = { pending: 'Menunggu verifikasi', success: 'Berhasil', failed: 'Gagal' };
const tones = { pending: 'warning', success: 'success', failed: 'danger' } as const;
const methods: Record<string, string> = { qris: 'QRIS', bank_transfer: 'Transfer bank', credit_card: 'Kartu kredit',
  gopay: 'GoPay', shopeepay: 'ShopeePay', virtual_account: 'Virtual account', ewallet: 'Dompet digital' };
const wib = { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric' } as const;
const dateFormat = new Intl.DateTimeFormat('id-ID', wib);
const timeFormat = new Intl.DateTimeFormat('id-ID', { ...wib, hour: '2-digit', minute: '2-digit', hour12: false });
const formatTime = (date: Date | null) => date ? `${timeFormat.format(date)} WIB` : '—';

export default function RiwayatPembayaranScreen({ user }: { user: AppUser | null }) {
  const { fines, payments, loadingFines, loadingPayments, paymentsError, finesError, retry, isOnline } = usePembayaran(user?.uid ?? null, true);
  const loading = loadingPayments || (loadingFines && payments.length > 0);
  const byId = useMemo(() => new Map(fines.map(fine => [fine.id, fine])), [fines]);
  return <RoleScreen role="praktikan" title="Riwayat Pembayaran" back>
    <Text style={sheet.note}>Status pembayaran diperbarui setelah verifikasi oleh server.</Text>
    {!isOnline && <Text style={sheet.note}>Perangkat offline. Status mungkin belum terbaru.</Text>}
    {(paymentsError || finesError) && <View style={sheet.panel}>
      <Text accessibilityRole="alert" style={sheet.alert}>{paymentsError ? `Riwayat tidak dapat dimuat. ${paymentsError}` : `Rincian tagihan tidak dapat dimuat. ${finesError}`}</Text>
      <Action title="Coba lagi" secondary onPress={retry} />
    </View>}
    {loading ? <ActivityIndicator accessibilityLabel="Memuat riwayat pembayaran" color={UI.primary} /> :
      paymentsError ? null : payments.length === 0 ? <Text style={sheet.note}>{!finesError && isOnline ? 'Belum ada riwayat pembayaran.' : null}</Text> :
      payments.map(payment => {
        const fine = byId.get(payment.fineId);
        return <View style={sheet.panel} key={payment.id}>
          <View style={{ alignSelf: 'flex-start' }}><StatusPill label={labels[payment.status]} tone={tones[payment.status]} /></View>
          <Text style={sheet.heading}>Sesi: {fine?.sessionTitle || 'Tidak tersedia'}</Text>
          <Text style={sheet.note}>Lab: {fine?.labName ?? (fine?.labId ? `ID ${fine.labId}` : 'Tidak tersedia')}</Text>
          <Text style={sheet.count}>Nominal: Rp{payment.amount.toLocaleString('id-ID')}</Text>
          <Text style={sheet.note}>Tanggal bayar: {payment.status === 'success'
            ? (payment.paidAt ? formatTime(payment.paidAt) : 'Tidak tersedia') : '—'}</Text>
          <Text selectable style={sheet.note}>ID pesanan: {payment.orderId}</Text>
          <Text style={sheet.note}>Tanggal tagihan: {fine?.createdAt ? dateFormat.format(fine.createdAt) : '—'}</Text>
          <Text style={sheet.note}>Pesanan dibuat: {formatTime(payment.createdAt)}</Text>
          <Text style={sheet.note}>Waktu transaksi: {formatTime(payment.transactionTime)}</Text>
          {!!payment.paymentType && <Text style={sheet.note}>Metode: {methods[payment.paymentType] ?? payment.paymentType}</Text>}
        </View>;
      })}
  </RoleScreen>;
}
