import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/context/auth-context';

/**
 * Token visual di-inline dari `src/constants/design.ts` (DESIGN.md Bab 2 & 6)
 * agar komponen ini self-contained: set import identik dengan versi lama
 * (react + react-native + auth-context), kompatibel dengan unit test UI yang
 * tidak me-mock `@/constants/design`, dan bebas dari error `Button is not
 * defined` karena tombol logout memakai Pressable pil (bukan Button).
 */
const HERO_BAR = {
  backgroundColor: '#1D2A6F',
  ...({ experimental_backgroundImage: 'linear-gradient(180deg, #1D2A6F, #162053)' } as object),
};
const HERO_AVATAR_RING = {
  borderWidth: 1.5,
  borderColor: 'rgba(255,255,255,0.85)',
  borderRadius: 999,
  backgroundColor: '#3D4883',
  alignItems: 'center',
  justifyContent: 'center',
} as const;
const ON_HERO = {
  textSoft: 'rgba(255,255,255,0.75)',
  surface: 'rgba(255,255,255,0.16)',
  surfaceStrong: 'rgba(255,255,255,0.24)',
  border: 'rgba(255,255,255,0.45)',
} as const;

/** Inisial nama untuk avatar (maks. 2 huruf). */
function initials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  const text = parts.map((p) => p.charAt(0).toUpperCase()).join('');
  return text || '?';
}

/**
 * Hero header aplikasi (DESIGN.md Bab 6): bar navy bergradient dengan
 * avatar ber-ring putih, nama, peran, dan tombol logout pil outline putih.
 * Dipakai berdiri sendiri oleh banyak layar; pada `Screen` (asisten-ui)
 * sheet putih menumpuk bagian bawahnya dengan radius atas 24.
 */
export function UserHeader() {
  const { user, signOut } = useAuth();
  const busy = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!user) return null;
  const roleLabel =
    user.role === 'asprak' ? 'Asprak' : user.role === 'aslab' ? 'Aslab' : 'Praktikan';
  const logout = async () => {
    if (busy.current) return;
    busy.current = true;
    setSubmitting(true);
    setError(null);
    try { await signOut(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Gagal keluar. Silakan coba lagi.'); }
    finally { busy.current = false; setSubmitting(false); }
  };
  return (
    <View style={[styles.hero, HERO_BAR]}>
      <View style={styles.topRow}>
        <View style={[styles.avatar, HERO_AVATAR_RING]} accessibilityElementsHidden>
          <Text style={styles.avatarText}>{initials(user.name)}</Text>
        </View>
        <View style={styles.identity}>
          <Text style={styles.name} numberOfLines={1}>{user.name}</Text>
          <Text style={styles.role}>Peran: {roleLabel}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Logout"
          accessibilityState={{ disabled: submitting, busy: submitting }}
          disabled={submitting}
          onPress={() => { void logout(); }}
          style={({ pressed }) => [styles.logoutPill, pressed && styles.logoutPressed]}>
          <Text style={styles.logoutText}>{submitting ? 'Keluar…' : 'Logout'}</Text>
        </Pressable>
      </View>
      {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
    </View>
  );
}
const styles = StyleSheet.create({
  hero: {
    paddingBottom: 36,
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 8,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 40, height: 40 },
  avatarText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  identity: { flex: 1, minWidth: 0, gap: 2 },
  name: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  role: { color: ON_HERO.textSoft, fontSize: 12 },
  logoutPill: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: ON_HERO.border,
    backgroundColor: ON_HERO.surface,
    paddingVertical: 6,
    paddingHorizontal: 14,
  },
  logoutPressed: { backgroundColor: ON_HERO.surfaceStrong },
  logoutText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  error: { color: ON_HERO.textSoft, fontSize: 12 },
});
