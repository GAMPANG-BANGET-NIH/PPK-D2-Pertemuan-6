import { Suspense, lazy } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/context/auth-context';

// Shell route sengaja ringan: modul UI berat (komponen dengan aset gambar) hanya
// dimuat sesudah auth siap, sehingga boot tanpa konfigurasi Firebase tidak
// menginisialisasi modul native/aset sebelum AuthProvider mount (kontrak izin-review-boot.test.mjs).
const IzinReviewView = lazy(() => import('./izin-review-view'));

export default function IzinReviewScreen() {
  const { user, loading: authLoading } = useAuth();
  if (authLoading || !user || user.role !== 'asprak') {
    return <SafeAreaView style={styles.page}><Text>{authLoading ? 'Memuat akun...' : 'Halaman ini khusus Asprak.'}</Text></SafeAreaView>;
  }
  return (
    <Suspense fallback={<View style={styles.page}><ActivityIndicator accessibilityLabel="Memuat halaman" /></View>}>
      <IzinReviewView key={user.uid} />
    </Suspense>
  );
}

const styles = StyleSheet.create({ page: { flex: 1, padding: 16 } });
