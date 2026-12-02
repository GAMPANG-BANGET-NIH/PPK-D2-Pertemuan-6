import { router, type Href } from 'expo-router';
import { useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { UserHeader } from '../components/user-header';
import { usePembayaran } from '../hooks/use-pembayaran';
import type { AppUser, PaymentStatus } from '../types';

function formatRupiah(amount: number): string {
  return `Rp${amount.toLocaleString('id-ID')}`;
}

function formatDateTime(date: Date | null | undefined): string {
  if (!date) return '-';
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function paymentStatusLabel(status: PaymentStatus): string {
  switch (status) {
    case 'success':
      return 'Berhasil (success)';
    case 'failed':
      return 'Gagal (failed)';
    case 'pending':
    default:
      return 'Menunggu (pending)';
  }
}

function formatPaymentMethod(paymentType: string | null): string {
  switch (paymentType) {
    case 'qris':
      return 'QRIS (Simulasi)';
    case 'virtual_account':
      return 'Virtual Account (Simulasi)';
    case 'ewallet':
      return 'E-Wallet (Simulasi)';
    default:
      return paymentType ?? '-';
  }
}

export default function RiwayatPembayaranScreen({ user }: { user: AppUser | null }) {
  const { fines, payments, loading, error } = usePembayaran(user?.uid ?? null);

  const fineById = useMemo(() => {
    const map = new Map<string, { sessionTitle: string; createdAt: Date | null }>();
    for (const fine of fines) {
      map.set(fine.id, { sessionTitle: fine.sessionTitle, createdAt: fine.createdAt });
    }
    return map;
  }, [fines]);

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.container}>
        <UserHeader />

        <View style={styles.headerCard}>
          <Text style={styles.title}>Riwayat Pembayaran Denda</Text>
          <Text style={styles.subtitle}>
            Data tersimpan permanen di Firestore dan diperbarui realtime dari webhook Mock Payment Gateway.
          </Text>
          <Pressable
            style={styles.secondaryBtn}
            onPress={() => router.push('/tagihan' as Href)}
            accessibilityRole="button"
          >
            <Text style={styles.secondaryBtnText}>Kembali ke Daftar Tagihan</Text>
          </Pressable>
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText} accessibilityRole="alert">
              {error}
            </Text>
          </View>
        ) : null}

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="small" color="#FF4F20" />
            <Text style={styles.mutedText}>Memuat riwayat pembayaran...</Text>
          </View>
        ) : payments.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>Belum ada riwayat pembayaran</Text>
            <Text style={styles.mutedText}>
              Transaksi pembayaran denda Anda akan muncul di halaman ini.
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {payments.map((payment) => {
              const fineInfo = fineById.get(payment.fineId);
              return (
                <View key={payment.id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>
                      {fineInfo?.sessionTitle ?? `Tagihan ${payment.fineId}`}
                    </Text>
                    <Text style={styles.amount}>{formatRupiah(payment.amount)}</Text>
                  </View>
                  <Text style={styles.meta}>Status: {paymentStatusLabel(payment.status)}</Text>
                  <Text style={styles.meta}>Order ID: {payment.orderId}</Text>
                  <Text style={styles.meta}>
                    Tanggal tagihan: {formatDateTime(fineInfo?.createdAt ?? null)}
                  </Text>
                  <Text style={styles.meta}>
                    Waktu transaksi:{' '}
                    {formatDateTime(payment.transactionTime ?? payment.createdAt)}
                  </Text>
                  {payment.paymentType ? (
                    <Text style={styles.meta}>Metode: {formatPaymentMethod(payment.paymentType)}</Text>
                  ) : null}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F6F7FB' },
  container: { padding: 16, gap: 12 },
  headerCard: {
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#EDEEF3',
    gap: 8,
  },
  title: { fontSize: 18, fontWeight: '700', color: '#1D2A6F' },
  subtitle: { fontSize: 13, color: '#6A72A0', lineHeight: 18 },
  list: { gap: 12 },
  card: {
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#EDEEF3',
    gap: 6,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  cardTitle: { flex: 1, fontSize: 15, fontWeight: '600', color: '#1D2A6F' },
  amount: { fontSize: 15, fontWeight: '700', color: '#1D2A6F' },
  meta: { fontSize: 13, color: '#6A72A0' },
  secondaryBtn: {
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#FF4F20',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  secondaryBtnText: { color: '#1D2A6F', fontWeight: '600', fontSize: 13 },
  centerBox: { padding: 24, alignItems: 'center', gap: 8 },
  emptyBox: {
    backgroundColor: '#ffffff',
    padding: 20,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#EDEEF3',
    gap: 4,
  },
  emptyTitle: { fontSize: 15, fontWeight: '600', color: '#1D2A6F' },
  mutedText: { fontSize: 13, color: '#6A72A0' },
  errorBox: {
    backgroundColor: '#EDEEF3',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DDE0EE',
  },
  errorText: { color: '#1D2A6F', fontSize: 13 },
});
