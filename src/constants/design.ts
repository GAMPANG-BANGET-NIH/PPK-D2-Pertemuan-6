/**
 * design.ts — Design tokens dari DESIGN.md (palet "Bold and Bright" PALETTE-3404D)
 *
 * Sumber: /DESIGN.md pada root dokumentasi proyek.
 * Warna inti  : #1D2A6F (navy) · #FF4F20 (orange) · #34B7F1 (sky) · #F7E1A0 (soft yellow)
 * Aturan dasar:
 *  - Putih (#FFFFFF) tetap menjadi warna permukaan utama.
 *  - Navy menggantikan hitam sebagai warna teks/ink.
 *  - Orange hanya untuk CTA, status Hadir, item aktif, dan bar aksen.
 *  - Sky untuk informasi/lokasi (GPS, chip Lab, status "belum hadir").
 *  - Kuning muda untuk highlight lembut (Izin, Terlambat, banner peringatan).
 *  - Semua warna turunan dihitung dari palet (blend di atas putih/hitam), bukan warna baru.
 */

import { StyleSheet } from 'react-native';

/** Warna inti palet */
export const Palette = {
  navy: '#1D2A6F',
  orange: '#FF4F20',
  sky: '#34B7F1',
  yellow: '#F7E1A0',
  white: '#FFFFFF',
} as const;

/** Warna turunan (blend dari palet) */
export const Derived = {
  /** navy 75% di atas hitam — ujung gradient gelap */
  navyDark: '#162053',
  /** putih 14% di atas navy — navy terang untuk kartu GPS */
  navyLight: '#3D4883',
  /** navy 8% di atas putih — tile ikon, chip durasi, border/divider kartu */
  navyTint: '#EDEEF3',
  /** navy 10% di atas putih — latar sekunder / selected */
  navyTintStrong: '#E8EAF1',
  /** navy ~14% di atas putih — border input & divider tegas */
  borderTint: '#DDE0EE',
  /** navy ~4% di atas putih — latar layar */
  surfaceAlt: '#F6F7FB',
  /** navy 66% di atas putih — teks sekunder (kontras 4,64:1, lolos AA) */
  inkSecondary: '#6A72A0',
  /** navy 40% di atas putih — teks/icon disabled, tanggal non-aktif */
  inkDisabled: '#A5AAC5',
  /** orange 10% di atas putih — tile aksen, chip Hadir tint */
  orangeTint: '#FFEDE9',
  /** orange 25% di atas putih — border elemen aksen */
  orangeBorder: '#FFD3C7',
  /** orange 88% di atas hitam — pressed tombol utama, fg Hadir di tint */
  orangeDark: '#E0461C',
  /** sky 12% di atas putih — chip info/lokasi (Lab A, Full Day) */
  skyTint: '#E7F6FD',
  /** sky 30% di atas putih — border elemen info */
  skyBorder: '#C2E9FF',
  /** yellow 40% di atas putih — sel Libur, kartu Izin/Terlambat */
  yellowTint: '#FCF3D9',
  /** yellow 55% di atas putih — border elemen warning */
  yellowBorder: '#FBEECB',
} as const;

/** Warna semantik status kehadiran (DESIGN.md Bab 2.5) */
export const StatusColors = {
  hadir: { bg: Derived.orangeTint, fg: Derived.orangeDark, solid: Palette.orange },
  terlambat: { bg: Derived.yellowTint, fg: Palette.navy, border: Derived.yellowBorder },
  izin: { bg: Derived.yellowTint, fg: Palette.navy, border: Derived.yellowBorder },
  alpa: { bg: Derived.navyTint, fg: Palette.navy, solid: Palette.navy },
  belumHadir: { bg: Derived.skyTint, fg: Palette.navy, border: Derived.skyBorder },
} as const;

/**
 * Gradient (DESIGN.md Bab 2.3).
 * Dipakai via `experimental_backgroundImage` (RN 0.76+) atau eksporting ke Expo Linear.
 */
export const Gradients = {
  /** hero, header periode, banner grafik, splash */
  hero: { from: Palette.navy, to: Derived.navyDark, css: `linear-gradient(180deg, ${Palette.navy}, ${Derived.navyDark})` },
  /** kartu statistik Hadir, tombol CTA (opsional) */
  orange: { from: Palette.orange, to: Derived.orangeDark, css: `linear-gradient(135deg, ${Palette.orange}, ${Derived.orangeDark})` },
  /** kartu GPS (navy terang ke navy) */
  gps: { from: Derived.navyLight, to: Palette.navy, css: `linear-gradient(180deg, ${Derived.navyLight}, ${Palette.navy})` },
  /** kartu statistik Alpa */
  navyCard: { from: Palette.navy, to: Derived.navyDark, css: `linear-gradient(135deg, ${Palette.navy}, ${Derived.navyDark})` },
} as const;

/** Bentuk & spacing inti (DESIGN.md Bab 4) */
export const Shape = {
  radiusSheet: 24,
  radiusCard: 16,
  radiusCardSm: 14,
  radiusInput: 12,
  radiusPill: 999,
  borderWidth: 1,
  /** Lebar bar aksen kiri kartu kelas (Bab 7.3 CardAccent) */
  accentBarWidth: 4,
} as const;

export const Space = {
  screen: 16,
  cardPad: 16,
  itemGap: 12,
} as const;

/** Contoh gaya kartu dasar sesuai DESIGN.md (border tipis, flat, radius membulat) */
export const cardBase = StyleSheet.create({
  card: {
    backgroundColor: Palette.white,
    borderWidth: Shape.borderWidth,
    borderColor: Derived.navyTint,
    borderRadius: Shape.radiusCard,
    padding: Space.cardPad,
  },
});

/**
 * Gaya hero navy bergradient (DESIGN.md Bab 2.3 & 6).
 * Memakai `experimental_backgroundImage` (RN New Architecture 0.76+);
 * `backgroundColor` tetap diisi sebagai fallback solid bila gradient
 * tidak didukung platform, sehingga tampilan tetap konsisten.
 */
export const Hero = StyleSheet.create({
  /** Bar header navy (UserHeader, header layar Lab) */
  bar: {
    backgroundColor: Palette.navy,
    ...({ experimental_backgroundImage: Gradients.hero.css } as object),
  },
  /** Sheet putih menumpuk hero, radius atas 24 (Bab 4 radius.sheet) */
  sheet: {
    flex: 1,
    backgroundColor: Palette.white,
    borderTopLeftRadius: Shape.radiusSheet,
    borderTopRightRadius: Shape.radiusSheet,
  },
  /** Avatar bulat dengan ring putih (hero Beranda / header Lab) */
  avatarRing: {
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.85)',
    borderRadius: 999,
    backgroundColor: Derived.navyLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** Kartu GPS (navyLight -> navy, Bab 6.4) */
  gps: {
    backgroundColor: Derived.navyLight,
    ...({ experimental_backgroundImage: Gradients.gps.css } as object),
  },
  /** Banner grafik / periode kalender */
  banner: {
    backgroundColor: Palette.navy,
    ...({ experimental_backgroundImage: Gradients.hero.css } as object),
  },
  /** Kartu statistik Hadir (orangeGradient) */
  statHadir: {
    backgroundColor: Palette.orange,
    ...({ experimental_backgroundImage: Gradients.orange.css } as object),
  },
  /** Kartu statistik Alpa (navyCardGradient) */
  statAlpa: {
    backgroundColor: Palette.navy,
    ...({ experimental_backgroundImage: Gradients.navyCard.css } as object),
  },
});

/** Skala tipografi DESIGN.md Bab 3 (angka dalam dp/sp setara di RN) */
export const Type = {
  displayNumber: { fontSize: 28, fontWeight: '700' },
  h1: { fontSize: 24, lineHeight: 30, fontWeight: '600' },
  sectionTitle: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  cardTitle: { fontSize: 15, lineHeight: 20, fontWeight: '600' },
  body: { fontSize: 13, lineHeight: 18 },
  meta: { fontSize: 12, lineHeight: 16 },
  chipLabel: { fontSize: 11, lineHeight: 14, fontWeight: '700' },
  navLabel: { fontSize: 11, lineHeight: 14, fontWeight: '500' },
} as const;

/** Warna putih transparan di atas navy/orange (Bab 6: putih 70-80%) */
export const OnHero = {
  textSoft: 'rgba(255,255,255,0.75)',
  textFaint: 'rgba(255,255,255,0.60)',
  surface: 'rgba(255,255,255,0.16)',
  surfaceStrong: 'rgba(255,255,255,0.24)',
  border: 'rgba(255,255,255,0.45)',
} as const;

export default {
  Palette,
  Derived,
  StatusColors,
  Gradients,
  Shape,
  Space,
  cardBase,
  Hero,
  Type,
  OnHero,
};
