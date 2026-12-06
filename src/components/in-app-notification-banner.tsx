import type { Notification } from 'expo-notifications';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Derived, Palette, Shape, Space, Type } from '@/constants/design';

/** Durasi tampil default (ms). Isi 0 untuk banner yang hanya bisa ditutup manual. */
const AUTO_DISMISS_MS = 6000;

/**
 * Banner notifikasi in-app non-blocking. Muncul saat push diterima ketika aplikasi
 * sedang di foreground (sistem tidak menampilkannya), lalu hilang otomatis.
 * Overlay menempel di bawah layar, di atas safe area, dan tidak memblokir sentuhan lain.
 */
export function InAppNotificationBanner({
  notification,
  autoDismissMs = AUTO_DISMISS_MS,
}: {
  notification: Notification | null;
  autoDismissMs?: number;
}) {
  const insets = useSafeAreaInsets();
  const [hiddenId, setHiddenId] = useState<string | null>(null);

  const id = notification?.request.identifier ?? null;

  useEffect(() => {
    if (!id || autoDismissMs <= 0) return;
    const timer = setTimeout(() => setHiddenId(id), autoDismissMs);
    return () => clearTimeout(timer);
  }, [id, autoDismissMs]);

  const title = notification?.request.content.title?.trim();
  const body = notification?.request.content.body?.trim();
  if (!id || id === hiddenId || (!title && !body)) return null;

  return (
    <View pointerEvents="box-none" style={[styles.layer, { bottom: insets.bottom + Space.screen }]}>
      <View style={styles.banner} accessibilityRole="alert" accessibilityLiveRegion="polite">
        <View style={styles.accent} />
        <View style={styles.content}>
          <Text style={styles.title}>{title || 'Notifikasi baru'}</Text>
          {body ? <Text style={styles.body}>{body}</Text> : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tutup notifikasi"
          hitSlop={8}
          onPress={() => setHiddenId(id)}
          style={({ pressed }) => [styles.close, pressed && styles.closePressed]}>
          <Text style={styles.closeLabel}>Tutup</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 10,
    paddingHorizontal: Space.screen,
  },
  // Kartu putih melayang: border tipis DESIGN.md + bayangan lembut agar terbaca di atas konten.
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    overflow: 'hidden',
    backgroundColor: Palette.white,
    borderWidth: Shape.borderWidth,
    borderColor: Derived.navyTint,
    borderRadius: Shape.radiusCard,
    shadowColor: Derived.navyDark,
    shadowOpacity: 0.16,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  accent: {
    alignSelf: 'stretch',
    width: Shape.accentBarWidth,
    backgroundColor: Palette.orange,
  },
  content: {
    flex: 1,
    paddingVertical: Space.cardPad,
    paddingHorizontal: Space.itemGap,
  },
  title: {
    ...Type.cardTitle,
    color: Palette.navy,
  },
  body: {
    ...Type.body,
    marginTop: 2,
    color: Derived.inkSecondary,
  },
  close: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: Space.itemGap,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closePressed: { opacity: 0.6 },
  closeLabel: {
    ...Type.meta,
    fontWeight: '600',
    color: Palette.navy,
  },
});
