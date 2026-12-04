import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

export function NotificationPermissionNotice({ permissionGranted, canAskAgain, requestPermission }: {
  permissionGranted: boolean | null;
  canAskAgain: boolean;
  requestPermission: () => Promise<void>;
}) {
  if (Platform.OS === 'web' || permissionGranted !== false) return null;
  return (
    <View style={styles.notice}>
      <Text style={styles.message}>Notifikasi nonaktif. Anda tetap bisa memakai aplikasi. Aktifkan lewat pengaturan notifikasi perangkat.</Text>
      <Pressable accessibilityRole="button" onPress={() => { void (canAskAgain ? requestPermission() : Linking.openSettings()).catch(() => undefined); }} style={styles.action}>
        <Text style={styles.label}>{canAskAgain ? 'Izinkan notifikasi' : 'Buka pengaturan'}</Text>
      </Pressable>
    </View>
  );
}
const styles = StyleSheet.create({
  notice: { paddingHorizontal: 16, paddingTop: 8, backgroundColor: '#eef4ff' },
  message: { color: '#162d55', fontSize: 13 },
  action: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  label: { color: '#194b98', fontWeight: '600' },
});
