import { useRef, useState } from 'react';
import { SymbolView } from 'expo-symbols';
import { router, type Href } from 'expo-router';
import {
  Image,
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
import { Derived, Palette } from '@/constants/design';
import { useNetwork } from '@/hooks/use-network';
import { validateLogin } from './validation';

export default function LoginScreen() {
  const { signIn, loading } = useAuth();
  const notice = useAuthNotice();
  const { isOnline } = useNetwork();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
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
          <SafeAreaView style={styles.hero} edges={['top']}>
            <View pointerEvents="none" style={[styles.ring, styles.outerRing]} />
            <View pointerEvents="none" style={[styles.ring, styles.innerRing]} />
            <Image accessible={false} source={require('../../../assets/images/hero-statue.png')} resizeMode="contain" style={styles.statue} />
            <Text style={styles.heroTitle} accessibilityRole="header">Masuk</Text>
          </SafeAreaView>
          <View style={styles.sheet}>
            <Text style={styles.label}>Email</Text>
            <TextInput style={styles.input} placeholder="nama@kampus.ac.id" accessibilityLabel="Email" value={email} onChangeText={setEmail}
              autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email"
              textContentType="emailAddress" returnKeyType="next" editable={!busyNow}
              placeholderTextColor={Derived.inkSecondary}
              onSubmitEditing={() => passwordInput.current?.focus()} />
            <Text style={[styles.label, styles.secondLabel]}>Kata sandi</Text>
            <View style={styles.passwordRow}>
              <TextInput ref={passwordInput} style={[styles.input, styles.passwordInput]} accessibilityLabel="Password" value={password}
                onChangeText={setPassword} secureTextEntry={!passwordVisible} autoCapitalize="none" autoCorrect={false}
                autoComplete="current-password" textContentType="password" returnKeyType="go"
                editable={!busyNow} placeholderTextColor={Derived.inkSecondary}
                onSubmitEditing={() => { void submit(); }} />
              <Pressable accessibilityRole="button"
                accessibilityLabel={passwordVisible ? 'Sembunyikan password' : 'Tampilkan password'}
                onPress={() => setPasswordVisible(visible => !visible)} style={styles.eyeButton}>
                <SymbolView size={21} tintColor={Palette.navy} name={passwordVisible
                  ? { ios: 'eye.slash', android: 'visibility_off', web: 'visibility_off' }
                  : { ios: 'eye', android: 'visibility', web: 'visibility' }} />
              </Pressable>
            </View>
            {error || notice ? (
              <View style={styles.errorBox} accessibilityRole="alert" accessibilityLiveRegion="polite">
                <Text style={styles.errorText}>{error || notice}</Text>
              </View>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Masuk"
              accessibilityState={{ disabled: busyNow, busy: submitting }}
              disabled={busyNow}
              onPress={() => { void submit(); }}
              style={({ pressed }) => [styles.loginButton, pressed && styles.loginPressed, busyNow && styles.loginDisabled]}>
              {busyNow ? (
                <Text style={[styles.loginText, styles.loginTextMuted]}>Memuat…</Text>
              ) : (
                <Text style={styles.loginText}>Masuk</Text>
              )}
            </Pressable>
            <Pressable accessibilityRole="link" disabled={busyNow} onPress={() => router.push('/daftar' as Href)}
              style={({ pressed }) => [styles.registerLink, pressed && styles.loginPressed]}>
              <Text style={styles.registerText}>Daftar akun</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF' }, flex: { flex: 1, backgroundColor: '#172259' },
  content: { flexGrow: 1, width: '100%', maxWidth: 600, alignSelf: 'center' },
  hero: {
    minHeight: 210, flexGrow: 1, maxHeight: 280, alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    backgroundColor: '#1D296C', experimental_backgroundImage: 'linear-gradient(180deg, #1D296C, #172259)',
  },
  heroTitle: { color: '#FFFFFF', fontSize: 26, lineHeight: 32, fontWeight: '700' },
  ring: { position: 'absolute', right: -75, bottom: -116, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  outerRing: { height: 350, width: 350, borderRadius: 175 }, innerRing: { height: 295, width: 295, borderRadius: 148 },
  statue: { position: 'absolute', bottom: 26, right: '3%', width: '32%', height: '68%', opacity: 0.52 },
  sheet: { flexGrow: 2, marginTop: -22, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: '#FFFFFF', paddingHorizontal: 26, paddingTop: 32, paddingBottom: 24, gap: 8 },
  label: { color: Palette.navy, fontSize: 15, lineHeight: 21, fontWeight: '700' }, secondLabel: { marginTop: 12 },
  input: { minHeight: 52, borderWidth: 1, borderColor: '#8891B0', borderRadius: 11, paddingHorizontal: 15, fontSize: 16, color: Palette.navy, backgroundColor: '#FAFAFC' },
  passwordRow: { position: 'relative' },
  passwordInput: { paddingRight: 52 },
  eyeButton: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 48, alignItems: 'center', justifyContent: 'center' },
  errorBox: { backgroundColor: '#FDEEEE', borderRadius: 10, padding: 12 }, errorText: { color: '#862828', fontSize: 14 },
  loginButton: { minHeight: 52, marginTop: 18, borderRadius: 12, backgroundColor: '#1E53A9', alignItems: 'center', justifyContent: 'center' },
  loginPressed: { opacity: 0.85 }, loginDisabled: { backgroundColor: '#E7EBF1' },
  loginText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' }, loginTextMuted: { color: '#46556F' },
  registerLink: { minHeight: 44, alignSelf: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  registerText: { color: '#1E53A9', fontSize: 15, fontWeight: '600' },
});
