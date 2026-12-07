import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { ActivityIndicator, useColorScheme, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { InAppNotificationBanner } from '@/components/in-app-notification-banner';
import { OfflineBanner } from '@/components/offline-banner';
import { NotificationPermissionNotice } from '@/components/notification-permission-notice';
import { AuthProvider, useAuth } from '@/context/auth-context';
import { useNotifications } from '@/hooks/use-notifications';

void SplashScreen.preventAutoHideAsync();

/** Tema navigasi sesuai DESIGN.md: navy sebagai brand, orange sebagai aksen. */
const AppLightTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: '#1D2A6F',
    background: '#F6F7FB',
    card: '#FFFFFF',
    text: '#1D2A6F',
    border: '#DDE0EE',
    notification: '#FF4F20',
  },
};

const AppDarkTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: '#FF4F20',
    background: '#101432',
    card: '#1D2447',
    text: '#F6F7FB',
    border: '#27305C',
    notification: '#FF4F20',
  },
};

function AuthenticatedNavigator() {
  const { user, loading, registration } = useAuth();
  const { permissionGranted, canAskAgain, requestPermission, lastNotification } = useNotifications(user);

  if (loading) {
    return <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator accessibilityLabel="Memuat akun" /></View>;
  }
  return (
    <>
      <AnimatedSplashOverlay />
      <OfflineBanner />
      {user && <NotificationPermissionNotice permissionGranted={permissionGranted} canAskAgain={canAskAgain} requestPermission={requestPermission} />}
      <Stack screenOptions={{ headerBackTitle: 'Beranda', headerTitleStyle: { fontWeight: '600' } }}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Protected guard={!user && !registration}>
          <Stack.Screen name="login" options={{ title: 'Masuk', headerShown: false }} />
          <Stack.Screen name="daftar" options={{ title: 'Daftar akun', headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={!user && !!registration}>
          <Stack.Screen name="status-pendaftaran" options={{ title: 'Status pendaftaran', headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={user?.role === 'asprak'}>
          <Stack.Screen name="asisten" options={{ title: 'Asprak' }} />
          <Stack.Screen name="asisten-izin" options={{ title: 'Review izin' }} />
          <Stack.Screen name="kelola" />
          <Stack.Screen name="rekap" />
          <Stack.Screen name="asprak-sesi" options={{ title: 'Kelola Sesi' }} />
        </Stack.Protected>
        <Stack.Protected guard={user?.role === 'aslab'}>
          <Stack.Screen name="aslab" options={{ title: 'Aslab' }} />
          <Stack.Screen name="aslab-lab" options={{ title: 'Laboratorium' }} />
          <Stack.Screen name="aslab-bulk" options={{ title: 'Bulk Insert' }} />
          <Stack.Screen name="aslab-dashboard" options={{ title: 'Dashboard Lab' }} />
          <Stack.Screen name="aslab-verifikasi" options={{ title: 'Verifikasi pendaftaran', headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={user?.role === 'praktikan'}>
          <Stack.Screen name="praktikan" options={{ title: 'Praktikan' }} />
          <Stack.Screen name="izin" />
          <Stack.Screen name="presensi-lokasi" options={{ title: 'Presensi Lokasi' }} />
          <Stack.Screen name="tagihan" options={{ title: 'Tagihan Denda' }} />
          <Stack.Screen name="riwayat-pembayaran" options={{ title: 'Riwayat Pembayaran' }} />
        </Stack.Protected>
        <Stack.Protected guard={user?.role === 'praktikan' || user?.role === 'asprak' || user?.role === 'aslab'}>
          <Stack.Screen name="maps" options={{ title: 'Peta Lab' }} />
        </Stack.Protected>
      </Stack>
      {/* Overlay notifikasi in-app: dirender setelah Stack agar berada di atas semua layar. */}
      {user && <InAppNotificationBanner notification={lastNotification} />}
    </>
  );
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <SafeAreaProvider>
      <ThemeProvider value={colorScheme === 'dark' ? AppDarkTheme : AppLightTheme}>
        <AuthProvider><AuthenticatedNavigator /></AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
