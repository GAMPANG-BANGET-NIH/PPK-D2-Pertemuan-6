import { router, type Href } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { UserHeader } from '../components/user-header';
import { usePembayaran } from '../hooks/use-pembayaran';
import { checkPaymentStatus, resolveCheckoutUrl } from '../services/pembayaran';
import type { AppUser, FineStatus } from '../types';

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

function fineStatusLabel(status: FineStatus): string {
  switch (status) {
    case 'paid':
      return 'Lunas (Terverifikasi)';
    case 'failed':
      return 'Pembayaran Gagal';
    case 'dibatalkan':
      return 'Dibatalkan (Izin Disetujui)';
    case 'pending':
    default:
      return 'Menunggu Pembayaran';
  }
}

export default function TagihanScreen({ user }: { user: AppUser | null }) {
  const { fines, loadingFines, error, isOnline, submittingFineId, payFine } = usePembayaran(
    user?.uid ?? null,
  );
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [checkingFineId, setCheckingFineId] = useState<string | null>(null);

  const handleCheck = async (fineId: string) => {
    setCheckingFineId(fineId);
    setActionMessage(null);
    setActionError(null);
    try {
      const status = await checkPaymentStatus(fineId);
      setActionMessage(status === 'no-session' ? 'Belum ada sesi pembayaran. Klik Bayar via Xendit dulu.'
        : status === 'pending' ? 'Xendit belum mengonfirmasi pembayaran. Coba cek lagi setelah selesai bayar.'
        : fineStatusLabel(status));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal mengecek status pembayaran.');
    } finally {
      setCheckingFineId(null);
    }
  };

  const handlePay = async (fineId: string) => {
    setActionMessage(null);
    setActionError(null);
    try {
      const result = await payFine(fineId);
      const targetUrl = resolveCheckoutUrl(result.redirectUrl);
      setActionMessage(
        'Setelah simulasi bayar, kembali ke Tagihan dan klik Cek Status Pembayaran.',
      );
      try {
        await WebBrowser.openBrowserAsync(targetUrl);
      } catch {
        await Linking.openURL(targetUrl);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal memulai pembayaran.');
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.container}>
        <UserHeader />

        <View style={styles.simBanner}>
          <Text style={styles.simBannerText}>SIMULASI — Tidak menggunakan uang asli</Text>
        </View>

        <View style={styles.headerCard}>
          <Text style={styles.title}>Tagihan Denda Keterlambatan</Text>
          <Text style={styles.subtitle}>
            Pembayaran melalui Xendit Test Mode. Pembayaran denda tidak mengubah status kehadiran.
          </Text>
          <Pressable
            style={styles.secondaryBtn}
            onPress={() => router.push('/riwayat-pembayaran' as Href)}
            accessibilityRole="button"
          >
            <Text style={styles.secondaryBtnText}>Lihat Riwayat Pembayaran</Text>
          </Pressable>
        </View>

        {!isOnline ? (
          <View style={styles.warningBox}>
            <Text style={styles.warningText}>
              Perangkat offline. Sambungkan internet untuk membuat transaksi pembayaran.
            </Text>
          </View>
        ) : null}

        {actionMessage ? (
          <View style={styles.infoBox}>
            <Text style={styles.infoText}>{actionMessage}</Text>
          </View>
        ) : null}

        {actionError || error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText} accessibilityRole="alert">
              {actionError || error}
            </Text>
          </View>
        ) : null}

        {loadingFines ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="small" color="#1d4ed8" />
            <Text style={styles.mutedText}>Memuat daftar tagihan...</Text>
          </View>
        ) : fines.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>Belum ada tagihan denda</Text>
            <Text style={styles.mutedText}>
              Anda tidak memiliki catatan denda keterlambatan saat ini.
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {fines.map((fine) => {
              const canPay = fine.status === 'pending' || fine.status === 'failed';
              const isSubmitting = submittingFineId === fine.id;
              return (
                <View key={fine.id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{fine.sessionTitle}</Text>
                    <Text style={styles.amount}>{formatRupiah(fine.amount)}</Text>
                  </View>
                  <Text style={styles.meta}>Status: {fineStatusLabel(fine.status)}</Text>
                  <Text style={styles.meta}>Tanggal tagihan: {formatDateTime(fine.createdAt)}</Text>
                  {fine.canceledReason ? (
                    <Text style={styles.meta}>Alasan pembatalan: {fine.canceledReason}</Text>
                  ) : null}
                  {canPay ? (
                    <Pressable
                      style={[
                        styles.primaryBtn,
                        (!isOnline || isSubmitting) && styles.disabledBtn,
                      ]}
                      disabled={!isOnline || isSubmitting}
                      onPress={() => {
                        void handlePay(fine.id);
                      }}
                      accessibilityRole="button"
                    >
                      <Text style={styles.primaryBtnText}>
                        {isSubmitting
                          ? 'Membuat transaksi...'
                          : fine.status === 'failed'
                            ? 'Bayar Ulang via Xendit'
                            : 'Bayar via Xendit'}
                      </Text>
                    </Pressable>
                  ) : null}
                  {canPay ? (
                    <Pressable
                      style={[styles.secondaryBtn, (!isOnline || checkingFineId !== null || submittingFineId !== null) && styles.disabledBtn]}
                      disabled={!isOnline || checkingFineId !== null || submittingFineId !== null}
                      onPress={() => void handleCheck(fine.id)}
                      accessibilityRole="button"
                    >
                      <Text style={styles.secondaryBtnText}>
                        {checkingFineId === fine.id ? 'Mengecek status...' : 'Cek Status Pembayaran'}
                      </Text>
                    </Pressable>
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
  safe: { flex: 1, backgroundColor: '#f8fafc' },
  container: { padding: 16, gap: 12 },
  simBanner: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#f59e0b',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  simBannerText: { color: '#92400e', fontSize: 12, fontWeight: '700' },
  headerCard: {
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  title: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  subtitle: { fontSize: 13, color: '#475569', lineHeight: 18 },
  list: { gap: 12 },
  card: {
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 6,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  cardTitle: { flex: 1, fontSize: 15, fontWeight: '600', color: '#0f172a' },
  amount: { fontSize: 15, fontWeight: '700', color: '#b91c1c' },
  meta: { fontSize: 13, color: '#475569' },
  primaryBtn: {
    marginTop: 8,
    backgroundColor: '#1d4ed8',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#ffffff', fontWeight: '600', fontSize: 14 },
  secondaryBtn: {
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#1d4ed8',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  secondaryBtnText: { color: '#1d4ed8', fontWeight: '600', fontSize: 13 },
  disabledBtn: { opacity: 0.5 },
  centerBox: { padding: 24, alignItems: 'center', gap: 8 },
  emptyBox: {
    backgroundColor: '#ffffff',
    padding: 20,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 4,
  },
  emptyTitle: { fontSize: 15, fontWeight: '600', color: '#0f172a' },
  mutedText: { fontSize: 13, color: '#64748b' },
  warningBox: {
    backgroundColor: '#fef3c7',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#f59e0b',
  },
  warningText: { color: '#92400e', fontSize: 13 },
  infoBox: {
    backgroundColor: '#eff6ff',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#93c5fd',
  },
  infoText: { color: '#1e40af', fontSize: 13 },
  errorBox: {
    backgroundColor: '#fef2f2',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#fca5a5',
  },
  errorText: { color: '#991b1b', fontSize: 13 },
});
