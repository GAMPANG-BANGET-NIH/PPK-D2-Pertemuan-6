# DESIGN.md — Presensi Kampus (Aplikasi Android)

| | |
|---|---|
| **Produk** | Presensi Kampus — aplikasi presensi kuliah & praktikum mahasiswa |
| **Platform** | Android (Jetpack Compose, Material Design 3) |
| **Versi dokumen** | 1.0 — 1 Desember 2026 |
| **Referensi visual** | Mockup 4 layar (Beranda, Detail Hari, Rekap Kalender, Lab Informatika UNDIP) |
| **Referensi warna** | Palet "Bold and Bright" — PALETTE-3404D (Stickdazzle) |

---

## 1. Ringkasan Desain

Aplikasi mempertahankan **struktur, layout, dan bentuk komponen persis seperti mockup**: hero header bergradien dengan foto, sheet putih membulat yang menumpuk di atas hero, kartu-kartu putih dengan aksen bar warna di tepi kiri, chip status berbentuk pil, kalender bulanan dengan dot status, kartu statistik bergradien, dan bottom navigation.

Yang berubah hanyalah **warna**. Seluruh warna kromatis mockup (biru royal, teal/mint, hijau, merah, emas, lavender, warna pada foto) diganti dengan palet baru:

| Peran baru | Hex | Diprioritaskan |
|---|---|---|
| Navy / biru gelap | `#1D2A6F` | Ya — warna merek utama |
| Orange | `#FF4F20` | Ya — warna aksi & status utama |
| Sky blue | `#34B7F1` | Pendukung — informasi & lokasi |
| Soft yellow | `#F7E1A0` | Pendukung — highlight lembut |

**Aturan dasar translasi warna:**

1. **Putih tetap putih.** Semua permukaan (kartu, sheet, latar konten, bottom nav) tetap `#FFFFFF`.
2. **Tidak ada warna di luar palet.** Hijau, merah, teal, emas, dan lavender mockup dihapus dan dipetakan ke 4 warna palet (lihat tabel pemetaan di Bab 3.4).
3. **Navy menggantikan hitam.** Teks utama memakai `#1D2A6F`, bukan `#000000`, sehingga seluruh layar terasa "berwarna" navy.
4. **Orange hanya untuk yang penting.** CTA utama, status Hadir, item aktif, dan bar aksen kartu. Karena kontrasnya terbatas (3,29:1 di atas putih), orange tidak pernah dipakai untuk teks paragraf kecil.
5. **Foto diberi perlakuan duotone navy** (grayscale + overlay navy) agar foto tidak memasukkan warna asing ke dalam UI.

---

## 2. Arsitektur Warna

### 2.1 Warna inti (palet PALETTE-3404D)

| Token | Hex | Peran dalam aplikasi |
|---|---|---|
| `navyPrimary` | `#1D2A6F` | Header/hero, banner, teks utama (ink), status Alpa, ikon default |
| `orangeAccent` | `#FF4F20` | CTA utama, status Hadir, link/tombol teks, bar aksen kartu kelas, item nav aktif |
| `skyInfo` | `#34B7F1` | Informasi & lokasi: validasi GPS, chip "Lab A"/"Full Day" (ikon), status Tidak Direkam |
| `yellowSoft` | `#F7E1A0` | Highlight lembut: status Libur, kartu Izin, banner pemberitahuan |
| `white` | `#FFFFFF` | Permukaan kartu, sheet, bottom nav, teks di atas navy/orange |

### 2.2 Warna turunan (harus dihitung dari palet, bukan warna baru)

| Token | Nilai | Rumus | Penggunaan |
|---|---|---|---|
| `navyTint` | `#EDEEF3` | navy 8% di atas putih | Latar tile ikon, chip durasi, field input, border/divider kartu |
| `navyTintStrong` | `#E8EAF1` | navy 10% di atas putih | Alternatif latar sekunder |
| `inkSecondary` | `#6A72A0` | navy 66% di atas putih | Teks sekunder/label (kontras 4,64:1 — lolos AA) |
| `inkDisabled` | `#A5AAC5` | navy 40% di atas putih | Teks/icon disabled, tanggal di luar bulan, dot border |
| `orangeTint` | `#FFEDE9` | orange 10% di atas putih | Tile ikon aksen (Presensi/Kehadiran), varian chip tint |
| `skyTint` | `#E7F6FD` | sky 12% di atas putih | Chip "Lab A", chip "Full Day" |
| `yellowTint` | `#FCF3D9` | yellow 40% di atas putih | Sel kalender Libur, kartu Izin |
| `navyDark` | `#162053` | navy 75% di atas hitam | Ujung gradient navy |
| `orangeDark` | `#E0461C` | orange 88% di atas hitam | Ujung gradient orange, state pressed tombol utama |
| `navyLight` | `#3D4883` | putih 14% di atas navy | Ujung atas kartu GPS (navy terang di atas navy) |

### 2.3 Gradient

| Token | Definisi | Penggunaan |
|---|---|---|
| `heroGradient` | 180deg, `#1D2A6F` → `#162053` | Hero Beranda, header periode kalender, banner grafik |
| `orangeGradient` | 135deg, `#FF4F20` → `#E0461C` | Kartu statistik Hadir, tombol CTA utama (opsional) |
| `gpsGradient` | 180deg, `#3D4883` → `#1D2A6F` | Kartu Lokasi Praktikum di layar Lab |
| `navyCardGradient` | 135deg, `#1D2A6F` → `#162053` | Kartu statistik Alpa |

### 2.4 Pemetaan warna mockup → palet baru

| Elemen pada mockup | Warna lama (kira-kira) | Warna baru |
|---|---|---|
| Hero header Beranda (gradien biru royal + foto patung) | Biru royal | `heroGradient` + foto duotone navy |
| Pill "Presensi" di hero | Putih transparan | Tetap putih transparan untuk aksi sekunder; CTA utama jadi solid `#FF4F20` |
| Ikon centang "Tidak ada presensi tertunda" | Teal/hijau | `#FF4F20` (orange = status positif) |
| Chip "Present" / "Full Day" (mint) | Hijau mint | Chip "Present": solid `#FF4F20` teks putih; chip "Full Day": bg `#E7F6FD` teks navy, ikon `#34B7F1` |
| Bar aksen kiri kartu kelas | Kuning mustard | `#FF4F20` |
| Link aksi ("Mark all present", "Add note") | Hijau/teal | `#FF4F20` untuk aksi, `#6A72A0` untuk aksi sekunder |
| Header banner kalender (foto malam gelap) | Navy foto | `heroGradient` solid |
| Dot kalender: Present / Absent / Holiday / Not Taken | Hijau / merah / navy tua / teal | Hadir `#FF4F20` / Alpa `#1D2A6F` / Libur `#F7E1A0` / Tidak Direkam `#34B7F1` |
| Banner "Graphical View" + pie chart | Biru gelap foto; irisan teal-merah-navy-teal | Banner `heroGradient`; irisan 85% `#FF4F20`, 9% `#1D2A6F`, 4% `#F7E1A0`, 2% `#34B7F1` |
| Header Lab (biru navy) | Navy biru | `#1D2A6F` (token navyPrimary) |
| Kartu GPS (biru sedikit terang) | Biru sedang | `gpsGradient`, teks status `#34B7F1` |
| Kartu statistik emas (Hadir/Izin/Alpa) | Gradasi gold | Hadir: `orangeGradient`; Izin: `#FCF3D9`; Alpa: `navyCardGradient` |
| Tile ikon lavender (quick action) | Lavender muda | `#EDEEF3` + ikon navy; tile aksen "Kehadiran": `#FFEDE9` + ikon orange |
| Chip "Lab A" | Lavender pil | bg `#E7F6FD` + teks navy |
| Bottom nav aktif (biru / emas) | Biru atau emas | `#FF4F20`; item nonaktif `#A5AAC5` |

### 2.5 Warna semantik status kehadiran

| Status | Label UI | Warna | Penerapan |
|---|---|---|---|
| Hadir | Present / Hadir | `#FF4F20` | Dot kalender, chip, irisan pie 85%, kartu statistik |
| Alpa | Absent / Alpa | `#1D2A6F` | Dot kalender, irisan pie 9%, kartu statistik |
| Libur | Holiday / Libur | `#F7E1A0` | Dot kalender (diberi outline `#A5AAC5`), sel kalender bg `#FCF3D9`, irisan pie 4% |
| Izin | Leave / Izin | `#FCF3D9` + teks navy | Kartu statistik Izin (tidak ada di legend kalender mockup) |
| Tidak direkam | Not Taken | `#34B7F1` | Dot kalender, irisan pie 2% |

### 2.6 Proporsi warna per layar (target ± )

- `#FFFFFF` 60% — permukaan, sheet, nav
- `#1D2A6F` 25% — header, teks, banner, status Alpa
- `#FF4F20` 10% — CTA, status Hadir, aksen
- `#34B7F1` + `#F7E1A0` + turunannya 5% — info, highlight

---

## 3. Tipografi

| Properti | Nilai |
|---|---|
| Keluarga huruf | Poppins (heading & angka) + Roboto (body) — fallback: system sans-serif |
| Gaya ikon teks | Tanpa huruf kapital semua; Title Case untuk judul |

| Gaya | Ukuran / Baris | Bobot | Warna |
|---|---|---|---|
| `displayNumber` (angka statistik, "85%") | 28sp / 34sp | Bold | Putih di atas gradient; navy di atas tint |
| `h1` (judul layar: "Presensi Kampus", tanggal) | 24sp / 30sp (hero) atau 18sp / 24sp (app bar) | SemiBold | Putih di hero; navy di app bar |
| `sectionTitle` ("Ringkasan Kehadiran", "Classes") | 16sp / 22sp | SemiBold | navyPrimary |
| `cardTitle` (nama kelas, "PPK — Sprint 4") | 15sp / 20sp | SemiBold | navyPrimary |
| `body` (subjudul kartu, deskripsi) | 13sp / 18sp | Regular | inkSecondary |
| `meta` (jam, ruang, durasi) | 12sp / 16sp | Regular / Medium | inkSecondary atau navyPrimary |
| `chipLabel` | 11–12sp / 14sp | Bold (wajib di chip solid orange) | sesuai chip |
| `navLabel` | 11sp / 14sp | Medium | orangeAccent aktif; inkDisabled nonaktif |

---

## 4. Spasi, Bentuk, dan Elevation

| Token | Nilai | Penggunaan |
|---|---|---|
| `space.unit` | 4dp | Basis grid |
| `space.screen` | 16dp | Margin horizontal layar |
| `space.cardPad` | 16dp | Padding dalam kartu |
| `space.itemGap` | 12dp | Jarak antar item list/kartu |
| `radius.sheet` | 24dp (atas) | Sheet putih yang menumpuk hero |
| `radius.card` | 16dp | Kartu besar (jadwal, GPS, statistik ringkasan) |
| `radius.cardSm` | 12–14dp | Kartu kelas, tile ikon, stat card |
| `radius.pill` | 999dp | Chip, CTA pil, search bar |
| `elevation.card` | 0dp + border 1dp `#EDEEF3` | Gaya flat bersih seperti mockup |
| `elevation.fab/nav` | 8dp / 3dp | Bottom nav boleh 0dp dengan divider `#EDEEF3` |
| `touchTarget` | min 48x48dp | Semua elemen interaktif |

---

## 5. Ikon dan Imagery

| Properti | Nilai |
|---|---|
| Set ikon | Material Symbols Rounded (outline), weight 400 |
| Ukuran | 24dp (nav/toolbar), 20–22dp (inline), 28dp (header lab) |
| Warna ikon | navyPrimary (default), putih (di atas navy/orange), orangeAccent (aksi & tile aksen), inkDisabled (nonaktif) |
| Foto hero (patung) | Grayscale, lalu overlay `#1D2A6F` opacity 65–75% (duotone navy); posisi kanan hero, opacity final ±30% di balik gradien |
| Foto banner kalender | Diganti `heroGradient` solid — tanpa foto |
| Ilustrasi empty state | Garis geometris navy + aksen orange, tanpa warna lain |

---

## 6. Spesifikasi Layar

### 6.1 Layar 1 — Beranda (Home)

```
+------------------------------------------+
| (avatar) [ Search............ ] (ic)(ic) |  <- hero navyGradient
|                                          |
| Presensi Kampus                          |
| Semester Ganjil 2026/2027                |
| (  Presensi  )           <- pill orange  |
|                                          |
|  (o)    (o)    (o)    (o)                |
| Presensi Riwayat Rekap  Lainnya          |
+------------------------------------------+
+------------------------------------------+
| [ic] Jadwal presensi hari ini         >  |
|      Kelas: Linear Algebra               |
|      08:30 - 09:20                       |
+------------------------------------------+
+------------------------------------------+
| (check) Tidak ada presensi tertunda      |
+------------------------------------------+
| Beranda  Jadwal  Presensi  Rekap  Profil |  <- bottom nav
+------------------------------------------+
```

**Hero (navyGradient, tinggi ±300dp, status bar transparan ikon putih):**

- Toolbar: avatar 40dp dengan ring putih 1.5dp (kiri); search pill h40dp radius 20dp bg putih 24%, teks placeholder "Search" putih 80%; 2 ikon aksi putih 24dp (kanan).
- Judul "Presensi Kampus" — `h1` 24sp SemiBold putih.
- Subjudul "Semester Ganjil 2026/2027" — 14sp Regular putih 80%.
- CTA pill "Presensi": bg `#FF4F20`, teks putih 14sp Medium, h36dp, padding horizontal 24dp, radius pil.
- 4 shortcut lingkaran 56dp: border putih 1.5dp, ikon putih 24dp, label 12sp putih — Presensi, Riwayat, Rekap, Lainnya.
- Foto patung duotone navy di sisi kanan hero (Bab 5).

**Sheet putih (radius atas 24dp, overlap -24dp ke hero):**

- Kartu "Jadwal presensi hari ini": bg putih, border 1dp `#EDEEF3`, radius 16dp, padding 16dp. Tile ikon 40dp bg `#FFEDE9` radius 12dp, ikon clipboard-check `#FF4F20`. Judul 14sp SemiBold navy; "Kelas: Linear Algebra" 13sp `#6A72A0`; "08:30 – 09:20" 13sp SemiBold navy; chevron `#A5AAC5` 24dp.
- Kartu status "Tidak ada presensi tertunda": struktur sama; ikon lingkaran centang `#FF4F20` 24dp; teks 14sp `#6A72A0`.
- Bottom nav putih h64dp: 5 item — Beranda (aktif: ikon+label `#FF4F20`, pil indikator `#FFEDE9` di belakang ikon), Jadwal, Presensi, Rekap, Profil (nonaktif `#A5AAC5`).

### 6.2 Layar 2 — Detail Hari (17 Oktober 2026)

```
+------------------------------------------+
| Saturday                    [Full Day] X |
| 17 October 2026                          |
| All 4 classes marked   Mark all present :|
|                                          |
| Academic              + Add to this day  |
| No exams or assignments on this day.     |
|                                          |
| Classes                                  |
| 08:30 | [ Linear Algebra   (Present) ]   |
| 09:20 | [ Room B204                    ] |
| 50min | Add note | Edit time for this day|
|  ... (4 kartu kelas) ...                 |
+------------------------------------------+
```

- Header: "Saturday" 12sp `#6A72A0`; "17 October 2026" 18sp Bold navy; chip "Full Day" bg `#E7F6FD` teks navy 12sp Medium + ikon check `#34B7F1`; tombol close `#6A72A0`.
- Baris status: "All 4 classes marked" 14sp SemiBold navy; aksi "Mark all present" 13sp Medium `#FF4F20`; menu kebab navy.
- Section "Academic" 16sp SemiBold navy + link "+ Add to this day" 13sp `#FF4F20`; konten "No exams or assignments on this day." 13sp `#6A72A0`.
- Section "Classes" — tiap item adalah grid: **kolom waktu kiri 56dp** (jam mulai 15sp Bold navy; jam selesai + AM/PM 11sp `#6A72A0`; chip durasi bg `#EDEEF3` radius 6dp teks 10sp `#6A72A0`) dan **kartu kelas di kanan**.
- Kartu kelas: bg putih, border 1dp `#EDEEF3`, radius 12dp, **bar aksen kiri 4dp `#FF4F20`**. Nama mata kuliah 15sp SemiBold navy; ruang 12sp `#6A72A0` + ikon lokasi 14dp; chip "Present" bg `#FF4F20` teks putih 11sp **Bold** + ikon check putih 12dp, radius pil. Baris aksi bawah: "Add note" dan "Edit time for this day" 12sp `#6A72A0` dengan ikon 14dp, dipisah garis `#EDEEF3`.
- Data contoh (dari mockup): Linear Algebra — Room B204 — 08:30/09:20 AM — 50 min; Organic Chemistry — Room Lab 3 — 09:30/11:00 AM — 90 min; Microeconomics — Room Hall C — 01:00/02:00 PM — 60 min; Cognitive Psychology — Room A112 — 03:00/04:00 PM — 60 min. Semua berstatus Present.

### 6.3 Layar 3 — Rekap Kalender Kehadiran

```
+------------------------------------------+
| (=)  Attendance              (home)  (:) |
| +--------------------------------------+ |
| | Oktober 2026 v        Ganjil 2026/27 | |  <- kartu navyGradient
| +--------------------------------------+ |
| SUN MON TUE WED THU FRI SAT              |
|  ..  angka + dot status per sel  ..      |
| (o)Present (o)Absent (o)Holiday (o)Not   |
| [28-Apr-2017 v]  [28-Apr-2018 v]         |
| Attendance History                       |
| Total Class Days: 25    Days Absent: 3   |
| Days Attended: 22       Holidays: 6      |
| Attendance Not Taken: 2 Days             |
| +--------------------------------------+ |
| | Graphical View Of Attendance History | |  <- banner navy
| |   [donut 85%]   o Present            | |
| |                 o Absent             | |
| +--------------------------------------+ |
+------------------------------------------+
```

- App bar putih: hamburger navy, judul "Attendance" 18sp SemiBold navy, ikon home + kebab.
- Kartu periode: bg `heroGradient` radius 14dp padding 16dp; "Oktober 2026" 18sp Bold putih + ikon caret; sub "Ganjil 2026/2027" 11sp putih 70%. (Mockup memakai "19th March 2017"; implementasi mengikuti periode berjalan Ganjil 2026/2027.)
- Grid kalender: header hari 11sp SemiBold `#6A72A0`; sel 44dp, angka 14sp navy. Status per sel:
  - Hadir: dot 6dp `#FF4F20` di bawah angka.
  - Alpa: dot 6dp `#1D2A6F`.
  - Libur: dot 6dp `#F7E1A0` dengan outline 1dp `#A5AAC5` (agar terlihat di putih).
  - Tidak direkam: dot 6dp `#34B7F1`.
  - Hari ini: angka di lingkaran outline 2dp `#FF4F20`, teks Bold `#FF4F20`.
  - Tanggal di luar bulan: `#A5AAC5`, tanpa dot.
- Legend: 4 item horizontal, dot 8dp warna semantik + label 12sp `#6A72A0` — Present, Absent, Holiday, Not Taken (istilah ID: Hadir, Alpa, Libur, Tidak Direkam).
- Rentang tanggal: 2 field bg `#EDEEF3` radius 8dp h36dp, ikon kalendar navy, teks 12sp navy.
- "Attendance History" 16sp SemiBold navy; daftar statistik: label 13sp `#6A72A0` kiri, nilai 13sp Bold kanan — Total Class Days: 25 (navy), Days Attended: 22 (`#FF4F20`), Days Absent: 3 (`#1D2A6F`), Holidays: 6 (navy), Attendance Not Taken: 2 Days (`#34B7F1`).
- Banner grafik: bg `heroGradient` radius 16dp padding 16dp. Judul 14sp SemiBold putih. Donut 120dp: Hadir 85% `#FF4F20`, Alpa 9% `#1D2A6F`, Libur 4% `#F7E1A0`, Tidak Direkam 2% `#34B7F1`; pemisah antar irisan garis 2dp warna banner; label persen kecil (9%, 4%, 2%) putih 10sp dengan garis penunjuk. Pusat donut: "85%" 24sp Bold putih + "Hadir" 11sp putih 70%. Legend kanan: dot 8dp + label 12sp putih.

### 6.4 Layar 4 — Lab Informatika (Universitas Diponegoro)

```
+------------------------------------------+
| (flask) Lab Informatika   [Kehadiran](av)|
|         Universitas Diponegoro           |
|  Jadwal | Praktikum | Presensi | Menu    |
| +--------------------------------------+ |
| | (pin) Lokasi Praktikum               | |  <- gpsGradient
| |       ! Validasi lokasi GPS          | |
| +--------------------------------------+ |
+------------------------------------------+
+------------------------------------------+
| [Izin] [Kehadiran] [Riwayat] [Peta Lab]  |
| [Aktivitas][Detail Sesi][Notifikasi][Profil] |
| Ringkasan Kehadiran                      |
| Semester 5 (Ganjil 2026/2027)            |
| +--------+ +--------+ +--------+         |
| | 10     | | 1      | | 0      |         |
| | Hadir  | | Izin   | | Alpa   |         |
| +--------+ +--------+ +--------+         |
| Praktikum Berikutnya                     |
| [</>] PPK - Sprint 4                  >  |
|       Pengembangan aplikasi mobile       |
|       Senin, 09.40 - 11.20  [Lab A]      |
| Beranda   Jadwal   Riwayat   Akun        |
+------------------------------------------+
```

- Header `#1D2A6F` solid (status bar navy): ikon erlenmeyer putih 28dp; "Lab Informatika" 16sp Bold putih; "Universitas Diponegoro" 11sp putih 70%. Kanan: chip outline putih 1dp "Kehadiran" teks putih 12sp + ikon kalendar; avatar 36dp ring putih.
- Baris navigasi sekunder di dalam header: 4 item ikon putih 22dp + label 11sp putih — Jadwal, Praktikum, Presensi, Menu; pemisah vertikal garis putih 12%.
- Kartu GPS: bg `gpsGradient` radius 14dp margin 16dp: lingkaran 44dp border putih 1.5dp dengan ikon pin putih; "Lokasi Praktikum" 14sp SemiBold putih; baris status: ikon peringatan 14dp + "Validasi lokasi GPS" 12sp `#34B7F1` (kontras 5,70:1 di atas navy — lolos AA). State sukses: ikon centang + "Lokasi terverifikasi" tetap `#34B7F1`.
- Sheet putih radius atas 24dp.
- Grid quick action 2x4: tile 56dp radius 14dp bg `#EDEEF3`, ikon navy 24dp, label 11sp `#6A72A0` — Izin, Kehadiran, Riwayat, Peta Lab, Aktivitas, Detail Sesi, Notifikasi, Profil. Tile aksen "Kehadiran": bg `#FFEDE9`, ikon `#FF4F20`.
- "Ringkasan Kehadiran" 16sp SemiBold navy; "Semester 5 (Ganjil 2026/2027)" 12sp `#6A72A0`.
- 3 StatCard radius 14dp h72dp:
  - **Hadir**: bg `orangeGradient`; angka "10" 28sp Bold putih; label "Hadir" 12sp putih; ikon dokumen-check putih.
  - **Izin**: bg `#FCF3D9`; angka "1" 28sp Bold navy; label "Izin" 12sp `#6A72A0`; ikon jam navy.
  - **Alpa**: bg `navyCardGradient`; angka "0" 28sp Bold putih; label "Alpa" 12sp putih 80%; ikon silang putih.
- "Praktikum Berikutnya" 16sp SemiBold navy. Kartu: bg putih border 1dp `#EDEEF3` radius 14dp: tile 44dp bg `#EDEEF3` radius 12dp ikon `</>` navy; "PPK — Sprint 4" 15sp SemiBold navy; "Pengembangan aplikasi mobile" 12sp `#6A72A0`; baris meta: ikon kalendar 14dp + "Senin, 09.40 – 11.20" 12sp navy; chip "Lab A" bg `#E7F6FD` teks navy 11sp Medium radius pil; chevron `#A5AAC5`.
- Bottom nav putih 4 item: Beranda aktif `#FF4F20`, Jadwal, Riwayat, Akun nonaktif `#A5AAC5`.

---

## 7. Komponen Inti

### 7.1 Tombol

| Varian | Spec | State |
|---|---|---|
| `ButtonPrimary` | bg `#FF4F20`, teks putih 14sp Medium, h48dp (full) / h36dp (pill), radius 12dp / pil | pressed: `#E0461C`; disabled: bg `#EDEEF3` teks `#A5AAC5` |
| `ButtonSecondary` | bg `#EDEEF3`, teks navy 14sp Medium | pressed: `#E8EAF1` |
| `ButtonOnHero` | bg putih 24%, teks putih, border putih 40% 1dp | untuk aksi sekunder di hero |
| `TextLink` | teks 13sp Medium `#FF4F20` | "Mark all present", "+ Add to this day" |

### 7.2 Chip

| Varian | Background | Teks / ikon |
|---|---|---|
| Chip Present/Hadir | `#FF4F20` | putih 11sp Bold + ikon check putih |
| Chip Full Day | `#E7F6FD` | navy 12sp Medium + ikon check `#34B7F1` |
| Chip lokasi (Lab A) | `#E7F6FD` | navy 11sp Medium |
| Chip periode (Kehadiran) | transparan, outline putih 1dp | putih 12sp |
| Chip durasi (50 min) | `#EDEEF3` | `#6A72A0` 10sp |
| Chip tint Hadir (alternatif aksesibel) | `#FFEDE9` | navy 11sp Bold + ikon `#E0461C` |

### 7.3 Kartu

- `Card` — bg putih, border 1dp `#EDEEF3`, radius 16dp, padding 16dp.
- `CardAccent` (kartu kelas) — sama + bar kiri 4dp `#FF4F20`, radius 12dp.
- `StatCard` — radius 14dp, h72dp, 3 varian warna (Bab 6.4).
- `GpsCard` — `gpsGradient`, radius 14dp.
- `BannerChart` — `heroGradient`, radius 16dp.

### 7.4 Sel Kalender (`CalendarCell`)

| State | Tampilan |
|---|---|
| Default | angka 14sp navy |
| Hadir | default + dot 6dp `#FF4F20` |
| Alpa | default + dot 6dp `#1D2A6F` |
| Libur | dot 6dp `#F7E1A0` + outline 1dp `#A5AAC5` |
| Tidak direkam | default + dot 6dp `#34B7F1` |
| Hari ini | angka dalam lingkaran outline 2dp `#FF4F20`, Bold |
| Di luar bulan | angka `#A5AAC5`, tanpa dot |
| Dipilih | bg `#EDEEF3` radius penuh |

### 7.5 Bottom Navigation

- Container putih h64dp + divider atas 1dp `#EDEEF3`.
- Item aktif: ikon 24dp + label 11sp `#FF4F20`; indikator pil `#FFEDE9` 48x28dp di belakang ikon.
- Item nonaktif: `#A5AAC5`.

### 7.6 Komponen lain

- `QuickActionTile` — 56dp, radius 14dp, bg `#EDEEF3`, ikon navy; varian aksen bg `#FFEDE9` ikon orange.
- `SearchFieldOnHero` — h40dp radius 20dp bg putih 24%, ikon kaca pembesar putih, placeholder putih 80%.
- `EmptyState` — ikon 24dp `#A5AAC5` + teks 14sp `#6A72A0`; varian positif ("Tidak ada presensi tertunda") ikon centang `#FF4F20`.
- `DonutChart` — 120dp, 4 irisan warna semantik (2.5), pemisah 2dp warna banner, teks pusat `displayNumber` putih.
- `LegendItem` — dot 8dp + label 12sp `#6A72A0` (di banner: label putih).

---

## 8. Aksesibilitas

Rasio kontras dihitung mengikuti WCAG 2.1:

| Kombinasi | Rasio | Kepatuhan | Aturan pakai |
|---|---|---|---|
| Putih di atas navy `#1D2A6F` | 13,02:1 | AAA | Bebas — semua teks di hero, header, banner |
| Navy di atas putih | 13,02:1 | AAA | Bebas — teks utama |
| Navy di atas `#FCF3D9` (kartu Izin) | 11,76:1 | AAA | Bebas |
| Navy di atas `#E7F6FD` (chip sky) | 11,78:1 | AAA | Bebas |
| Navy di atas `#FFEDE9` | 11,50:1 | AAA | Bebas |
| Navy di atas `#EDEEF3` | 11,24:1 | AAA | Bebas |
| Navy di atas `#F7E1A0` | 10,06:1 | AAA | Bebas |
| `#34B7F1` di atas navy | 5,70:1 | AA | Teks status GPS 12sp — aman |
| `#6A72A0` di atas putih | 4,64:1 | AA | Teks sekunder 13sp — aman |
| Putih di atas `#FF4F20` | 3,29:1 | Hanya AA Large / non-teks | Wajib Bold dan ≥14sp (angka StatCard, judul tombol, chip label); dilarang untuk teks kecil reguler |
| Putih di atas `#E0461C` | 4,15:1 | Mendekati AA | Alternatif teks kecil di atas orange gelap; tetap gunakan ≥14sp Bold |
| `#A5AAC5` di atas putih | 2,29:1 | Hanya untuk disabled | Dipakai hanya bila elemen memang non-aktif |

**Aturan aksesibilitas tambahan:**

1. Status kehadiran tidak boleh mengandalkan warna saja — dot selalu dipasangkan dengan label di legend, chip memakai ikon (check/silang/jam).
2. Target sentuh minimal 48x48dp.
3. Semua chip dan dot diberi `contentDescription` semantik ("Hadir", "Alpa", dst.).

---

## 9. Design Tokens Android

### 9.1 Jetpack Compose

```kotlin
val NavyPrimary   = Color(0xFF1D2A6F)
val NavyDark      = Color(0xFF162053)
val NavyLight     = Color(0xFF3D4883)
val OrangeAccent  = Color(0xFFFF4F20)
val OrangeDark    = Color(0xFFE0461C)
val SkyInfo       = Color(0xFF34B7F1)
val YellowSoft    = Color(0xFFF7E1A0)

val NavyTint      = Color(0xFFEDEEF3)   // navy 8% di atas putih
val NavyTintStrong= Color(0xFFE8EAF1)   // navy 10%
val InkSecondary  = Color(0xFF6A72A0)   // navy 66% (AA di putih)
val InkDisabled   = Color(0xFFA5AAC5)   // navy 40%
val OrangeTint    = Color(0xFFFFEDE9)   // orange 10%
val SkyTint       = Color(0xFFE7F6FD)   // sky 12%
val YellowTint    = Color(0xFFFCF3D9)   // yellow 40%
val White         = Color(0xFFFFFFFF)

val HeroGradient   = Brush.verticalGradient(listOf(NavyPrimary, NavyDark))
val OrangeGradient = Brush.linearGradient(listOf(OrangeAccent, OrangeDark))
val GpsGradient    = Brush.verticalGradient(listOf(NavyLight, NavyPrimary))
```

### 9.2 `colors.xml`

```xml
<color name="navy_primary">#1D2A6F</color>
<color name="navy_dark">#162053</color>
<color name="navy_light">#3D4883</color>
<color name="orange_accent">#FF4F20</color>
<color name="orange_dark">#E0461C</color>
<color name="sky_info">#34B7F1</color>
<color name="yellow_soft">#F7E1A0</color>
<color name="navy_tint">#EDEEF3</color>
<color name="navy_tint_strong">#E8EAF1</color>
<color name="ink_secondary">#6A72A0</color>
<color name="ink_disabled">#A5AAC5</color>
<color name="orange_tint">#FFEDE9</color>
<color name="sky_tint">#E7F6FD</color>
<color name="yellow_tint">#FCF3D9</color>
<color name="white">#FFFFFF</color>
```

### 9.3 Dimensi

```kotlin
val SpaceScreen = 16.dp      // margin layar
val SpaceCardPad = 16.dp     // padding kartu
val SpaceItemGap = 12.dp     // jarak antar item
val RadiusSheet = 24.dp      // radius atas sheet
val RadiusCard = 16.dp       // kartu besar
val RadiusCardSm = 12.dp     // kartu kelas / tile
val RadiusPill = 999.dp      // chip & CTA pil
val TouchTarget = 48.dp      // minimum target sentuh
```

---

## 10. Prinsip Penggunaan (Do & Don't)

**Do**

- Gunakan navy sebagai "tinta" seluruh teks dan permukaan gelap; putih sebagai napas utama layout.
- Gunakan orange hanya untuk satu fokus aksi per layar (CTA "Presensi", chip Present, item nav aktif, bar aksen).
- Gunakan sky untuk semua hal "lokasi & informasi" (GPS, Lab A, Full Day, Not Taken) agar maknanya konsisten.
- Gunakan kuning muda hanya sebagai latar lembut (Libur, Izin, banner pemberitahuan), bukan sebagai warna teks.
- Beri foto overlay duotone navy sebelum dipakai di hero/banner.

**Don't**

- Jangan memakai hitam murni `#000000` untuk teks; gunakan navy.
- Jangan memakai hijau atau merah — semantik lama sudah dipetakan ke orange (Hadir) dan navy (Alpa).
- Jangan menaruh teks kecil reguler di atas orange polos (kontras 3,29:1); jika perlu, pakai teks Bold ≥14sp atau varian tint.
- Jangan memakai orange untuk dua elemen yang bersaing perhatian dalam satu layar.
- Jangan menambahkan warna baru di luar palet dan turunannya, termasuk warna bawaan komponen pihak ketiga — selalu override ke token Bab 9.
