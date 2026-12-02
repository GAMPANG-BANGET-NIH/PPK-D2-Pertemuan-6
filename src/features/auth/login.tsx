import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth, useAuthNotice } from '@/context/auth-context';
import { Derived, Hero, OnHero, Palette, Shape } from '@/constants/design';
import { useNetwork } from '@/hooks/use-network';
import { validateLogin } from './validation';

export default function LoginScreen() {
  const { signIn, loading } = useAuth();
  const notice = useAuthNotice();
  const { isOnline } = useNetwork();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const busy = useRef(false);
  const passwordInput = useRef<TextInput>(null);
  const submit = async () => {
    if (busy.current || loading) return;
    const validation = validateLogin(email, password);
    if (validation) { setError(validation); return; }
    if (!isOnline) { setError('Anda sedang offline. Periksa koneksi internet.'); return; }
    busy.current = true;
    setSubmitting(true);
    setError(null);
    try { await signIn(email, password); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Login gagal. Silakan coba lagi.'); }
    finally { busy.current = false; setSubmitting(false); }
  };
  const busyNow = submitting || loading;
  return (
    <SafeAreaView style={styles.screen} edges={['left', 'right', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {/* Hero navy bergradient — identitas aplikasi (DESIGN.md 6.1) */}
          <View style={[styles.hero, Hero.bar]}>
            <Text style={styles.heroTitle} accessibilityRole="header">Presensi Kampus</Text>
            <Text style={styles.heroSubtitle}>Login Praktikum</Text>
          </View>
          {/* Sheet putih menumpuk hero */}
          <View style={[styles.sheet, Hero.sheet]}>
            <Text style={styles.label}>Email</Text>
            <TextInput style={styles.input} accessibilityLabel="Email" value={email} onChangeText={setEmail}
              autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email"
              textContentType="emailAddress" returnKeyType="next" editable={!busyNow}
              placeholderTextColor={Derived.inkSecondary}
              onSubmitEditing={() => passwordInput.current?.focus()} />
            <Text style={styles.label}>Password</Text>
            <TextInput ref={passwordInput} style={styles.input} accessibilityLabel="Password" value={password}
              onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false}
              autoComplete="current-password" textContentType="password" returnKeyType="go"
              editable={!busyNow} placeholderTextColor={Derived.inkSecondary}
              onSubmitEditing={() => { void submit(); }} />
            {error || notice ? (
              <View style={styles.errorBox} accessibilityRole="alert" accessibilityLiveRegion="polite">
                <Text style={styles.errorText}>{error || notice}</Text>
              </View>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Login"
              accessibilityState={{ disabled: busyNow, busy: submitting }}
              disabled={busyNow}
              onPress={() => { void submit(); }}
              style={({ pressed }) => [styles.loginButton, pressed && styles.loginPressed, busyNow && styles.loginDisabled]}>
              {busyNow ? (
                <Text style={[styles.loginText, styles.loginTextMuted]}>Memuat…</Text>
              ) : (
                <Text style={styles.loginText}>Login</Text>
              )}
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Palette.navy },
  flex: { flex: 1 },
  content: { flexGrow: 1 },
  hero: {
    paddingHorizontal: 24,
    paddingTop: 40,
    paddingBottom: 48,
    gap: 6,
  },
  heroTitle: { color: '#FFFFFF', fontSize: 24, lineHeight: 30, fontWeight: '600' },
  heroSubtitle: { color: OnHero.textSoft, fontSize: 14, lineHeight: 20 },
  sheet: { marginTop: -28, paddingHorizontal: 16, paddingTop: 24, paddingBottom: 32, gap: 8 },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: Palette.navy },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: Shape.radiusInput,
    paddingHorizontal: 14,
    fontSize: 15,
    color: Palette.navy,
    backgroundColor: Derived.navyTint,
  },
  errorBox: {
    backgroundColor: Derived.navyTint,
    borderRadius: Shape.radiusInput,
    padding: 12,
  },
  errorText: { color: Palette.navy, fontSize: 13, lineHeight: 18 },
  loginButton: {
    minHeight: 48,
    borderRadius: Shape.radiusInput,
    backgroundColor: Palette.orange,
    ...({ experimental_backgroundImage: `linear-gradient(135deg, ${Palette.orange}, ${Derived.orangeDark})` } as object),
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  loginPressed: { opacity: 0.9 },
  loginDisabled: { backgroundColor: Derived.navyTint },
  loginText: { color: '#FFFFFF', fontSize: 15, lineHeight: 20, fontWeight: '600' },
  loginTextMuted: { color: Derived.inkDisabled },
});
