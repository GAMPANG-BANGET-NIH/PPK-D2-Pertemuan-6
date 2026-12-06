# Software Requirements Specification (SRS) FIX — Aplikasi Presensi Praktikum

**Proyek:** Aplikasi Pencatatan Kehadiran, Manajemen Laboratorium & Pembayaran Denda Praktikum (Mobile)  
**Mata Kuliah:** Praktikum Pengembangan Perangkat Lunak / Pemrograman Perangkat Komputer (PPK)  
**Versi Dokumen:** 2.0 — **SRS FIX (Single Source of Truth, Konsolidasi Sprint 1 s/d Sprint 4)**  
**Status:** **FINAL — Dokumen Acuan Eksekusi Perbaikan (Menggantikan draft & kontrak tersebar di `docs/PRD.md`)**  
**Tim Eksekusi Final (2 Orang):** **Moses** & **Dewa**  
**Platform:** React Native (`0.86.3`), Expo (`SDK 57`), Expo Router, TypeScript (`~6.0.3`), Firebase (`Auth`, `Cloud Firestore`, `Cloud Functions v2`), Midtrans Snap Sandbox  

---

## 1. Ringkasan Audit & Perbandingan (SRS Kelompok 11 vs PRD Kita vs Codebase Aktual)

Dokumen ini disusun setelah melakukan audit menyeluruh terhadap tiga sumber:
1. **SRS Referensi Kelompok 11** (`SRS.md`) — sebagai tolok ukur kerapian perencanaan, kejelasan spesifikasi, dan kelengkapan skenario demo.
2. **Dokumen PRD & Pembagian Lama Kita** (`docs/PRD.md` & `docs/PEMBAGIAN.md`).
3. **Kondisi Codebase Aktual** (`src/`, `functions/`, `firestore.rules`, `app.json`, `scripts/`, serta hasil `tsc`, `eslint`, `test:unit`, dan `test:payment`).

### 1.1 Mengapa Perencanaan Sebelumnya Kacau (Root Cause Analysis)

1. **PRD tidak pernah dikonsolidasi ulang antar sprint:** Bagian atas `docs/PRD.md` masih menyebut *"Sprint 2 adalah sprint aktif"*, Sprint 3 & Sprint 4 masih berstatus *"Draft untuk persetujuan"*, dan penomoran SRS tidak seragam (Sprint 1 tanpa kode, Sprint 2 bernomor `1–8`, Sprint 3 `SRS-01..07`, Sprint 4 `SRS-08..13`).
2. **Fitur hasil audit demo dikerjakan tanpa memperbarui PRD:** Alur registrasi publik + verifikasi akun Aslab (`registrationRequests`), scoping Aslab per mata kuliah (`users.aslabCourses`), agregat denda harian (`laboratories/{labId}/fineDaily/{day}`), serta detail kontrak Midtrans Snap (`expiresAt`, `paidAt`, `activeOrderId`, `paymentLock`) sudah ada di kode, tetapi **tidak tertulis** di `docs/PRD.md` — bahkan PRD Sprint 2 masih menulis *"Layar registrasi publik tidak dibuat"*.
3. **Rotasi pemilik modul antar 4 orang menyisakan rute ganda & dead code berbahaya:** Pergantian pemilik fitur tiap sprint membuat rute lama Sprint 2–3 (`pindah-kelas.tsx`, `laboratorium.tsx`) masih aktif di `_layout.tsx` untuk Asprak, padahal `firestore.rules` Sprint 4 sudah melarang Asprak melakukan aksi tersebut.
4. **Tidak ada penyatuan Design System lintas modul:** `DESIGN.md` & `src/constants/design.ts` menetapkan palet Navy (`#1D2A6F`) + Orange (`#FF4F20`) + Sky (`#34B7F1`) + Soft Yellow (`#F7E1A0`), namun `presensi-ui.tsx`, `maps.tsx`, `presensi-lokasi.tsx`, `aslab-lab.tsx`, dan `izin.tsx` masih memakai campuran warna lama (`#1E53A9`, `#1D4ED8`, hijau/merah hard-coded).

### 1.2 Tabel Perbandingan: SRS Kelompok 11 vs PRD Kita vs Codebase Aktual

| Aspek | SRS Referensi (Kelompok 11) | PRD Kita (`docs/PRD.md`) | Codebase Aktual Kita | Keputusan di SRS FIX |
|---|---|---|---|---|
| **Struktur Dokumen** | Rapi per sprint: Overview, Stack, Tabel SRS, User Stories + AC, Pemetaan File 1-to-1, Skenario Demo & Defensif | Panjang, banyak catatan draft, kontrak Sprint 2–4 saling bertabrakan dan tertinggal dari kode | Banyak fitur tambahan tanpa kontrak tertulis di PRD | Konsolidasi 1 dokumen terpadu `SRS-F01` s/d `SRS-F20` + pemetaan file 1-to-1 |
| **Jumlah & Stabilitas Tim** | 2 orang konsisten per sprint, pembagian tegas | 4 orang dengan rotasi PM & ownership tiap sprint | File duplikat & konflik gaya kode antar developer | Fiksasi eksekusi **2 orang saja (Moses & Dewa)** dengan batas file 100% eksklusif |
| **Autentikasi & Registrasi** | Register/login bebas pilih peran (Asisten/Praktikan) di Firebase Auth | Sprint 2 melarang register; tidak pernah diperbarui saat fitur daftar ditambahkan | Ada registrasi publik (`/daftar`) → antrean verifikasi Aslab (`/aslab-verifikasi`) → pembuatan profil aman via Cloud Function | **Pertahankan alur verifikasi Aslab kita** (lebih aman!) dan dokumentasikan penuh |
| **Manajemen Lab & Bulk Insert (Aslab)** | CRUD lab + tombol ambil koordinat GPS, 3 bulk insert CSV terpisah + review scrollable + pindah praktikan | Sesuai PRD Sprint 4 SRS-08 + catatan audit demo (single insert pakai email + konfirmasi nama/kelas) | Sudah ada 3 bulk insert & pindah lab, **TAPI**: belum ada tombol ambil GPS di form lab; single insert email langsung simpan tanpa layar konfirmasi; bulk CSV masih wajib `uid` | **Perbaiki**: tambah ambil koordinat GPS di form lab, konfirmasi nama/kelas di single insert, dukung `email` & "Terima Semua Valid" di bulk insert |
| **Dashboard Aslab** | Total lab & praktikan, status kegiatan, jadwal berlangsung & mendatang, riwayat kegiatan, keuangan denda filter hari/minggu/bulan | Sama (SRS-09), agregat privasi tanpa data pribadi | Sudah pakai `fineDaily` + filter hari/minggu/bulan, tetapi belum menampilkan daftar jadwal mingguan (`schedules`) & lokasi lengkap | **Lengkapi** tampilan lokasi/waktu & jadwal mendatang dari Firestore |
| **Pengelolaan Sesi Asprak** | Asprak fokus buka/tutup sesi, pantau rekap, review izin; tidak boleh ubah lab/distribusi | Sama (SRS-10), plus kalender praktikan dengan `asprakName` | `asprak-sesi.tsx` & `rekap-kehadiran.tsx` bagus, **TAPI** rute legacy `/pindah-kelas` & `/laboratorium` masih terbuka di `_layout.tsx` dan `izin-review.tsx` belum filter per lab Asprak | **Hapus** rute legacy Asprak (`/pindah-kelas`, `/laboratorium`) dan **filter** review izin sesuai penugasan Asprak |
| **AI Klasifikasi Izin** | `model-edom` on-device (info pendukung, bukan penentu keputusan) | `model-edom` on-device (`sentiment.js` + `model-edom.json`), `label: null` ≠ `netral` | Sudah berjalan akurat di `src/services/ai.ts` & `src/services/izin.ts` | **Pertahankan**, rapikan 2 warning ESLint & 3 failing test di `izin-review` |
| **Geolocation & Presensi Khusus** | Halaman presensi khusus, Haversine, radius dari Firestore, validasi anti-duplikat (client + rules) | Halaman khusus `/presensi-lokasi`, validasi **Cloud Function atomik `recordAttendance`** (anti-bypass) | Sudah sangat baik (`presensi-lokasi.tsx`, `lokasi.ts`, `functions/src/attendance.ts`), ada 8 file edit lokal belum merge + fungsi legacy `markAttendance` masih tersisa | **Pertahankan backend atomik**, bersihkan `markAttendance` lama, selesaikan integrasi branch Moses |
| **Peta Interaktif (Maps)** | **Leaflet + OpenStreetMap** (`react-native-webview` / `iframe` Web) — **tanpa API key berbayar**, tampil untuk semua pengguna | `react-native-maps` + `Circle`, untuk semua pengguna (`Sebagai pengguna`) | Pakai `react-native-maps` **TANPA Google Maps API key di `app.json`** (berisiko blank/crash di Android!), Web hanya daftar teks, dan rute `/maps` **hanya boleh dibuka `praktikan`** | **KRITIS — Perbaiki:** migrasi ke **Leaflet + OpenStreetMap** (atau pasang Google Maps API key resmi), dan buka akses `/maps` untuk **Praktikan, Asprak, & Aslab** |
| **Payment Gateway & Denda** | **Xendit Invoice API v2 (Test Mode)** lewat server Express terpisah (`server/`) | **Midtrans Snap Sandbox** lewat Firebase Cloud Functions v2 | **Midtrans Snap Sandbox** sudah dibangun sangat solid (32/32 tes lulus!), **TAPI** masih ada file build sisa `functions/lib/xendit.js`, `checkPaymentStatus` belum bisa rekonsiliasi via API jika webhook tertunda, belum terdeploy + webhook URL cloud | **Tetap Midtrans Snap Sandbox** (sesuai arahan!), hapus sisa `xendit.js`, lengkapi rekonsiliasi backend & konfigurasi Dashboard Midtrans Sandbox + Cloud deploy |
| **Push Notification & Izin Perangkat** | FCM / Expo Notifications + **in-app notification fallback** saat izin ditolak / foreground | Expo Notifications + Cloud Functions trigger (sesi, jadwal, izin, denda, bayar) | Cloud Functions trigger & token cleanup sudah ada, **TAPI** `google-services.json` / FCM V1 belum di-setup di `app.json` dan **belum ada in-app notification banner/list fallback** | **Lengkapi**: setup `google-services.json` + FCM V1 untuk APK Android + tambah **In-App Notification Banner** fallback |
| **Kualitas Kode & UI Final** | Lint & `tsc` 0 error, UI seragam 1 tema, tab bar rapi | DoD: `tsc`, `expo lint`, lebar 360/390, `DESIGN.md` | `tsc`: 0 error; `eslint`: 0 error, **2 warning** (`izin-review.tsx`); `test:unit`: **3 fail** (`izin-review-boot.test.mjs`); palet warna tidak seragam antar layar | **Perbaiki semua:** 0 error/warning lint, 100% unit & payment test lulus, seragamkan UI ke token `DESIGN.md` |

### 1.3 Daftar Temuan Kritis yang Harus Diperbaiki (Checklist Gap)

| Prioritas | Kode Temuan | Masalah Nyata di Codebase / Perencanaan | Lokasi File Terkait | Penanggung Jawab |
|---|---|---|---|---|
| **P0 (Blocker)** | **GAP-01** | `react-native-maps` di Android **tidak memiliki Google Maps API key** di `app.json` (risiko peta blank/crash di perangkat fisik) dan Web hanya tampil daftar teks. | `src/features/maps-canvas.tsx`, `src/features/maps-canvas.web.tsx`, `app.json` | **Moses** (+ Dewa jika install `react-native-webview`) |
| **P0 (Blocker)** | **GAP-02** | Rute `/maps` dikunci hanya untuk `praktikan` di route guard (`_layout.tsx` & `route-policy.ts`), padahal Asprak & Aslab juga wajib bisa memantau Peta Lab. | `src/app/_layout.tsx`, `src/lib/route-policy.ts`, `src/features/maps.tsx` | **Dewa** (route guard) & **Moses** (UI peta lintas peran) |
| **P0 (Blocker)** | **GAP-03** | Rute legacy Sprint 2–3 yang melanggar wewenang Sprint 4 (`/pindah-kelas`, `/laboratorium`, `/explore`) masih aktif di `_layout.tsx` & `route-policy.ts` untuk Asprak. | `src/app/_layout.tsx`, `src/lib/route-policy.ts`, `src/app/pindah-kelas.tsx`, `src/app/laboratorium.tsx` | **Dewa** |
| **P0 (Blocker)** | **GAP-04** | Artefak build Xendit lama (`functions/lib/xendit.js`, `xendit.js.map`) masih tertinggal; Cloud Functions Midtrans + `MIDTRANS_SERVER_KEY` + Webhook URL Dashboard Midtrans perlu verifikasi deploy & fallback rekonsiliasi status server-side di `checkPaymentStatus`. | `functions/lib/xendit.*`, `functions/src/index.ts`, `functions/src/midtrans.ts` | **Dewa** |
| **P0 (Blocker)** | **GAP-05** | **3 unit test gagal** di `src/lib/izin-review-boot.test.mjs` dan **2 ESLint warning** (`@typescript-eslint/no-require-imports`) di `src/features/izin-review.tsx`. | `src/lib/izin-review-boot.test.mjs`, `src/features/izin-review.tsx` | **Dewa** |
| **P1 (Tinggi)** | **GAP-06** | `aslab-lab.tsx` belum memiliki tombol **"Ambil Koordinat GPS Saat Ini"** saat membuat/mengubah lab (rawan salah ketik manual saat demo). | `src/features/aslab-lab.tsx`, `src/services/lokasi.ts` | **Moses** |
| **P1 (Tinggi)** | **GAP-07** | Single insert anggota Aslab (`aslab-members.tsx`) langsung menyimpan tanpa preview & konfirmasi Nama + Kelas terlebih dahulu; Bulk Insert CSV (`bulk-insert.ts`) masih mewajibkan `uid` bukan `email`, dan belum ada aksi "Terima Semua Valid". | `src/features/aslab-members.tsx`, `src/features/aslab-bulk.tsx`, `src/services/bulk-insert.ts`, `src/services/aslab.ts`, `src/utils/template.ts` | **Moses** |
| **P1 (Tinggi)** | **GAP-08** | Review izin (`izin-review.tsx`) menampilkan semua izin lintas kelas/lab; seharusnya dibatasi pada sesi/lab penugasan Asprak yang sedang login. | `src/features/izin-review.tsx`, `src/services/izin-review.ts` | **Dewa** |
| **P1 (Tinggi)** | **GAP-09** | Push Notification: `google-services.json` & konfigurasi FCM V1 belum di-setup di `app.json` untuk build APK Android fisik, dan belum ada **In-App Notification Banner** fallback saat izin ditolak/foreground/Web. | `app.json`, `src/hooks/use-notifications.ts`, `src/components/notification-permission-notice.tsx` | **Dewa** |
| **P1 (Tinggi)** | **GAP-10** | `src/types/index.ts` tipe `Laboratory` belum selaras dengan field Sprint 4 (`mataKuliah`, `gracePeriodMinutes`, `lateFineAmount`, koordinat nullable) dan `src/services/fines-aggregate.ts` (`aggregates/fines`) sudah usang/diblokir rules. | `src/types/index.ts`, `src/services/fines-aggregate.ts`, `functions/src/attendance.ts` | **Dewa** |
| **P2 (Menengah)** | **GAP-11** | `src/app/izin.tsx` memiliki karakter rusak (`â†  Ganti Sesi`) & picker sesi tidak memakai `<RoleScreen>`; `src/services/presensi.ts` masih menyimpan `markAttendance()` legacy yang pasti ditolak rules. | `src/app/izin.tsx`, `src/services/presensi.ts` | **Moses** |
| **P2 (Menengah)** | **GAP-12** | Ketidakkonsistenan UI: `presensi-ui.tsx`, `maps.tsx`, `presensi-lokasi.tsx`, `aslab-lab.tsx` belum seragam mengikuti palet `DESIGN.md` (`#1D2A6F`, `#FF4F20`, `#34B7F1`, `#F7E1A0`); akses `/tagihan` & badge tagihan belum menonjol di navigasi Praktikan; masih ada 6+ file dead code UI Sprint 1–2. | `src/components/presensi-ui.tsx`, `src/components/role-screen.tsx`, `src/features/maps.tsx`, `src/features/presensi-lokasi.tsx`, `src/features/praktikan.tsx`, file legacy | **Moses** |

### 1.4 Keunggulan Arsitektur Kita yang Wajib Dipertahankan

Perbaikan ini **TIDAK** membangun ulang aplikasi dari nol dan **WAJIB mempertahankan** fondasi kuat yang sudah ada:
1. **Presensi GPS Terverifikasi Backend Atomik:** Validasi radius Haversine, akurasi GPS, status sesi, keanggotaan lab, anti-duplikasi, dan keterlambatan dilakukan di Cloud Function `recordAttendance` (`firestore.rules` menolak direct client write ke `attendance`).
2. **Otomasi Denda & Pembatalan Transaksional:** Trigger `onAttendanceCreated` menerbitkan tepat 1 tagihan denda (`fines/{sessionId}_{uid}`), dan `onPermissionUpdated` otomatis membatalkan denda pending saat izin disetujui (*excused absence*).
3. **Arsitektur Midtrans Snap Sandbox Aman:** Secret key (`MIDTRANS_SERVER_KEY`) terisolasi di Firebase Functions Secrets, checkout idempoten per `activeOrderId` + `paymentLock`, webhook memverifikasi SHA-512 `timingSafeEqual` + re-verifikasi Midtrans Core `GET /v2/{orderId}/status`.
4. **Registrasi Terverifikasi Aslab:** Akun baru wajib disetujui Aslab (dengan penetapan peran akhir Praktikan/Asprak dan kelas wajib untuk Praktikan) sebelum mendapat dokumen `users/{uid}`.
5. **Scoping & Privasi Aslab:** Aslab dibatasi pada `users/{uid}.aslabCourses`, dan dashboard keuangan membaca agregat harian `laboratories/{labId}/fineDaily/{YYYY-MM-DD}` tanpa membocorkan data transaksi pribadi praktikan.

---

## 2. Gambaran Umum Sistem & Tech Stack Final

### 2.1 Deskripsi Produk
Aplikasi **Presensi Praktikum** adalah aplikasi mobile lintas platform berbasis **React Native (Expo SDK 57)** dengan backend **Firebase (Auth, Cloud Firestore, Cloud Functions v2)** dan **Midtrans Snap Sandbox** yang memfasilitasi keseluruhan siklus kegiatan praktikum laboratorium secara real-time, persisten, dan aman untuk tiga peran pengguna: **Asisten Laboratorium (Aslab)**, **Asisten Praktikum (Asprak)**, dan **Praktikan**.

### 2.2 Tech Stack & Dependencies Final
- **Framework Mobile:** Expo `~57.0.30` / React Native `0.86.3` (New Architecture)
- **Navigasi:** Expo Router `~57.0.28` (`Stack.Protected` role-based guard di `src/app/_layout.tsx`)
- **Bahasa:** TypeScript `~6.0.3`
- **Backend & Database:**
  - Firebase JS SDK `12.0.0` (Auth dengan `AsyncStorage` persistence + Cloud Firestore + Cloud Functions Callable)
  - Firebase Cloud Functions v2 (`asia-southeast2`, Node 20, `firebase-admin ^13.0.0`, `firebase-functions ^6.0.0`)
  - Firebase Emulator Suite untuk pengujian/demo offline lokal (`npm run demo`) + Firebase Cloud Project untuk demo perangkat fisik & webhook live
- **Model AI On-Device:** `model-edom` (`src/lib/ai/sentiment.js` + `src/lib/ai/model-edom.json`, LinearSVC TF-IDF lokal tanpa internet & tanpa API key)
- **Geolocation & Maps:**
  - `expo-location` (`~57.0.24`) untuk pengambilan koordinat, akurasi, dan pemantauan lokasi real-time
  - **Maps Renderer (Keputusan Final):** Leaflet + OpenStreetMap melalui `react-native-webview` (Android/iOS) dan `<iframe>` (Web) agar 100% bebas API key berbayar dan konsisten di Android & Web *(alternatif cadangan: `react-native-maps` HANYA jika Google Maps API key aktif dikonfigurasi di `app.json` + rebuild dev client)*
- **Payment Gateway:** **Midtrans Snap Sandbox** (`https://app.sandbox.midtrans.com/snap/v1/transactions` & `https://api.sandbox.midtrans.com/v2/{orderId}/status`) melalui `expo-web-browser` (mobile) / redirect (web)
- **Push & In-App Notification:** `expo-notifications` (`~57.0.26`) + Expo Push API / FCM V1 + In-App Notification Banner fallback
- **File & CSV Handling:** `expo-document-picker`, `expo-file-system`, `expo-sharing`
- **Network & Quality:** `@react-native-community/netinfo`, ESLint 9 (`eslint-config-expo`), Node built-in test runner (`node --test`), TypeScript `tsc --noEmit`

### 2.3 Peran Pengguna & Matriks Hak Akses (RBAC Final)

| Peran | Deskripsi & Tanggung Jawab Utama | Dilarang Secara Sistem (Enforced by Rules/Backend) |
|---|---|---|
| **Pendaftar (Belum Terverifikasi)** | Membuat akun Auth (`/daftar`), mengajukan nama & peran (`praktikan` / `asprak`), memantau status (`/status-pendaftaran`), logout. | Tidak boleh mengakses rute atau koleksi praktikum apa pun; tidak boleh mengajukan peran `aslab`. |
| **Aslab (`aslab`)** | Mengelola laboratorium pada mata kuliah tugasnya (`aslabCourses`): tambah/ubah/aktifkan/nonaktifkan lab, atur koordinat GPS, radius, grace period, nominal denda; Single & Bulk Insert CSV (lab, praktikan, asprak) terpisah dengan review scrollable & template unduhan; memindahkan praktikan antar-lab tanpa memindah jadwal; memverifikasi pendaftaran akun baru; memantau Peta Lab & Dashboard Keberlangsungan + Agregat Keuangan Denda (filter hari/minggu/bulan). | Tidak boleh membuka/menutup sesi praktikum, tidak boleh memutuskan pengajuan izin, tidak boleh menulis presensi/tagihan/pembayaran, tidak boleh membaca detail pembayaran pribadi mahasiswa, tidak boleh mengubah `aslabCourses` / `role` sendiri. |
| **Asprak (`asprak`)** | Mengelola pelaksanaan praktikum pada laboratorium penugasannya (`laboratories/{labId}/asprak/{uid}`): melihat daftar kelas/jadwal/sesi tanggung jawabnya, CRUD kelas/jadwal/sesi terhubung ke lab, membuka sesi (`belum_dibuka → dibuka`) dan menutup sesi (`dibuka → ditutup`), memantau rekap kehadiran real-time (Hadir / Terlambat +menit / Izin / Belum hadir), memeriksa & memutuskan pengajuan izin praktikan dibantu info AI lokal, serta memantau Peta Lab & aktivitasnya. | Tidak boleh menambah/mengubah/menonaktifkan konfigurasi laboratorium (`laboratories`), tidak boleh mengelola distribusi/mutasi anggota lab atau `users.classId`, tidak boleh mengubah hasil keterlambatan (`onTime`/`lateMinutes`) atau dokumen presensi/tagihan/pembayaran. |
| **Praktikan (`praktikan`)** | Melihat jadwal, kalender sesi (dengan lab & `asprakName`), dan rekap kehadiran kelasnya; melakukan presensi berbasis GPS di halaman presensi khusus saat sesi `dibuka` dan di dalam radius lab; memantau Peta Lab & aktivitas; mengajukan dan memantau izin ketidakhadiran (otomatis diklasifikasi AI lokal); melihat daftar tagihan denda, membayar denda via Midtrans Snap Sandbox, menerima notifikasi, dan melihat riwayat pembayaran persisten. | Tidak boleh melihat data/tagihan/pembayaran/izin praktikan lain; tidak boleh menulis dokumen `attendance`, `fines`, atau `payments` langsung; tidak boleh membuka/menutup sesi; tidak boleh mengonfirmasi pelunasan sepihak dari client. |

---

## 3. Kebutuhan Fungsional Final Terpadu (`SRS-F01` s/d `SRS-F20`)

### 3.1 Tabel Master Kebutuhan Fungsional & Status Audit

| Kode SRS | Modul | Pemilik | Status Audit | Fitur & Target Final |
|---|---|---|---|---|
| **SRS-F01** | Fondasi & Auth | **Dewa** | Berjalan (Perlu Sinkronisasi Doc) | Autentikasi email/password Firebase Auth dengan persistensi sesi, logout aman (cabut token push), dan penanganan offline/error Bahasa Indonesia. |
| **SRS-F02** | Fondasi & Auth | **Dewa** | Berjalan (Perlu Uji Lintas Modul) | Registrasi akun publik (`/daftar` → `/status-pendaftaran`) dan antrean verifikasi oleh Aslab (`/aslab-verifikasi`) dengan penetapan peran akhir (`praktikan`/`asprak`) & kelas wajib untuk praktikan. |
| **SRS-F03** | Fondasi & Keamanan | **Dewa** | **Perlu Fix (P0)** | Route guard RBAC ketat (hapus rute legacy `/pindah-kelas`, `/laboratorium`, `/explore`; buka `/maps` lintas peran) + Firestore Security Rules lengkap + penyatuan tipe `src/types/index.ts`. |
| **SRS-F04** | Modul Aslab | **Moses** | **Perlu Fix (P1)** | Manajemen data & konfigurasi laboratorium per mata kuliah (`aslabCourses`): nama, koordinat (**+ tombol Ambil GPS Saat Ini**), radius, grace period, nominal denda, aktif/nonaktif. |
| **SRS-F05** | Modul Aslab | **Moses** | **Perlu Fix (P1)** | Single Insert (pakai email + **preview & konfirmasi Nama/Kelas**) & 3 Bulk Insert CSV terpisah (Lab, Praktikan, Asprak) dengan 3 template unduhan, review scrollable (accept/deny/edit inline + **Terima Semua Valid** + dukungan kolom `email`), serta mutasi praktikan antar-lab tanpa memindah jadwal. |
| **SRS-F06** | Modul Aslab | **Moses** | **Perlu Fix (P2)** | Dashboard Keberlangsungan Laboratorium real-time: jumlah lab & praktikan, status kegiatan per lab, lokasi & waktu, jadwal berlangsung & mendatang, riwayat sesi selesai, serta agregat keuangan denda (`fineDaily`) dengan filter Hari/Minggu/Bulan. |
| **SRS-F07** | Modul Asprak | **Moses** | Berjalan (Perlu Polish) | Pengelolaan kelas, jadwal, dan sesi pada lab penugasan Asprak (CRUD tervalidasi, terhubung ke `labId` dan menyimpan `asprakName`), serta sinkronisasi kalender praktikan. |
| **SRS-F08** | Modul Asprak | **Moses** | Berjalan (Perlu Uji E2E) | Buka sesi (`belum_dibuka → dibuka`) dan Tutup sesi (`dibuka → ditutup`, final) melalui konfirmasi modal, tersinkron real-time ke praktikan dan memicu push notification. |
| **SRS-F09** | Modul Asprak | **Moses** | Berjalan (Perlu Polish) | Rekap kehadiran real-time per sesi & perhitungan keterlambatan berbasis `gracePeriodMinutes` dari `laboratories`: membedakan **Hadir (tepat waktu)**, **Terlambat (+menit)**, **Izin (excused)**, dan **Belum hadir** (teks+ikon, bukan warna saja). |
| **SRS-F10** | Modul Izin & AI | **Moses** | **Perlu Fix (P2)** | Pengajuan izin praktikan (10–300 karakter, 1x per sesi belum ditutup) + klasifikasi AI lokal `model-edom` (`positif`/`netral`/`negatif` atau `label: null` ≠ `netral`) + perbaikan UI & encoding `src/app/izin.tsx`. |
| **SRS-F11** | Modul Izin & AI | **Dewa** | **Perlu Fix (P0/P1)** | Review izin oleh Asprak (**difilter sesuai sesi/lab penugasan Asprak**), menampilkan alasan & label AI sebagai info pendukung, konfirmasi Setujui/Tolak final, serta perbaikan 2 ESLint warning & 3 unit test gagal. |
| **SRS-F12** | GPS & Maps | **Moses** | **Perlu Fix (P1)** | Halaman presensi khusus (`/presensi-lokasi`) terpisah dari detail sesi: info sesi/lab/status real-time, status presensi, tombol aksi dengan cegah klik ganda, dan penghapusan fungsi legacy `markAttendance`. |
| **SRS-F13** | GPS & Maps | **Moses** (UI/GPS) + **Dewa** (Backend) | Berjalan (Perlu Uji Device) | Validasi lokasi presensi (izin lokasi, GPS aktif, akurasi ≤ 500m, kesegaran ≤ 60 detik, jarak Haversine ≤ radius lab) sebagai umpan balik UI + eksekusi pencatatan atomik melalui Cloud Function `recordAttendance` (anti-duplikasi & anti-bypass). |
| **SRS-F14** | GPS & Maps | **Moses** | **Perlu Fix (P0)** | Peta Laboratorium Interaktif (`/maps`) untuk **semua peran** (Praktikan, Asprak, Aslab) menggunakan **Leaflet + OpenStreetMap** (bebas API key, tampil penuh di Android & Web), menampilkan marker lab, lingkaran radius, marker lokasi perangkat real-time, jarak, status dalam/luar radius, dan aktivitas lab berlangsung/berikutnya. |
| **SRS-F15** | Denda & Midtrans | **Dewa** | Berjalan (Perlu Clean & Uji) | Penerbitan tepat 1 tagihan denda nominal tetap otomatis di backend (`onAttendanceCreated`) saat presensi terlambat valid, pembatalan otomatis saat izin disetujui (`onPermissionUpdated`), dan jaminan pembayaran tidak mengubah status kehadiran. |
| **SRS-F16** | Denda & Midtrans | **Dewa** | **Perlu Fix (P0)** | Integrasi **Payment Gateway Midtrans Snap Sandbox** alur Client–Server–Midtrans (tanpa secret key di client), hapus artefak `xendit.js`, layar `/tagihan` dengan status `pending`/`paid`/`failed`/`dibatalkan`, idempotensi `activeOrderId`, dan tombol checkout Snap. |
| **SRS-F17** | Denda & Midtrans | **Dewa** | **Perlu Fix (P0)** | Webhook Midtrans terverifikasi (`SHA-512` + `GET /v2/{orderId}/status`), opsi rekonsiliasi aman di `checkPaymentStatus`, update atomik `payments` + `fines` + `fineDaily`, serta layar `/riwayat-pembayaran` persisten (sesi, lab, tanggal tagihan, tanggal bayar WIB, metode, nominal, status). |
| **SRS-F18** | Notifikasi | **Dewa** | **Perlu Fix (P1)** | Push notification tertarget berbasis event (sesi dibuka/ditutup, jadwal berubah, izin diputuskan, denda dibuat, pembayaran sukses/gagal, registrasi baru ke Aslab) + setup `google-services.json` & FCM V1 agar tampil di notifbar Android fisik. |
| **SRS-F19** | Notifikasi & Perangkat | **Dewa** (Notif) + **Moses** (Lokasi) | **Perlu Fix (P1)** | Penanganan izin & kondisi perangkat (izin lokasi/notifikasi ditolak, GPS mati, akurasi buruk, timeout, offline) + **In-App Notification Banner fallback** ketika push tidak dapat diterima/foreground/Web. |
| **SRS-F20** | Finalisasi UI | **Moses** (UI Shell/Tema) + **Dewa** (Layar Dewa) | **Perlu Fix (P2)** | Penyeragaman visual ke palet `DESIGN.md` (Navy `#1D2A6F`, Orange `#FF4F20`, Sky `#34B7F1`, Yellow `#F7E1A0`), badge tagihan di Praktikan, aman lebar 360/390px, safe area, scroll, hapus dead code, 0 error/warning lint & 100% tes lulus. |

---

### 3.2 User Stories & Acceptance Criteria Lengkap

#### Modul 1 — Fondasi, Autentikasi, Registrasi & Keamanan (`SRS-F01` s/d `SRS-F03` — Dewa)

- **US-F01 (Autentikasi & Persistensi Sesi — SRS-F01):**  
  Sebagai pengguna (Aslab, Asprak, atau Praktikan), saya ingin masuk dan keluar menggunakan akun email/password Firebase sehingga sesi saya tetap aktif saat aplikasi ditutup dan dibuka ulang.
  - *Acceptance Criteria:*
    - Login memvalidasi email/password tidak kosong & format email valid, menampilkan loading & menonaktifkan tombol saat proses.
    - Sesi login bertahan setelah aplikasi ditutup dan dibuka kembali (`initializeAuth` + `AsyncStorage` di mobile, `browserLocalPersistence` di web).
    - Jika akun Auth tidak memiliki dokumen `users/{uid}` maupun `registrationRequests/{uid}`, sistem tidak memberi akses dan menampilkan pesan jelas.
    - Saat logout, token push perangkat (`users/{uid}/pushTokens/{deviceId}`) dicabut dan semua listener Firestore berhenti.
    - Error autentikasi & offline ditampilkan dalam Bahasa Indonesia ramah pengguna (bukan kode mentah Firebase).

- **US-F02 (Registrasi Publik & Verifikasi Akun Aslab — SRS-F02):**  
  Sebagai mahasiswa/calon asprak, saya ingin mendaftar akun dan memantau status pengajuan; dan sebagai Aslab, saya ingin memverifikasi pengajuan dengan menentukan peran akhir (`praktikan`/`asprak`) serta kelas wajib untuk praktikan.
  - *Acceptance Criteria:*
    - Layar `/daftar` membuat akun Auth dan mengarahkan ke `/status-pendaftaran` untuk mengirim `name` + `requestedRole` (`praktikan`/`asprak` saja; `aslab` ditolak backend).
    - Pengajuan baru memicu push notification `registration_requested` ke akun `aslab`.
    - Pada `/aslab-verifikasi`, Aslab melihat nama, email, dan peran diajukan. Saat menyetujui, Aslab dapat mempertahankan atau mengubah peran akhir (`praktikan`/`asprak`) — jika `praktikan` wajib memilih kelas valid; jika `asprak` tanpa kelas.
    - Persetujuan dijalankan via Cloud Function transaksional `reviewRegistration` yang membuat `users/{uid}` tanpa menimpa `requestedRole`. Penolakan final dan tidak membuat profil.

- **US-F03 (RBAC Route Guard, Security Rules & Penyatuan Tipe — SRS-F03):**  
  Sebagai pengelola sistem, saya ingin akses rute dan akses database dibatasi ketat sesuai peran pengguna tanpa rute legacy yang bocor.
  - *Acceptance Criteria:*
    - Rute legacy `/pindah-kelas`, `/laboratorium`, dan `/explore` dihapus dari `_layout.tsx`, `route-policy.ts`, dan folder `src/app/`.
    - Rute `/maps` dapat diakses oleh `praktikan`, `asprak`, dan `aslab` melalui `Stack.Protected` & `route-policy.ts`.
    - `firestore.rules` menegakkan seluruh aturan Bab 6.3 dan lulus seluruh test case `src/lib/firestore.rules.test.cjs`.
    - Tipe `Laboratory` di `src/types/index.ts` diselaraskan mencakup `mataKuliah`, `gracePeriodMinutes`, `lateFineAmount`, dan koordinat/radius nullable; artefak `src/services/fines-aggregate.ts` (`aggregates/fines`) dibersihkan.

#### Modul 2 — Manajemen Laboratorium, Bulk/Single Insert & Dashboard Aslab (`SRS-F04` s/d `SRS-F06` — Moses)

- **US-F04 (Manajemen & Konfigurasi Laboratorium — SRS-F04):**  
  Sebagai Aslab, saya ingin menambah, mengubah, mengaktifkan/nonaktifkan laboratorium pada mata kuliah tugas saya beserta koordinat GPS, radius, grace period, dan nominal denda.
  - *Acceptance Criteria:*
    - Aslab hanya melihat dan mengelola laboratorium yang `mataKuliah`-nya termasuk dalam `users/{uid}.aslabCourses`.
    - Form lab (`/aslab-lab`) menyediakan input nama, mata kuliah, latitude, longitude, radius (meter), grace period (menit), nominal denda (Rp), **serta tombol "Ambil Koordinat GPS Saat Ini"** yang mengisi latitude & longitude otomatis dari `getCurrentLocation()`.
    - Validasi: nama wajib & unik per mata kuliah, lat `-90..90`, lon `-180..180`, radius `> 0` s/d `500` m, grace period integer `≥ 0`, denda integer `≥ 0`.
    - Perubahan tersimpan di `laboratories/{labId}` dan langsung tercermin di Peta Lab, validasi presensi GPS, perhitungan keterlambatan, dan penerbitan denda.

- **US-F05 (Single Insert Konfirmasi, 3 Bulk Insert Terpisah & Mutasi Praktikan — SRS-F05):**  
  Sebagai Aslab, saya ingin melakukan single insert dan bulk insert terpisah untuk Lab, Praktikan, dan Asprak menggunakan template CSV unduhan dan review scrollable, serta memindahkan praktikan antar-lab tanpa memindah jadwal.
  - *Acceptance Criteria:*
    - **Single Insert Anggota (`/aslab-lab?view=members`):** pencarian menggunakan **email akun** (bukan UID). Setelah ditemukan, antarmuka **menampilkan kartu/modal konfirmasi berisi Nama, Email, Peran, dan Kelas** sebelum Aslab menekan "Ya, Tambahkan". Menolak peran salah, duplikat, atau lab nonaktif.
    - **3 Bulk Insert Terpisah (`/aslab-bulk`):** (1) Laboratorium per mata kuliah, (2) Praktikan ke lab tertentu, (3) Asprak ke lab tertentu — masing-masing memiliki tombol **Unduh Template CSV** terpisah (`template_laboratorium.csv`, `template_praktikan.csv`, `template_asprak.csv`).
    - Bulk Praktikan & Asprak mendukung identifikasi via **`email`** (dengan fallback kompatibilitas `uid` jika tersedia) agar mudah dipakai saat demo.
    - Layar Review Bulk menampilkan seluruh baris dalam **ScrollView** interaktif: aksi **Terima / Tolak / Ubah inline** (melengkapi field kosong atau memperbaiki error), metrik ringkas, tombol **"Terima Semua yang Valid"**, serta modal konfirmasi sebelum commit. Hanya baris diterima yang di-commit dan hasil per baris (berhasil/gagal/dilewati + alasan) dilaporkan.
    - **Pindah Praktikan antar-lab (`movePraktikanToLab`):** memindahkan dokumen praktikan dari `laboratories/{from}/praktikan/{uid}` ke `laboratories/{to}/praktikan/{uid}` secara atomik dengan modal konfirmasi, tanpa mengubah jadwal, sesi, atau `users.classId`.

- **US-F06 (Dashboard Keberlangsungan Laboratorium & Agregat Keuangan — SRS-F06):**  
  Sebagai Aslab, saya ingin memantau ringkasan operasional seluruh lab tugas saya dan riwayat keuangan denda dengan filter hari, minggu, dan bulan.
  - *Acceptance Criteria:*
    - Menampilkan metrik real-time: total laboratorium (aktif/nonaktif), total praktikan unik, jumlah sesi berlangsung.
    - Menampilkan status setiap lab (`berlangsung`/`aktif`/`nonaktif`), koordinat/radius, sesi yang sedang berlangsung dan sesi berikutnya, jadwal praktikum aktif/mendatang, serta riwayat sesi selesai dalam periode filter.
    - Menampilkan **Agregat Keuangan Denda** (total tagihan, nominal dibayar, nominal menunggu, jumlah transaksi) bersumber dari `laboratories/{labId}/fineDaily/{YYYY-MM-DD}` dengan filter **Hari / Minggu / Bulan** (zona `Asia/Jakarta`), tanpa menampilkan data transaksi pribadi praktikan.

#### Modul 3 — Pengelolaan Sesi, Rekap & Keterlambatan Asprak (`SRS-F07` s/d `SRS-F09` — Moses)

- **US-F07 (CRUD Kelas, Jadwal & Sesi pada Lab Penugasan — SRS-F07):**  
  Sebagai Asprak, saya ingin melihat dan mengelola kelas, jadwal, serta sesi praktikum yang terhubung ke laboratorium tanggung jawab saya.
  - *Acceptance Criteria:*
    - `/asprak-sesi` dan `/kelola` hanya menampilkan dan mengizinkan pengelolaan jadwal/sesi pada lab di mana Asprak terdaftar di `laboratories/{labId}/asprak/{uid}`.
    - Validasi input: nama kelas unik, format tanggal `YYYY-MM-DD`, jam `HH:MM`, jam selesai > jam mulai, menolak hapus kelas/sesi yang masih memiliki data terkait/presensi.
    - Pembuatan sesi menyimpan `labId`, `createdBy`, dan `asprakName` (nama tampilan pembuat sesi) yang tampil di kalender praktikan (tanggal terpilih disorot, maksimal 3 titik sesi + `…`, detail lab & nama Asprak di bawah kalender).

- **US-F08 (Buka & Tutup Sesi Real-Time — SRS-F08):**  
  Sebagai Asprak, saya ingin membuka sesi saat praktikum dimulai dan menutupnya saat selesai dengan konfirmasi modal agar status langsung tersinkron ke praktikan.
  - *Acceptance Criteria:*
    - Transisi satu arah dan atomik: `belum_dibuka → dibuka → ditutup`. Sesi `ditutup` bersifat final dan tidak dapat dibuka ulang.
    - Setiap transisi meminta konfirmasi modal (batal tidak mengubah data), mencegah klik ganda, dan ditolak saat offline.
    - Perubahan status tampil real-time di layar praktikan tanpa restart dan memicu Cloud Function notifikasi `session_opened` / `session_closed`.

- **US-F09 (Rekap Kehadiran Real-Time & Keterlambatan Grace Period — SRS-F09):**  
  Sebagai Asprak, saya ingin melihat rekap kehadiran peserta per sesi secara real-time yang membedakan status tepat waktu, terlambat, izin, dan belum hadir.
  - *Acceptance Criteria:*
    - Rekap (`/rekap?sessionId=...`) menggabungkan peserta lab (`laboratories/{labId}/praktikan`), catatan `attendance`, izin `disetujui`, dan ringkasan `fines` sesi terkait secara real-time.
    - Keterlambatan menggunakan `gracePeriodMinutes` dari `laboratories/{labId}` (bukan hard-coded), dengan rujukan utama field `onTime` & `lateMinutes` yang ditulis backend. Presensi `≤ waktuMulai + gracePeriod` = **Hadir (tepat waktu)**; setelahnya = **Terlambat (+X menit)**.
    - Keempat status (**✔ Hadir (tepat waktu)**, **⏱ Terlambat (+X menit)**, **✎ Izin (excused)**, **○ Belum hadir**) dibedakan dengan simbol + teks (bukan warna saja) dan dapat difilter.
    - Izin disetujui selalu tampil sebagai **Izin (excused)** (tidak diubah jadi Hadir) dan bebas denda; pembayaran denda lunas tetap mempertahankan status **Terlambat**.

#### Modul 4 — Pengajuan Izin, AI Lokal `model-edom` & Review Izin (`SRS-F10` s/d `SRS-F11`)

- **US-F10 (Pengajuan Izin Praktikan & Klasifikasi AI Lokal — SRS-F10 — Moses):**  
  Sebagai Praktikan, saya ingin mengajukan izin ketidakhadiran untuk sesi kelas saya dan memantau statusnya beserta informasi sentimen AI pendukung.
  - *Acceptance Criteria:*
    - Form `/izin` (menggunakan `<RoleScreen>` konsisten, bebas bug encoding karakter) memvalidasi alasan `10–300` karakter, sesi milik kelas praktikan, sesi belum `ditutup`, dan maksimal 1 pengajuan per sesi (`permissions/{sessionId}_{uid}`).
    - Alasan diklasifikasi secara lokal & sinkron oleh `classifyReason()` (`model-edom.json` + `sentiment.js`) tanpa jaringan.
    - Jika `status` adalah `unknown_vocabulary`, `empty_input`, atau `gagal`, maka `label` bernilai `null` dan UI menampilkan `"Klasifikasi tidak tersedia"` (**tidak pernah** diubah menjadi `"netral"`). Pengajuan tetap berhasil disimpan ke Firestore.
    - Riwayat pengajuan menampilkan status real-time (`Menunggu` / `Disetujui` / `Ditolak`).

- **US-F11 (Review Izin Scoped oleh Asprak — SRS-F11 — Dewa):**  
  Sebagai Asprak, saya ingin melihat pengajuan izin praktikan pada sesi tanggung jawab saya beserta hasil klasifikasi AI sebagai info pendukung, lalu menyetujui atau menolaknya secara final.
  - *Acceptance Criteria:*
    - Layar `/asisten-izin` hanya menampilkan pengajuan izin yang berkaitan dengan sesi pada laboratorium penugasan Asprak yang login (konsisten dengan kartu ringkasan di Beranda Asprak).
    - Menampilkan nama, kelas, sesi, alasan, waktu pengajuan, dan hasil sentimen AI berlabel eksplisit *"info pendukung — saran bukan keputusan akhir"* (atau *"Klasifikasi tidak tersedia"* bila `label === null`).
    - Tombol **Setujui** dan **Tolak** selalu aktif pada status `menunggu` (termasuk saat `label === null`), disertai modal konfirmasi, dan keputusan bersifat final (hanya mengubah `status`, `decidedBy`, `decidedAt`).
    - Memutuskan `disetujui` memicu pembatalan denda otomatis (jika sudah ada tagihan pending) dan mengirim push notification ke praktikan pemohon.
    - Nol warning ESLint (`no-require-imports` dihilangkan) dan seluruh test `izin-review-*.test.mjs` lulus 100%.

#### Modul 5 — Halaman Presensi Khusus GPS & Peta Laboratorium Interaktif (`SRS-F12` s/d `SRS-F14` — Moses + Backend Dewa)

- **US-F12 (Halaman Presensi Khusus — SRS-F12 — Moses):**  
  Sebagai Praktikan, saya ingin mengakses halaman presensi khusus (`/presensi-lokasi`) yang terpisah dari detail sesi agar alur presensi lokasi terfokus dan jelas.
  - *Acceptance Criteria:*
    - Dapat dibuka melalui tab/CTA Presensi (dengan pemilih sesi kelas) maupun langsung via `/presensi-lokasi?sessionId=<id>`.
    - Menampilkan nama sesi, kelas, tanggal, jam, status sesi real-time, info lab (koordinat & radius dari Firestore), peta mini/diagram radius, status presensi real-time, alasan pemblokiran eksplisit, dan tombol konfirmasi presensi dengan pencegah klik ganda.
    - Fungsi legacy `markAttendance()` (direct write Sprint 2) dihapus dari `src/services/presensi.ts`.

- **US-F13 (Validasi Lokasi GPS & Pencatatan Presensi Atomik — SRS-F13 — Moses & Dewa):**  
  Sebagai Praktikan & Pengelola Sistem, saya ingin lokasi perangkat diperiksa terhadap radius laboratorium dan dicatat secara atomik di backend sehingga presensi di luar radius, sesi tertutup, atau duplikat selalu ditolak.
  - *Acceptance Criteria:*
    - Klien meminta izin lokasi foreground, mengecek GPS aktif, mengambil koordinat & akurasi (timeout 15 detik), memeriksa akurasi `≤ 500 m` dan kesegaran data `≤ 60 detik`, serta menampilkan jarak Haversine & status dalam/luar radius sebagai umpan balik lokal.
    - Pencatatan wajib memanggil Cloud Function `recordAttendance` (`functions/src/attendance.ts`) yang memverifikasi ulang secara transaksional: token Auth UID, peran `praktikan`, kecocokan `classId`, status sesi `dibuka`, lab `active == true`, keanggotaan di `laboratories/{labId}/praktikan/{uid}`, akurasi `≤ 500 m`, jarak Haversine `≤ radiusMeters`, dan dokumen `attendance/{uid}` belum ada.
    - Penulisan langsung dari klien ke `sessions/{id}/attendance/{uid}` ditolak `firestore.rules`.
    - Keterbatasan GPS anti-spoofing didokumentasikan jelas di UI & dokumen (indikator `mocked` Android ditampilkan bila tersedia).

- **US-F14 (Peta Laboratorium Interaktif & Aktivitas Realtime — SRS-F14 — Moses):**  
  Sebagai Pengguna (Praktikan, Asprak, atau Aslab), saya ingin membuka halaman Peta Lab (`/maps`) yang menampilkan marker laboratorium, lingkaran radius, posisi perangkat saya secara real-time, serta aktivitas praktikum yang sedang berlangsung dan berikutnya pada setiap lab.
  - *Acceptance Criteria:*
    - Dapat dibuka oleh **Praktikan, Asprak, dan Aslab** (bukan Praktikan saja).
    - **Kanvas peta tampil penuh dan interaktif di Android DAN Web tanpa layar putih/error API key** menggunakan **Leaflet + OpenStreetMap** (`react-native-webview` di Android/iOS + `<iframe>` di Web) *(atau `react-native-maps` dengan API key terkonfigurasi resmi bila disepakati)*.
    - Membedakan secara tegas dengan legenda visual: (1) marker posisi perangkat pengguna (diperbarui real-time via `watchPositionAsync`, berhenti otomatis saat layar blur/unmount), (2) marker laboratorium aktif/terpilih/nonaktif dari Firestore `laboratories`, dan (3) lingkaran radius presensi (`Circle`).
    - Memilih marker/chip lab menampilkan detail lab (nama, status, koordinat, radius, jarak pengguna jika lokasi tersedia, status dalam/luar radius) dan panel **Aktivitas Laboratorium Real-Time** (praktikum sedang berlangsung = `dibuka`, dan berikutnya = `belum_dibuka` terdekat zona `Asia/Jakarta`).
    - Perubahan koordinat/radius lab oleh Aslab atau pembukaan/penutupan sesi oleh Asprak langsung tercermin pada Peta tanpa restart.

#### Modul 6 — Denda Otomatis & Payment Gateway Midtrans Snap Sandbox (`SRS-F15` s/d `SRS-F17` — Dewa)

- **US-F15 (Penerbitan Denda Otomatis & Pembatalan Izin — SRS-F15):**  
  Sebagai sistem, saya ingin menerbitkan tepat satu tagihan denda tetap secara otomatis untuk setiap presensi terlambat, membatalkannya jika izin disetujui, dan tidak pernah mengubah status kehadiran setelah pembayaran.
  - *Acceptance Criteria:*
    - Saat `sessions/{sessionId}/attendance/{uid}` tercipta dengan `onTime == false` dan `laboratories/{labId}.lateFineAmount > 0`, Cloud Function `onAttendanceCreated` secara transaksional membuat tepat 1 dokumen `fines/{sessionId}_{uid}` (idempoten; dicek belum ada dan tidak ada izin `disetujui`).
    - Saat `permissions/{sessionId}_{uid}` berubah menjadi `disetujui`, Cloud Function `onPermissionUpdated` otomatis memperbarui `fines/{sessionId}_{uid}` (jika masih `pending`/`failed`) menjadi `status: 'dibatalkan'` dengan `canceledReason: 'Izin disetujui oleh Asprak'`.
    - Pelunasan tagihan (`status: 'paid'`) tidak pernah memodifikasi dokumen `attendance`.
    - Direct write dari klien ke `fines` dan `payments` ditolak mutlak oleh `firestore.rules`.

- **US-F16 (Checkout Pembayaran Midtrans Snap Sandbox Client–Server — SRS-F16):**  
  Sebagai Praktikan, saya ingin melihat daftar tagihan denda saya dan membayarnya melalui Midtrans Snap Sandbox secara aman dari aplikasi.
  - *Acceptance Criteria:*
    - Menggunakan lingkungan **Midtrans Sandbox** (tidak ada uang nyata; banner simulasi tampil jelas di `/tagihan`).
    - Tidak ada `MIDTRANS_SERVER_KEY` atau kredensial rahasia apa pun di aplikasi React Native, `.env.local` Expo, maupun Git; artefak build `functions/lib/xendit.*` dibersihkan total.
    - Callable `createPayment(fineId)` memvalidasi pemilik tagihan dari Firebase Auth, status `pending`/`failed`, dan nominal server; menggunakan klaim transaksional (`activeOrderId` + `paymentLock`) agar 1 tagihan tidak membuat 2 order aktif sekaligus; memanggil `POST https://app.sandbox.midtrans.com/snap/v1/transactions` dengan masa berlaku 30 menit dan mengembalikan `{ token, redirectUrl }`.
    - Klien membuka `redirectUrl` Midtrans Sandbox melalui `WebBrowser.openBrowserAsync` (mobile) atau redirect (web). Menutup halaman checkout tidak menandakan pembayaran berhasil.

- **US-F17 (Verifikasi Webhook Midtrans, Rekonsiliasi & Riwayat Persisten — SRS-F17):**  
  Sebagai Praktikan, saya ingin status pembayaran saya diverifikasi oleh backend secara akurat dan tercatat permanen pada halaman Riwayat Pembayaran.
  - *Acceptance Criteria:*
    - Endpoint HTTPS `midtransPaymentWebhook` memverifikasi signature SHA-512 (`order_id + status_code + gross_amount + ServerKey`) dengan `timingSafeEqual` (menolak request palsu dengan HTTP 403), lalu memanggil Midtrans Core API `GET /v2/{orderId}/status` untuk memastikan kecocokan `order_id`, `currency == 'IDR'`, `gross_amount`, `transaction_status`, dan `fraud_status` sebelum memperbarui `payments/{orderId}` & `fines/{fineId}` secara atomik & idempoten.
    - Callable `checkPaymentStatus(fineId)` mendukung pengecekan status tersimpan DAN rekonsiliasi aman server-to-server ke Midtrans Core `GET /v2/{orderId}/status` bila transaksi masih `pending` (tetap diverifikasi 100% oleh server dengan `MIDTRANS_SERVER_KEY`, bukan klaim client) agar status tetap dapat diperbarui meskipun webhook tertunda.
    - Update `fines` otomatis memperbarui agregat harian `laboratories/{labId}/fineDaily/{YYYY-MM-DD}` (`onFineWritten`) untuk Dashboard Aslab.
    - Layar `/riwayat-pembayaran` menampilkan nominal, tanggal bayar (`paidAt` WIB, terpisah dari tanggal tagihan & waktu pembuatan pesanan), nama lab, nama sesi, metode pembayaran, ID pesanan, dan status (`pending`/`success`/`failed`) secara real-time dan persisten setelah app ditutup-dibuka ulang.

#### Modul 7 — Push Notification, Penanganan Perangkat & Finalisasi UI (`SRS-F18` s/d `SRS-F20`)

- **US-F18 (Push Notification Tertarget Berbasis Event — SRS-F18 — Dewa):**  
  Sebagai pengguna berkepentingan, saya ingin menerima push notification langsung di perangkat saat terjadi peristiwa penting yang relevan dengan akun saya saja.
  - *Acceptance Criteria:*
    - Event notifikasi yang aktif di backend:
      1. `session_opened` & `session_closed` → praktikan pada lab/kelas sesi terkait.
      2. `schedule_changed` → praktikan pada lab/kelas jadwal terkait.
      3. `permission_decided` → praktikan pemohon izin terkait saja.
      4. `fine.created`, `payment.success`, `payment.failed` → praktikan pemilik tagihan terkait saja.
      5. `registration_requested` → akun Aslab untuk antrean verifikasi.
    - Pencegahan pengiriman ganda menggunakan `pushDeliveries/{key}` secara transaksional; token invalid (`DeviceNotRegistered`) dibersihkan otomatis; kegagalan push tidak membatalkan transaksi utama.
    - Konfigurasi Android `google-services.json` + `expo.android.googleServicesFile` di `app.json` + FCM V1 di EAS disiapkan untuk build APK demo perangkat fisik.

- **US-F19 (Penanganan Izin, Kondisi Perangkat & In-App Fallback — SRS-F19 — Dewa & Moses):**  
  Sebagai pengguna, saya ingin mendapat pesan dan langkah solusi yang jelas saat izin ditolak, GPS mati, sinyal tidak akurat, offline, atau notifikasi tidak tersedia.
  - *Acceptance Criteria:*
    - Izin lokasi ditolak / diblokir permanen / GPS mati / timeout / akurasi `> 500 m`: menampilkan pesan Bahasa Indonesia, panduan langkah, tombol **Coba Lagi** dan **Buka Pengaturan** (`Linking.openSettings()`), serta tidak memblokir pengguna melihat daftar lab di peta.
    - Izin notifikasi ditolak: aplikasi tetap berjalan normal, menampilkan `NotificationPermissionNotice` dengan tombol minta izin / buka pengaturan.
    - **In-App Notification Banner:** saat notifikasi tiba di foreground (atau sebagai fallback informatif saat push sistem dibatasi), aplikasi menampilkan banner notifikasi dalam aplikasi yang dapat ditutup tanpa mengganggu alur layar.
    - Offline: `OfflineBanner` tampil di seluruh layar, seluruh aksi tulis dinonaktifkan/ditolak dengan pesan jelas, dan tidak pernah menyatakan presensi/pembayaran berhasil sebelum konfirmasi server.

- **US-F20 (Finalisasi Antarmuka Modern, Konsisten & Bebas Dead Code — SRS-F20 — Moses & Dewa):**  
  Sebagai pengguna di semua peran, saya ingin antarmuka yang seragam, modern, nyaman di layar kecil (360–390px), dan bebas elemen rusak.
  - *Acceptance Criteria:*
    - Palet warna terpusat di `src/constants/design.ts` dan `src/components/presensi-ui.tsx` mengikuti `DESIGN.md` (`#1D2A6F` Navy, `#FF4F20` Orange, `#34B7F1` Sky, `#F7E1A0` Yellow, permukaan `#FFFFFF`), tanpa warna hard-coded lama yang bertabrakan di `maps.tsx`, `presensi-lokasi.tsx`, `aslab-lab.tsx`, dan `izin.tsx`.
    - Navigasi Praktikan memudahkan akses cepat ke **Peta Lab** dan **Tagihan Denda** (dengan indikator jumlah tagihan menunggu pembayaran).
    - Seluruh layar mendukung Flexbox responsif, safe area, konten scrollable, target sentuh `≥ 44–48dp`, tidak terpotong di lebar `360px` & `390px`, dan status selalu memakai ikon/teks (tidak warna saja).
    - Seluruh file dead code & artefak usang dibersihkan; `npx tsc --noEmit`, `npx expo lint`, `npm run test:unit`, dan `npm run test:payment` lulus 100%.

---

## 4. Spesifikasi Khusus Payment Gateway — Midtrans Snap Sandbox (Pengganti Xendit)

> **Catatan Penyesuaian dari SRS Referensi:** Kelompok 11 menggunakan Xendit Invoice API v2 melalui backend Express terpisah (`server/`). Pada proyek kita, **Dewa telah mengimplementasikan Midtrans Snap Sandbox di Firebase Cloud Functions v2 dan sudah memiliki Midtrans Sandbox Server Key**. Oleh karena itu, seluruh alur pembayaran **tetap menggunakan Midtrans Snap Sandbox** tanpa migrasi ke Xendit.

### 4.1 Perbandingan Penyesuaian Xendit (Kelompok 11) → Midtrans (Proyek Kita)

| Komponen | Referensi Kelompok 11 (Xendit) | Implementasi Final Kita (Midtrans) |
|---|---|---|
| **Provider & Mode** | Xendit Invoice API v2 (Test Mode) | **Midtrans Snap API & Core Status API (Sandbox)** |
| **Backend Server** | Node.js/Express terpisah (`server/`) | **Firebase Cloud Functions v2** (`functions/src/index.ts` & `midtrans.ts`, region `asia-southeast2`) |
| **Secret Management** | `.env` di server (`XENDIT_SECRET_KEY`, `XENDIT_WEBHOOK_TOKEN`) | Firebase Secret Manager **`MIDTRANS_SERVER_KEY`** (prefix wajib `SB-Mid-server-...`) & `functions/.secret.local` untuk emulator |
| **API Pembuatan Transaksi** | `POST /v2/invoices` → `invoice_url` | `POST https://app.sandbox.midtrans.com/snap/v1/transactions` → `{ token, redirect_url }` (expiry 30 menit) |
| **Verifikasi Webhook** | Header `x-callback-token` constant-time | **SHA-512 `signature_key`** (`order_id + status_code + gross_amount + ServerKey`) via `timingSafeEqual` **+ Re-verifikasi Server-to-Server** `GET https://api.sandbox.midtrans.com/v2/{orderId}/status` |
| **Tampilan Checkout di Mobile** | WebView / Browser `invoice_url` | `WebBrowser.openBrowserAsync(redirectUrl)` (Android/iOS) & `window.location.assign(redirectUrl)` (Web) |
| **Status Mapping** | `PAID`/`SETTLED` → `paid`, `EXPIRED`/`FAILED` → `expired`/`failed` | `settlement` / `capture` (kartu + `fraud_status: accept`) → `payments.status='success'`, `fines.status='paid'`; `expire`/`cancel`/`deny`/`failure` (setelah expiry) → `payments.status='failed'`, `fines.status='failed'` |

### 4.2 Alur Arsitektur Client – Server – Midtrans

```text
[Aplikasi Expo (Praktikan)]
        │  1. Callable: createPayment({ fineId }) + Firebase ID Token
        ▼
[Cloud Functions v2: createPayment]
        │  2. Validasi Auth UID == fine.uid, fine.status ∈ {pending, failed}
        │  3. Transaksi Firestore: klaim orderId (`MID-<uuid>`) + paymentLock + docs payments/{orderId}
        │  4. POST https://app.sandbox.midtrans.com/snap/v1/transactions (Basic Auth: MIDTRANS_SERVER_KEY)
        ▼
[Midtrans Snap Sandbox] ──► 5. Return { token, redirect_url } ──► [Expo buka Snap Checkout]
        │
        │  6. Praktikan menyelesaikan simulasi pembayaran (VA / QRIS / GoPay / Kartu Sandbox)
        │  7. Midtrans kirim HTTPS POST Webhook ke `midtransPaymentWebhook`
        ▼
[Cloud Functions v2: midtransPaymentWebhook]
        │  8. Verifikasi SHA-512 signature_key (timingSafeEqual)
        │  9. GET https://api.sandbox.midtrans.com/v2/{orderId}/status (verifikasi order, IDR, amount, status, fraud)
        │ 10. Transaksi atomik Firestore:
        │     - Update payments/{orderId} (status, paymentType, transactionId, transactionTime, paidAt)
        │     - Update fines/{fineId} (status: 'paid' | 'failed', activeOrderId: null)
        │     - Trigger onFineWritten -> refresh laboratories/{labId}/fineDaily/{YYYY-MM-DD}
        │     - Kirim Push Notification (`payment.success` / `payment.failed`) ke pemilik tagihan saja
        ▼
[Aplikasi Expo (Praktikan & Aslab)]
        └─► Listener onSnapshot memperbarui /tagihan, /riwayat-pembayaran, & /aslab-dashboard realtime
```

### 4.3 Daftar Periksa Konfigurasi Midtrans Sandbox (Dewa)
1. **Ambil Server Key Sandbox:** Dashboard Midtrans Sandbox → *Settings → Access Keys → Server Key* (`SB-Mid-server-...`).
2. **Jangan pernah simpan di klien Expo:** Tidak perlu `Client Key`, `Merchant ID`, atau `EXPO_PUBLIC_MIDTRANS_*` karena memakai Snap Hosted Redirect.
3. **Konfigurasi Backend:**
   - Lokal Emulator: simpan di `functions/.secret.local` (di-ignore Git).
   - Firebase Cloud: `firebase functions:secrets:set MIDTRANS_SERVER_KEY --project <PROJECT_ID>` lalu deploy bersih `firebase deploy --only functions`.
4. **Konfigurasi Webhook & Redirection di Dashboard Midtrans Sandbox:**
   - *Settings → Configuration → Payment Notification URL:* `https://asia-southeast2-<PROJECT_ID>.cloudfunctions.net/midtransPaymentWebhook`
   - *Settings → Snap Preference → System Settings → Redirection URLs:* isi Finish / Unfinish / Error dengan URL non-webhook (redirect tidak pernah dijadikan bukti lunas).
5. **Simulasi Pembayaran Uji:** Gunakan [Midtrans Sandbox Payment Simulator](https://simulator.sandbox.midtrans.com/) untuk menguji skenario:
   - Bayar sukses (VA/QRIS) → status berubah jadi `Lunas (terverifikasi)` & `paidAt` WIB tercatat.
   - Bayar gagal/kedaluwarsa → status berubah `Pembayaran gagal` dan praktikan bisa membuat sesi bayar ulang.
   - Tutup browser tanpa bayar → status tetap `Menunggu pembayaran` dan klik bayar lagi membuka order yang sama (idempoten).

---

## 5. Spesifikasi Khusus Geolocation & Peta Laboratorium Interaktif (Moses)

### 5.1 Keputusan Teknis Maps Renderer (Mengatasi GAP-01)
- **Masalah saat ini:** `src/features/maps-canvas.tsx` menggunakan `react-native-maps` tanpa `android.config.googleMaps.apiKey` di `app.json`, sehingga pada build Android (APK / dev client) peta Google Maps berisiko menampilkan kanvas kosong/putih, sementara pada target Web (`maps-canvas.web.tsx`) peta tidak menampilkan peta geografis interaktif.
- **Solusi Resmi yang Ditetapkan di SRS FIX (mengadopsi praktik terbaik Kelompok 11):**
  - **Standar Utama (Direkomendasikan):** Gunakan **Leaflet + OpenStreetMap** melalui `react-native-webview` (Android/iOS) dan `<iframe>` / Leaflet container (Web) pada `src/features/maps-canvas.tsx` & `src/features/maps-canvas.web.tsx` — **0 biaya API key**, berjalan 100% di Expo Go / Dev Build / APK / Web, mendukung marker custom (Device, Selected Lab, Active Lab, Inactive Lab), `<Circle>` radius presensi, klik marker 2 arah (`postMessage`), dan fokus kamera ke pengguna/lab.
  - **Opsi Cadangan (Hanya jika tim memiliki Google Maps API key aktif dengan billing):** Pertahankan `react-native-maps` dengan menyertakan `android.config.googleMaps.apiKey` melalui `app.config.js` + rebuild APK, dan pastikan tetap lolos uji tampil tile peta di perangkat fisik Android.

### 5.2 Kebijakan Validasi Lokasi & Akses Peta
- **Parameter Validasi:**
  - `MAX_ACCURACY_METERS = 500` meter (sinkron di `src/services/lokasi.ts`, `src/services/attendance-verification.ts`, dan `functions/src/attendance.ts`).
  - `MAX_LOCATION_AGE_MS = 60_000` ms (60 detik).
  - `DEFAULT_LOCATION_TIMEOUT_MS = 15_000` ms (15 detik).
- **Akses Peta Lintas Peran:**
  - **Praktikan:** melihat semua lab aktif/nonaktif, posisi diri, jarak, status dalam/luar radius, aktivitas lab, dan tombol shortcut ke `/presensi-lokasi?sessionId=...` bila sesi kelasnya sedang `dibuka`.
  - **Asprak:** melihat semua lab, posisi perangkat, serta aktivitas seluruh sesi berlangsung/berikutnya di lab tersebut.
  - **Aslab:** melihat peta persebaran lab mata kuliahnya, memverifikasi posisi marker & radius yang baru dikonfigurasi, dan pada `/aslab-lab` tersedia tombol **"Ambil Koordinat GPS Saat Ini"**.
- **Cleanup Wajib:** `useWatchLocation` wajib menghentikan `Location.watchPositionAsync` saat layar blur, aplikasi background, atau unmount.

---

## 6. Kontrak Model Data Cloud Firestore Final (Single Source of Truth)

Semua timestamp menggunakan `Timestamp` Firestore (`serverTimestamp()` saat tulis). Query lintas field berbeda yang membutuhkan composite index dihindari — pengurutan dilakukan di sisi klien.

### 6.1 Skema Koleksi Final

```text
users/{uid}
  name: string
  email: string
  role: "praktikan" | "asprak" | "aslab"
  classId: string | null                     // wajib untuk praktikan; null untuk asprak & aslab
  aslabCourses?: string[]                    // khusus aslab (diisi admin/seed); daftar mataKuliah wewenang aslab
  createdAt: Timestamp

users/{uid}/pushTokens/{deviceId}
  token: string                              // ExpoPushToken[...]
  platform: "android" | "ios" | "web"
  updatedAt: Timestamp

registrationRequests/{uid}                   // ditulis HANYA via Cloud Functions submitRegistration / reviewRegistration
  uid: string
  name: string
  email: string
  requestedRole: "praktikan" | "asprak"      // tidak pernah ditimpa saat review
  finalRole?: "praktikan" | "asprak" | null
  classId?: string | null
  status: "pending" | "approved" | "rejected"
  decidedBy?: string | null
  decidedAt?: Timestamp | null
  createdAt: Timestamp

classes/{classId}
  name: string
  createdAt: Timestamp

laboratories/{labId}
  name: string
  mataKuliah: string                         // mata kuliah tanggung jawab lab (scope Aslab)
  latitude: number | null                    // -90..90 (null sementara sebelum dilengkapi)
  longitude: number | null                   // -180..180
  radiusMeters: number | null                // > 0 && <= 500
  gracePeriodMinutes: number                 // integer >= 0
  lateFineAmount: number                     // integer >= 0 (rupiah bulat)
  active: boolean
  createdAt: Timestamp
  updatedAt: Timestamp

laboratories/{labId}/praktikan/{uid}
  uid: string
  name: string
  classId: string
  addedBy: string                            // uid aslab
  addedAt: Timestamp

laboratories/{labId}/asprak/{uid}
  uid: string
  name: string
  addedBy: string                            // uid aslab
  addedAt: Timestamp

laboratories/{labId}/fineDaily/{YYYY-MM-DD}  // ditulis HANYA oleh Cloud Function onFineWritten (WIB)
  totalAmount: number
  paidAmount: number
  pendingAmount: number
  totalCount: number

schedules/{scheduleId}
  classId: string
  course: string
  dayOfWeek: number                          // 1 (Senin) .. 7 (Minggu)
  startTime: string                          // "HH:MM"
  endTime: string                            // "HH:MM"
  room: string
  labId: string | null
  createdAt: Timestamp

sessions/{sessionId}
  classId: string
  scheduleId: string | null
  labId: string                              // lab aktual sesi
  title: string
  date: string                               // "YYYY-MM-DD"
  startTime: string                          // "HH:MM"
  endTime: string                            // "HH:MM"
  status: "belum_dibuka" | "dibuka" | "ditutup"
  openedAt: Timestamp | null
  closedAt: Timestamp | null
  createdBy: string                          // uid asprak
  asprakName: string                         // nama tampilan asprak pembuat sesi
  createdAt: Timestamp

sessions/{sessionId}/attendance/{uid}        // ditulis HANYA oleh Cloud Function recordAttendance
  uid: string
  name: string
  classId: string
  labId: string
  attendedAt: Timestamp
  verificationMethod: "geolocation"
  distanceMeters: number
  validatedAt: Timestamp
  onTime: boolean
  lateMinutes: number                        // 0 jika onTime == true; >= 1 jika terlambat

permissions/{sessionId}_{uid}                // 1 pengajuan per sesi per praktikan
  uid: string
  name: string
  classId: string
  sessionId: string
  sessionTitle: string
  reason: string                             // 10..300 karakter
  status: "menunggu" | "disetujui" | "ditolak"
  aiResult: {
    status: "predicted" | "unknown_vocabulary" | "empty_input" | "gagal"
    label: "positif" | "netral" | "negatif" | null
    model: "model-edom"
    experimental: true
  }
  decidedBy: string | null
  decidedAt: Timestamp | null
  createdAt: Timestamp

fines/{sessionId}_{uid}                      // ditulis HANYA oleh Cloud Functions (onAttendanceCreated / onPermissionUpdated / webhook)
  uid: string
  name: string
  sessionId: string
  labId: string
  sessionTitle: string
  attendancePath: string                     // "sessions/{sessionId}/attendance/{uid}"
  amount: number                             // rupiah bulat > 0
  status: "pending" | "paid" | "failed" | "dibatalkan"
  canceledReason: string | null
  activeOrderId: string | null               // "MID-<uuid>" saat checkout aktif
  paymentLock: { claimId: string; untilMs: number } | null
  createdAt: Timestamp
  updatedAt: Timestamp

payments/{orderId}                           // orderId = "MID-<uuid>", ditulis HANYA oleh Cloud Functions
  orderId: string
  fineId: string
  uid: string
  amount: number
  provider: "midtrans-sandbox"
  status: "pending" | "success" | "failed"
  checkoutToken?: string | null
  redirectUrl?: string | null
  paymentType: string | null
  transactionId?: string | null
  transactionTime: Timestamp | null
  paidAt?: Timestamp | null                  // diisi saat settlement/capture terverifikasi
  expiresAt: Timestamp                       // createdAt + 30 menit
  createdAt: Timestamp
  updatedAt?: Timestamp

pushDeliveries/{deliveryKey}                 // internal Cloud Functions untuk idempotensi push
  key: string
  createdAt: Timestamp
```

### 6.2 Artefak & Skema yang Dipensiunkan
- Koleksi `aggregates/fines` (`recomputeFinesAggregate` di `functions/src/attendance.ts` & `src/services/fines-aggregate.ts`): **dipensiunkan**, diganti sepenuhnya oleh `laboratories/{labId}/fineDaily/{YYYY-MM-DD}`.
- Artefak `functions/lib/xendit.js` dan `functions/lib/xendit.js.map`: **dihapus**.

### 6.3 Matriks Firestore Security Rules Final (`firestore.rules`)

| Koleksi / Subkoleksi | Hak Baca (`read`) | Hak Tulis (`write`) |
|---|---|---|
| `registrationRequests/{uid}` | `get`: pemilik `uid` atau `aslab`; `list`: `aslab` (hanya `status == 'pending'`) | **Ditolak semua dari klien** (hanya Cloud Functions `submitRegistration` & `reviewRegistration`) |
| `users/{uid}` | Pemilik `uid`, `asprak`, atau `aslab` | `create`/`delete`: ditolak; `update`: hanya `aslab` mengubah `classId` praktikan ke kelas valid; **perubahan `role` & `aslabCourses` dilarang dari klien** |
| `users/{uid}/pushTokens/{deviceId}` | Pemilik `uid` (memiliki app role) | Pemilik `uid` (memiliki app role) |
| `laboratories/{labId}` | `praktikan`, `asprak`, atau `aslab` sesuai `aslabCourses` | `create`/`update`: **hanya `aslab` sesuai `aslabCourses`** + validasi tipe/rentang field; `delete`: ditolak (gunakan `active: false`) |
| `laboratories/{labId}/praktikan/{uid}` & `.../asprak/{uid}` | `aslab` lab terkait, `asprak`, atau `praktikan` sendiri | **Hanya `aslab` lab terkait** |
| `laboratories/{labId}/fineDaily/{day}` | **Hanya `aslab` lab terkait** | **Ditolak dari klien** (hanya Cloud Functions) |
| `classes/{classId}` | Semua yang memiliki app role | `asprak` |
| `schedules/{scheduleId}` | `asprak`, `aslab` lab terkait, atau `praktikan` sesuai `classId` | `asprak` (disarankan validasi `labId` milik penugasan Asprak) |
| `sessions/{sessionId}` | `asprak`, `aslab` lab terkait, atau `praktikan` sesuai `classId` | `create`/`update`/`delete`: **hanya `asprak` yang terdaftar pada `laboratories/{labId}/asprak/{uid}`**; `asprakName` & `createdBy` immutable |
| `sessions/{id}/attendance/{uid}` | `asprak` lab terkait, atau `praktikan` dokumen `uid` sendiri | **Ditolak semua dari klien** (hanya Cloud Function `recordAttendance`) |
| `permissions/{sessionId}_{uid}` | `asprak`, atau `praktikan` milik sendiri | `create`: `praktikan` sendiri (validasi `reason` 10–300, `status == 'menunggu'`, sesi belum ditutup, `aiResult` valid); `update`: `asprak` hanya `status`/`decidedBy`/`decidedAt` dari `menunggu`; `delete`: ditolak |
| `fines/{fineId}` | `praktikan` pemilik `uid`, atau `asprak` lab sesi terkait (Aslab tidak membaca per-orang, hanya `fineDaily`) | **Ditolak semua dari klien** (hanya Cloud Functions) |
| `payments/{orderId}` | **Hanya `praktikan` pemilik `uid`** | **Ditolak semua dari klien** (hanya Cloud Functions) |
| `/{document=**}` | Ditolak | Ditolak |

---

## 7. Arsitektur Navigasi, Pemetaan Kode & Pembersihan Legacy

### 7.1 Peta Rute Aktif Final (`src/app/`)

| Grup Akses (`Stack.Protected`) | Rute Aktif | Fungsi Utama |
|---|---|---|
| **Publik / Belum Login** | `/login`, `/daftar` | Masuk akun & pendaftaran akun baru |
| **Menunggu Verifikasi** | `/status-pendaftaran` | Lengkapi nama/peran & pantau keputusan Aslab |
| **Aslab (`role === 'aslab'`)** | `/aslab`, `/aslab-lab`, `/aslab-bulk`, `/aslab-dashboard`, `/aslab-verifikasi`, **`/maps`** | Beranda, CRUD + Konfigurasi Lab & Anggota, Bulk Insert CSV, Dashboard + Keuangan, Verifikasi Pendaftaran, Peta Lab |
| **Asprak (`role === 'asprak'`)** | `/asisten`, `/asprak-sesi`, `/kelola`, `/rekap`, `/asisten-izin`, **`/maps`** | Beranda & Kelola Sesi Penugasan, CRUD Kelas/Jadwal/Sesi, Rekap Kehadiran & Keterlambatan, Review Izin Scoped, Peta Lab |
| **Praktikan (`role === 'praktikan'`)** | `/praktikan`, `/presensi-lokasi`, `/maps`, `/izin`, `/tagihan`, `/riwayat-pembayaran` | Beranda/Kalender/Rekap, Presensi GPS Khusus, Peta Lab, Pengajuan Izin + AI, Tagihan Denda Midtrans, Riwayat Pembayaran |

### 7.2 Pemetaan Implementasi Kode 1-ke-1 (`SRS-F01` s/d `SRS-F20`)

| Kode SRS | Pemilik | File Implementasi Utama | Fungsi / Komponen Kunci |
|---|---|---|---|
| **SRS-F01** | Dewa | `src/lib/firebase.ts`, `src/context/auth-context.tsx`, `src/context/auth-session.ts`, `src/services/auth.ts`, `src/features/auth/login.tsx` | `AuthProvider`, `useAuth`, `signIn`, `signOut`, `LoginScreen` |
| **SRS-F02** | Dewa | `functions/src/registration.ts`, `src/services/registration.ts`, `src/features/auth/registration.tsx`, `src/features/aslab-verifikasi.tsx` | `submitRegistration`, `reviewRegistration`, `RegisterScreen`, `RegistrationStatusScreen`, `AslabVerifikasi` |
| **SRS-F03** | Dewa | `src/app/_layout.tsx`, `src/lib/route-policy.ts`, `firestore.rules`, `src/types/index.ts` | `AuthenticatedNavigator`, `redirectFor`, `homeForRole`, Firestore Rules |
| **SRS-F04** | Moses | `src/features/aslab-home.tsx`, `src/features/aslab-lab.tsx`, `src/services/laboratorium.ts`, `src/services/aslab-sources.ts`, `src/hooks/use-aslab.ts` | `LabForm` (+ ambil GPS), `createAslabLaboratorium`, `updateAslabLaboratorium`, `setPresensiConfig` |
| **SRS-F05** | Moses | `src/features/aslab-members.tsx`, `src/features/aslab-member-transfer.tsx`, `src/features/aslab-bulk.tsx`, `src/services/aslab.ts`, `src/services/bulk-insert.ts`, `src/utils/template.ts` | `addLabMember` (+ lookup email & konfirmasi), `bulkAddMembers`, `bulkCreateLaboratories`, `movePraktikanToLab`, `downloadTemplate`, `pickCsvFile` |
| **SRS-F06** | Moses | `src/features/aslab-dashboard.tsx`, `src/hooks/use-dashboard.ts`, `src/services/aslab-sources.ts` | `AslabDashboardScreen`, `buildDashboardStats`, `aslabDashboard` (`fineDaily` hari/minggu/bulan) |
| **SRS-F07** | Moses | `src/features/asisten-kelola.tsx`, `src/features/praktikan.tsx`, `src/services/praktikum.ts`, `src/components/month-calendar.tsx` | `KelolaScreen`, `createClass`/`createSchedule`/`createSession` (`asprakName`), `MonthCalendar` |
| **SRS-F08** | Moses | `src/features/asprak-sesi.tsx`, `src/services/sesi.ts`, `src/hooks/use-sesi.ts` | `AsprakSesiScreen`, `subscribeAsprakWorkspace`, `openSession`, `closeSession` |
| **SRS-F09** | Moses | `src/features/rekap-kehadiran.tsx`, `src/services/keterlambatan.ts`, `src/hooks/use-keterlambatan.ts` | `RekapKehadiranContent`, `resolveAttendanceStatus`, `evaluateAttendanceLateness`, `buildSessionRecap` |
| **SRS-F10** | Moses | `src/app/izin.tsx`, `src/features/izin-praktikan.tsx`, `src/services/izin.ts`, `src/hooks/use-izin.ts` (+ `src/services/ai.ts` milik Dewa) | `IzinPraktikan`, `submitPermission`, `subscribeMyPermissions`, `classifyReason` |
| **SRS-F11** | Dewa | `src/features/izin-review.tsx`, `src/services/izin-review.ts`, `src/lib/izin-review-policy.ts`, `src/lib/izin-review-boot.test.mjs` | `IzinReviewScreen` (scoped), `decidePermission`, `aiReviewText` |
| **SRS-F12** | Moses | `src/app/presensi-lokasi.tsx`, `src/features/presensi-lokasi.tsx`, `src/services/presensi.ts` | `PresensiLokasiScreen`, `subscribeSessionById`, `subscribeLaboratoryById`, `subscribeMySessionAttendance` |
| **SRS-F13** | Moses & Dewa | `src/services/lokasi.ts`, `src/hooks/use-lokasi.ts`, `src/services/attendance-verification.ts`, `functions/src/attendance.ts`, `functions/src/index.ts` | `getCurrentLocation`, `evaluateLabProximity`, `markAttendanceWithLocation`, `verifyAndRecordAttendance`, `recordAttendance` (`recordTrustedAttendance`) |
| **SRS-F14** | Moses | `src/app/maps.tsx`, `src/features/maps.tsx`, `src/features/maps-canvas.tsx`, `src/features/maps-canvas.web.tsx`, `src/services/laboratorium.ts` | `MapsScreen`, `MapsCanvas` (Leaflet+OSM), `useWatchLocation`, `subscribeLabActivity` |
| **SRS-F15** | Dewa | `functions/src/index.ts`, `functions/src/helpers.ts`, `functions/src/attendance.ts` | `onAttendanceCreated`, `onPermissionUpdated`, `onFineWritten` (`refreshLabFineDay`), `evaluateAttendanceLateness` |
| **SRS-F16** | Dewa | `functions/src/index.ts`, `functions/src/midtrans.ts`, `src/services/pembayaran.ts`, `src/hooks/use-pembayaran.ts`, `src/features/tagihan.tsx` | `createPayment`, `createSnap`, `TagihanScreen`, `usePembayaran` |
| **SRS-F17** | Dewa | `functions/src/index.ts`, `functions/src/midtrans.ts`, `src/services/pembayaran.ts`, `src/features/riwayat-pembayaran.tsx` | `midtransPaymentWebhook`, `verifyNotice`, `getStatus`, `reconcileWebhook`, `checkPaymentStatus`, `RiwayatPembayaranScreen` |
| **SRS-F18** | Dewa | `functions/src/notifications.ts`, `functions/src/index.ts`, `src/services/notifications.ts`, `src/lib/notifications.ts`, `app.json` | `sendUserPush`, `sendTargetedGroupPush`, `resolveTargetedClassRecipients`, `registerPushToken`, `unregisterPushToken`, FCM V1 |
| **SRS-F19** | Dewa & Moses | `src/hooks/use-notifications.ts`, `src/components/notification-permission-notice.tsx`, `src/components/offline-banner.tsx`, `src/services/lokasi.ts` | `useNotifications` (+ In-App Banner), `NotificationPermissionNotice`, `OfflineBanner`, `openAppLocationSettings` |
| **SRS-F20** | Moses & Dewa | `src/constants/design.ts`, `src/components/presensi-ui.tsx`, `src/components/role-screen.tsx`, `src/features/*` | `Palette`, `Derived`, `UI`, `RoleScreen`, `RoleNav`, konsistensi tema seluruh layar |

### 7.3 Daftar Rute & File Legacy yang Wajib Dihapus / Dipensiunkan

| File / Path | Alasan Penghapusan | Pemilik Eksekusi |
|---|---|---|
| `functions/lib/xendit.js`, `functions/lib/xendit.js.map` | Artefak build Xendit lama (sudah diganti Midtrans) | **Dewa** |
| `src/services/fines-aggregate.ts` (+ `recomputeFinesAggregate` di `functions/src/attendance.ts`) | Mengakses `aggregates/fines` yang diblokir rules dan digantikan `fineDaily` | **Dewa** |
| `src/app/pindah-kelas.tsx`, `src/features/asisten-pindah-kelas.tsx` | Fitur Sprint 2 Asprak yang kini melanggar rules Sprint 4 (dialihkan ke Aslab) | **Dewa** |
| `src/app/laboratorium.tsx`, `src/features/laboratorium.tsx` | Fitur CRUD Lab Sprint 3 Asprak yang kini melanggar rules Sprint 4 (dialihkan ke Aslab) | **Dewa** |
| `src/app/explore.tsx` | Layar starter Expo yang tidak terpakai | **Dewa** |
| `src/features/asisten.tsx`, `src/features/asisten-rekap.tsx`, `src/features/praktikan-presensi.tsx`, `src/features/jadwal.tsx` | Layar lama Sprint 1–2 yang tidak lagi diimpor rute mana pun | **Moses** |
| `src/components/app-tabs.tsx`, `src/components/app-tabs.web.tsx` | Komponen tab starter Expo yang tidak terpakai (diganti `RoleNav`) | **Moses** |

---

## 8. Kebutuhan Non-Fungsional & Standar UI/UX Final

1. **Design System Tunggal (`docs/DESIGN.md` — PALETTE-3404D):**
   - Permukaan: `#FFFFFF` (kartu, sheet, bottom nav), latar layar `#F6F7FB`.
   - Warna merek & teks utama: **Navy `#1D2A6F`** (bukan hitam `#000000`), teks sekunder `#6A72A0` (kontras 4,64:1 AA).
   - Aksi utama / CTA / tab aktif / status Hadir: **Orange `#FF4F20`** (teks putih di atas orange wajib Bold `≥ 14sp`).
   - Informasi / GPS / chip Lab: **Sky `#34B7F1`** (tint `#E7F6FD`).
   - Highlight lembut / Izin / Terlambat / peringatan: **Soft Yellow `#F7E1A0`** (tint `#FCF3D9`).
2. **Responsivitas & Aksesibilitas:**
   - Wajib rapi dan tidak terpotong pada lebar layar `360px` dan `390px`.
   - Target sentuh minimal `44–48dp`, safe area (`react-native-safe-area-context`), semua layar panjang scrollable, keyboard tidak menutupi tombol submit.
   - Status tidak pernah dibedakan hanya melalui warna (wajib ikon/simbol + label teks Bahasa Indonesia).
3. **Reliabilitas & Performa:**
   - Seluruh listener `onSnapshot` dan watcher lokasi `watchPositionAsync` wajib di-`unsubscribe` / `remove()` saat unmount atau logout.
   - Setiap layar data wajib menangani 4 state: **loading**, **error (+ tombol coba lagi)**, **kosong (*empty state*)**, dan **terisi**.
   - Offline: tampilkan `OfflineBanner` dan tolak seluruh operasi tulis dengan pesan jelas.
4. **Keamanan:**
   - Nol secret (`MIDTRANS_SERVER_KEY`, service account, password akun Cloud) pada kode Expo, log, maupun Git.
   - Semua validasi kritis (presensi GPS, penerbitan denda, pembatalan denda, verifikasi pembayaran Midtrans, verifikasi registrasi) dijalankan di Cloud Functions & `firestore.rules`.

---

## 9. Panduan Skenario Demo End-to-End & Validasi Defensif

### 9.1 Enam Alur Demo Wajib

#### Alur 1 — Registrasi & Verifikasi Akun oleh Aslab (`SRS-F01`, `SRS-F02`, `SRS-F03`)
1. Pendaftar membuka `/daftar`, membuat akun baru, lalu di `/status-pendaftaran` mengisi nama & mengajukan peran `Asprak` (atau `Praktikan`).
2. **Aslab** menerima notifikasi `Pengajuan Registrasi Baru` dan membuka `/aslab-verifikasi`.
3. Aslab meninjau pengajuan, memilih peran akhir (`Praktikan` + pilih kelas valid, atau `Asprak`), mengonfirmasi persetujuan.
4. Akun pendaftar otomatis masuk ke beranda sesuai peran akhirnya; tutup dan buka ulang aplikasi → sesi tetap login.

#### Alur 2 — Manajemen Lab, Bulk/Single Insert, Pindah Lab & Dashboard Aslab (`SRS-F04`, `SRS-F05`, `SRS-F06`)
1. **Aslab** login, membuka `/aslab-lab`, membuat 1 lab via single insert, menggunakan tombol **"Ambil Koordinat GPS Saat Ini"**, mengisi radius (mis. `50 m`), grace period (mis. `10 menit`), dan denda (mis. `Rp 15.000`).
2. Aslab menambah 1 anggota via **email** → muncul preview **Nama & Kelas** untuk konfirmasi → simpan berhasil.
3. Aslab membuka `/aslab-bulk`, mengunduh 3 template CSV terpisah (Lab, Praktikan, Asprak), mengunggah CSV dengan 1 baris tidak lengkap → di review ScrollView, Aslab memperbaiki baris kosong, menolak 1 baris, menerima sisanya, lalu commit dan melihat laporan per baris.
4. Aslab memindahkan 1 praktikan dari Lab A ke Lab B tanpa memindahkan jadwal.
5. Aslab membuka `/aslab-dashboard` dan menguji filter **Hari**, **Minggu**, dan **Bulan** — angka lab, praktikan, sesi berlangsung/riwayat, dan agregat denda berubah sesuai data Firestore.

#### Alur 3 — Pengelolaan Sesi Asprak & Presensi GPS (`SRS-F07`, `SRS-F08`, `SRS-F09`, `SRS-F12`, `SRS-F13`)
1. **Asprak** login, melihat kelas/jadwal/sesi pada lab penugasannya, lalu menekan **Buka Sesi** + konfirmasi modal.
2. **Praktikan** menerima push notification `Sesi Praktikum Dibuka` dan melihat status berubah real-time menjadi `Dibuka`.
3. Praktikan membuka `/presensi-lokasi`, melihat koordinat, akurasi, jarak, dan status **Di dalam radius**, lalu menekan **Konfirmasi Presensi**.
4. Cloud Function `recordAttendance` memvalidasi dan menyimpan presensi; rekap Asprak (`/rekap`) langsung menampilkan praktikan tersebut sebagai **✔ Hadir (tepat waktu)** tanpa refresh.

#### Alur 4 — Peta Laboratorium Interaktif & Aktivitas Realtime (`SRS-F14`)
1. Pengguna (Praktikan / Asprak / Aslab) membuka `/maps`.
2. Peta Leaflet + OpenStreetMap tampil mulus menampilkan marker posisi perangkat (bergerak mengikuti GPS), marker laboratorium, dan lingkaran radius.
3. Pengguna memilih salah satu marker lab → tampil detail lab, jarak, status radius, serta daftar praktikum **Sedang Berlangsung** dan **Sesi Berikutnya** dari Firestore.
4. Saat Asprak membuka/menutup sesi atau Aslab mengubah radius, informasi di Peta langsung terbarui real-time.

#### Alur 5 — Pengajuan Izin, AI Lokal `model-edom` & Pembatalan Denda (`SRS-F10`, `SRS-F11`, `SRS-F15`)
1. **Praktikan** membuka `/izin`, memilih sesi yang belum ditutup, dan mengirim alasan (10–300 karakter). Model AI lokal `model-edom` menampilkan hasil sentimen pendukung (atau `"Klasifikasi tidak tersedia"` untuk kata tak dikenal, bukan `"netral"`).
2. **Asprak** membuka `/asisten-izin` (hanya melihat pengajuan lab penugasannya), membaca alasan + info AI pendukung, lalu menekan **Setujui**.
3. Praktikan menerima push notification `Pengajuan Izin: Disetujui` dan status berubah real-time.
4. Rekap Asprak menampilkan praktikan sebagai **✎ Izin (excused)** (bukan Hadir), dan jika sebelumnya sempat terbit denda pending untuk sesi tersebut, backend otomatis mengubahnya menjadi **Dibatalkan (Bebas Denda)**.

#### Alur 6 — Keterlambatan, Denda Otomatis & Pembayaran Midtrans Snap Sandbox (`SRS-F15`, `SRS-F16`, `SRS-F17`, `SRS-F18`)
1. Praktikan lain melakukan presensi GPS melewati `waktuMulai + gracePeriodMinutes`.
2. Backend mencatat kehadiran dengan `onTime: false` (**⏱ Terlambat +X menit**) dan `onAttendanceCreated` otomatis menerbitkan tepat **1 tagihan denda** + mengirim push notification `Tagihan Denda Keterlambatan`.
3. Praktikan membuka `/tagihan`, menekan **Bayar Rp ...** → backend `createPayment` menghasilkan URL **Midtrans Snap Sandbox** → aplikasi membuka halaman Snap Sandbox.
4. Praktikan menyelesaikan simulasi pembayaran (VA/QRIS) di Sandbox Simulator.
5. Webhook `midtransPaymentWebhook` memverifikasi signature SHA-512 + Midtrans Core GET Status API → memperbarui `payments.status = 'success'`, `fines.status = 'paid'`, memperbarui `fineDaily` Dashboard Aslab, dan mengirim push notification `Pembayaran Denda Berhasil`.
6. Praktikan membuka `/riwayat-pembayaran` → transaksi lengkap (sesi, lab, tanggal tagihan, tanggal bayar WIB, metode, nominal, status) tampil dan tetap ada setelah aplikasi ditutup dan dibuka ulang; status presensi tetap **Terlambat** (tidak berubah jadi tepat waktu).

### 9.2 Skenario Validasi Defensif Wajib (10 Kasus Uji Negatif)

1. **Presensi di luar radius / GPS tidak akurat (> 500m) / sesi ditutup:** ditolak oleh UI maupun Cloud Function `recordAttendance`.
2. **Presensi ganda / ketukan berulang:** dicegah oleh UI lock dan transaksi atomik backend (`already-exists`).
3. **Bypass Security Rules:** percobaan direct client write ke `attendance`, `fines`, `payments`, atau perubahan `role`/`laboratories` oleh non-Aslab ditolak `firestore.rules`.
4. **Duplikasi tagihan denda:** presensi terlambat berulang hanya menghasilkan tepat 1 dokumen `fines/{sessionId}_{uid}`.
5. **Webhook Midtrans palsu / signature salah:** `midtransPaymentWebhook` menolak dengan HTTP `403`.
6. **Tutup browser Midtrans tanpa bayar:** status tetap `pending`, klik bayar lagi memakai order sama (tidak membuat order ganda).
7. **Pembayaran gagal/kedaluwarsa:** tercatat `failed`, notifikasi tindak lanjut terkirim, praktikan dapat mencoba bayar ulang.
8. **Izin dengan kosakata tak dikenal model AI (`"asdfghjkl qwertzxcvb"`):** tetap tersimpan dengan `label: null` dan tampil `"Klasifikasi tidak tersedia"`, tetap dapat disetujui/ditolak Asprak.
9. **Izin lokasi / notifikasi ditolak & GPS dimatikan:** aplikasi tidak crash, menampilkan pesan + panduan + tombol Buka Pengaturan, serta in-app notice fallback.
10. **Kondisi Offline:** banner offline tampil, seluruh aksi tulis (presensi, buka/tutup sesi, CRUD lab, bayar denda) ditolak aman tanpa klaim sukses palsu.

---

## 10. Definition of Done (DoD) Rilis Final

Proyek dinyatakan **SELESAI & SIAP DEMO** apabila seluruh kriteria berikut terpenuhi 100%:
- [ ] Seluruh kebutuhan fungsional `SRS-F01` s/d `SRS-F20` terimplementasi dan diverifikasi pada perangkat/build target.
- [ ] Seluruh 6 Alur Demo End-to-End dan 10 Skenario Validasi Defensif berjalan mulus.
- [ ] Peta Laboratorium (`/maps`) tampil interaktif tanpa blank/error di Android maupun Web dan dapat diakses oleh Praktikan, Asprak, serta Aslab.
- [ ] Pembayaran denda **Midtrans Snap Sandbox** terverifikasi end-to-end (Checkout → Simulasi Bayar → Webhook / Rekonsiliasi Server → Status Lunas + Riwayat Persisten + Agregat Dashboard Aslab), tanpa artefak Xendit dan tanpa secret di klien/Git.
- [ ] Push notification tertarget berfungsi (beserta in-app banner fallback).
- [ ] `npx tsc --noEmit` lulus (**0 error**).
- [ ] `npx expo lint` / ESLint lulus (**0 error, 0 warning**).
- [ ] `npm run test:unit` lulus **100%** (0 fail) dan `npm run test:payment` lulus **100%** (0 fail).
- [ ] `node --test src/lib/firestore.rules.test.cjs` lulus **100%** pada Firebase Emulator.
- [ ] UI konsisten mengikuti `DESIGN.md` di lebar 360px & 390px tanpa teks terpotong atau dead code.
