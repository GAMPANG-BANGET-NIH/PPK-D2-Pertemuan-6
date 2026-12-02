/**
 * Design tokens tema aplikasi — mengikuti DESIGN.md (palet "Bold and Bright" PALETTE-3404D).
 * Token lengkap (gradient, status kehadiran, bentuk) ada di `@/constants/design`.
 *
 * Light: permukaan putih, ink navy #1D2A6F (navy menggantikan hitam).
 * Dark : turunan navy gelap agar tetap konsisten dengan identitas palet.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#1D2A6F',
    background: '#ffffff',
    backgroundElement: '#EDEEF3',
    backgroundSelected: '#E8EAF1',
    textSecondary: '#6A72A0',
    /** Aksen CTA / item aktif (DESIGN.md Bab 2.1) */
    accent: '#FF4F20',
    /** Info / lokasi / status "belum hadir" */
    info: '#34B7F1',
    /** Border & divider kartu */
    border: '#DDE0EE',
    /** Latar layar (putih kebiruan sangat lembut) */
    surfaceAlt: '#F6F7FB',
  },
  dark: {
    text: '#F6F7FB',
    background: '#101432',
    backgroundElement: '#1D2447',
    backgroundSelected: '#27305C',
    textSecondary: '#A5AAC5',
    accent: '#FF4F20',
    info: '#34B7F1',
    border: '#27305C',
    surfaceAlt: '#101432',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
