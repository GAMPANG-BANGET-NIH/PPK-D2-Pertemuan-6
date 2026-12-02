
import { type Href, useRouter } from 'expo-router';

import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';

import { UserHeader } from '../components/user-header';
import { useAuth } from '../context/auth-context';
import { useNetwork } from '../hooks/use-network';

const MENU_ITEMS = [
  {
    number: '01',
    title: 'Kelola Laboratorium',
    description:
      'Kelola data laboratorium, anggota, dan konfigurasi presensi.',
    color: '#1D2A6F',
    route: '/aslab-lab' as Href,
  },
  {
    number: '02',
    title: 'Bulk Insert',
    description:
      'Impor, validasi, dan distribusi data laboratorium serta anggota.',
    color: '#FF6F20',
    route: '/aslab-bulk' as Href,
  },
  {
    number: '03',
    title: 'Dashboard Monitoring',
    description:
      'Pantau aktivitas laboratorium, statistik, dan agregat denda.',
    color: '#34B7F1',
    route: '/aslab-dashboard' as Href,
  },
];

export default function AslabScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { isOnline } = useNetwork();

  if (!user) {
    return (
      <SafeAreaView style={styles.screen} edges={['bottom']}>
        <View style={styles.guardBox}>
          <Text style={styles.cardTitle}>Belum login</Text>
          <Text style={styles.description}>
            Silakan login menggunakan akun Aslab.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (String(user.role) !== 'aslab') {
    return (
      <SafeAreaView style={styles.screen} edges={['bottom']}>
        <UserHeader />

        <View style={styles.guardBox}>
          <Text style={styles.cardTitle}>
            Halaman khusus Aslab
          </Text>

          <Text style={styles.description}>
            Pengelolaan laboratorium hanya tersedia
            bagi pengguna dengan peran Aslab.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['bottom']}>
      <UserHeader />

      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header halaman */}
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>
            RUANG KERJA ASLAB
          </Text>

          <Text style={styles.heroTitle}>
            Pengelolaan Laboratorium
          </Text>

          <Text style={styles.heroDescription}>
            Kelola laboratorium, distribusi anggota,
            dan konfigurasi presensi praktikum.
          </Text>
        </View>

        {/* Informasi koneksi */}
        {!isOnline && (
          <View
            style={styles.offlineCard}
            accessibilityRole="alert"
          >
            <Text style={styles.offlineTitle}>
              Perangkat sedang offline
            </Text>

            <Text style={styles.offlineBody}>
              Operasi penyimpanan tidak dapat dilakukan
              hingga koneksi internet pulih.
            </Text>
          </View>
        )}

        {/* Ringkasan laboratorium */}
        <Text style={styles.sectionTitle}>
          Ringkasan Laboratorium
        </Text>

        <View style={styles.summaryRow}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>
              Total laboratorium
            </Text>

            <Text style={styles.summaryValue}>—</Text>
          </View>

          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>
              Laboratorium aktif
            </Text>

            <Text
              style={[
                styles.summaryValue,
                styles.activeValue,
              ]}
            >
              —
            </Text>
          </View>
        </View>

        {/* Menu utama */}
        <Text style={styles.sectionTitle}>
          Menu Pengelolaan
        </Text>


        {MENU_ITEMS.map((item) => (
          <Pressable
            key={item.number}
            accessibilityRole="button"
            accessibilityLabel={item.title}
            accessibilityHint={item.description}
            onPress={() => router.push(item.route)}
            style={styles.menuCard}
          >
            <View
              style={[
                styles.menuNumber,
                { backgroundColor: item.color },
              ]}
            >
              <Text style={styles.menuNumberText}>
                {item.number}
              </Text>
            </View>

            <View style={styles.menuContent}>
              <Text style={styles.cardTitle}>
                {item.title}
              </Text>

              <Text style={styles.description}>
                {item.description}
              </Text>
            </View>

            <Text style={styles.cardTitle}>›</Text>
          </Pressable>
        ))}


        {/* Daftar laboratorium */}
        <Text style={styles.sectionTitle}>
          Laboratorium Tanggung Jawab Anda
        </Text>

        <View style={styles.emptyCard}>
          <Text style={styles.cardTitle}>
            Data belum tersedia
          </Text>

          <Text style={styles.description}>
            Daftar laboratorium akan ditampilkan
            setelah cakupan tanggung jawab Aslab
            terintegrasi.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F6F8FB',
  },

  container: {
    padding: 16,
    paddingBottom: 44,
    gap: 12,
  },

  guardBox: {
    padding: 20,
    gap: 8,
  },

  hero: {
    backgroundColor: '#1D2A6F',
    borderRadius: 4,
    padding: 18,
    gap: 8,
  },

  eyebrow: {
    color: '#F7E1A0',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },

  heroTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
  },

  heroDescription: {
    color: '#E2E8F0',
    fontSize: 13,
    lineHeight: 20,
  },

  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 4,
  },

  summaryRow: {
    flexDirection: 'row',
    gap: 10,
  },

  summaryCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE3EC',
    borderRadius: 4,
    padding: 14,
    gap: 8,
  },

  summaryLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },

  summaryValue: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1D2A6F',
  },

  activeValue: {
    color: '#0F766E',
  },

  menuCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE3EC',
    borderRadius: 4,
    padding: 14,
    gap: 12,
  },

  menuNumber: {
    width: 42,
    height: 42,
    flexShrink: 0,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },

  menuNumberText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 4,
  },

  menuContent: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },

  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },

  description: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 19,
  },

  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE3EC',
    borderRadius: 4,
    padding: 16,
    gap: 6,
  },

  offlineCard: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 4,
    padding: 12,
    gap: 4,
  },

  offlineTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#B91C1C',
  },

  offlineBody: {
    fontSize: 12,
    color: '#991B1B',
    lineHeight: 18,
  },
});
