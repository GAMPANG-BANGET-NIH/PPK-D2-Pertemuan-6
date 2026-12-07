import { StyleSheet, Text, View } from 'react-native';

import { useNetwork } from '@/hooks/use-network';

export function OfflineBanner() {
  const { isOnline } = useNetwork();
  if (isOnline) return null;
  return (
    <View style={styles.banner} accessibilityLiveRegion="polite">
      <Text style={styles.text}>Anda sedang offline. Perubahan data tidak dapat dikirim.</Text>
    </View>
  );
}
const styles = StyleSheet.create({
  // Banner pemberitahuan lembut (DESIGN.md Bab 2.5): kuning muda + border.
  banner: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    backgroundColor: '#FCF3D9',
    borderBottomWidth: 1,
    borderBottomColor: '#FBEECB',
  },
  text: { color: '#1D2A6F', fontSize: 13, lineHeight: 18 },
});
