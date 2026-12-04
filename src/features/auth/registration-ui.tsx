import type { PropsWithChildren } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SubpageHeader, UI } from '@/components/presensi-ui';

export function RegistrationPage({ title, onBack, children }: PropsWithChildren<{ title: string; onBack?: () => void }>) {
  return <SafeAreaView style={styles.page} edges={['left', 'right', 'bottom']}>
    <SubpageHeader title={title} onBack={onBack} />
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.page}>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">{children}</ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
export function Action({ label, secondary, disabled, busy, onPress }: {
  label: string; secondary?: boolean; disabled?: boolean; busy?: boolean; onPress: () => void;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!(disabled || busy), busy }}
    disabled={disabled || busy} onPress={onPress} style={({ pressed }) => [styles.action, secondary && styles.secondary, (disabled || busy || pressed) && styles.dim]}>
    {busy && <ActivityIndicator color={secondary ? UI.primary : UI.surface} />}
    <Text style={[styles.actionText, secondary && styles.secondaryText]}>{label}</Text>
  </Pressable>;
}
export function FormError({ message }: { message: string | null }) {
  return message ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>{message}</Text> : null;
}
export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: UI.canvas },
  body: { padding: 20, gap: 16, width: '100%', maxWidth: 640, alignSelf: 'center' },
  card: { backgroundColor: UI.surface, borderColor: UI.border, borderWidth: 1, borderRadius: 16, padding: 18, gap: 10 },
  heading: { color: UI.inkNavy, fontWeight: '700', fontSize: 20 },
  label: { color: UI.inkNavy, fontWeight: '600', fontSize: 15 },
  text: { color: UI.inkMuted, fontSize: 15, lineHeight: 22 },
  input: { backgroundColor: UI.surface, minHeight: 50, borderWidth: 1, borderColor: UI.borderInput, borderRadius: 10, paddingHorizontal: 14, fontSize: 16, color: UI.ink },
  group: { gap: 8 }, row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { paddingHorizontal: 16, minHeight: 44, borderWidth: 1, borderColor: UI.borderInput, borderRadius: 10, justifyContent: 'center', backgroundColor: UI.surface },
  selected: { backgroundColor: UI.softBlue, borderColor: UI.primary },
  action: { flexDirection: 'row', gap: 8, minHeight: 48, justifyContent: 'center', alignItems: 'center', borderRadius: 12, paddingHorizontal: 16, backgroundColor: UI.primary },
  secondary: { backgroundColor: UI.softBlue }, actionText: { color: UI.surface, fontWeight: '700', fontSize: 15 },
  secondaryText: { color: UI.primary }, dim: { opacity: 0.65 },
  error: { color: UI.dangerFg, backgroundColor: UI.dangerBg, padding: 12, borderRadius: 10, lineHeight: 20 },
});
export function Choice({ label, selected, onPress, disabled }: { label: string; selected: boolean; onPress: () => void; disabled?: boolean }) {
  return <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected, disabled }} disabled={disabled} onPress={onPress}
    style={[styles.option, selected && styles.selected]}><Text style={styles.label}>{label}</Text></Pressable>;
}
