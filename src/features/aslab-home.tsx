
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
import { Derived, Hero, OnHero, Palette } from '../constants/design';
import { useAuth } from '../context/auth-context';
import { useNetwork } from '../hooks/use-network';

/** Tile nomor menu: latar tint palet + teks navy/orangeDark (Bab 7.6). */
const MENU_ITEMS = [
  {
    number: '01',
    title: 'Kelola Laboratorium',
    description:
      'Kelola data laboratorium, anggota, dan konfigurasi presensi.',
    tileBg: Derived.navyTint,
    tileFg: Palette.navy,
    route: '/aslab-lab' as Href,
  },
  {
    number: '02',
    title: 'Bulk Insert',
    description:
      'Impor, validasi, dan distribusi data laboratorium serta anggota.',
    tileBg: Derived.orangeTint,
    tileFg: Derived.orangeDark,
    route: '/aslab-bulk' as Href,
  },
  {
    number: '03',
    title: 'Dashboard Monitoring',
    description:
      'Pantau aktivitas laboratorium, statistik, dan agregat denda.',
    tileBg: Derived.skyTint,
    tileFg: Palette.navy,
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
        <UserHeader />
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
        style={styles.sheet}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        {/* Hero halaman menumpuk di atas sheet putih */}
        <View style={[styles.hero, Hero.bar]}>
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
            style={({ pressed }) => [styles.menuCard, pressed && styles.menuPressed]}
          >
            <View
              style={[
                styles.menuNumber,
                { backgroundColor: item.tileBg },
              ]}
            >
              <Text style={[styles.menuNumberText, { color: item.tileFg }]}>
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

            <Text style={styles.chevron}>›</Text>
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
  // Latar navy di belakang hero (strip status bar ikut navy).
  screen: {
    flex: 1,
    backgroundColor: Palette.navy,
  },

  /** Sheet putih radius atas 24 menumpuk UserHeader (Bab 4 radius.sheet). */
  sheet: {
    flex: 1,
    backgroundColor: Palette.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    marginTop: -28,
  },

  container: {
    padding: 16,
    paddingBottom: 44,
    gap: 12,
  },

  guardBox: {
    padding: 20,
    gap: 8,
    backgroundColor: Palette.white,
    flex: 1,
  },

  hero: {
    borderRadius: 16,
    padding: 18,
    gap: 8,
    marginBottom: 4,
  },

  eyebrow: {
    color: OnHero.textSoft,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 1,
  },

  heroTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
  },

  heroDescription: {
    color: OnHero.textSoft,
    fontSize: 13,
    lineHeight: 20,
  },

  sectionTitle: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    color: Palette.navy,
    marginTop: 4,
  },

  summaryRow: {
    flexDirection: 'row',
    gap: 12,
  },

  /** Kartu ringkasan (Bab 7.3): radius 14, border navyTint. */
  summaryCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: Palette.white,
    borderWidth: 1,
    borderColor: Derived.navyTint,
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },

  summaryLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    color: Derived.inkSecondary,
  },

  summaryValue: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    color: Palette.navy,
  },

  activeValue: {
    color: Derived.orangeDark,
  },

  menuCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Palette.white,
    borderWidth: 1,
    borderColor: Derived.navyTint,
    borderRadius: 14,
    padding: 14,
    gap: 12,
  },

  menuPressed: { backgroundColor: Derived.navyTint },

  /** Tile nomor bulat membulat 14 (Bab 7.6 QuickActionTile). */
  menuNumber: {
    width: 44,
    height: 44,
    flexShrink: 0,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },

  menuNumberText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
  },

  menuContent: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },

  cardTitle: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
    color: Palette.navy,
  },

  description: {
    fontSize: 13,
    lineHeight: 19,
    color: Derived.inkSecondary,
  },

  chevron: {
    color: Derived.inkDisabled,
    fontSize: 22,
    lineHeight: 28,
  },

  emptyCard: {
    backgroundColor: Palette.white,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Derived.inkDisabled,
    borderRadius: 16,
    padding: 16,
    gap: 6,
  },

  offlineCard: {
    backgroundColor: Derived.yellowTint,
    borderWidth: 1,
    borderColor: Derived.yellowBorder,
    borderRadius: 14,
    padding: 12,
    gap: 4,
  },

  offlineTitle: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    color: Palette.navy,
  },

  offlineBody: {
    fontSize: 12,
    lineHeight: 18,
    color: Palette.navy,
  },
});
