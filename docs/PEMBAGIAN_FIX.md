# Pembagian Penugasan FIX (2 Orang: Moses & Dewa) — Eksekusi Perbaikan Total

**Acuan Utama:** [`docs/SRS_FIX.md`](./SRS_FIX.md) dan [`AGENTS.md`](../AGENTS.md)  
**Status:** **FINAL — Pembagian Eksklusif 2 Orang (Menggantikan pembagian 4 orang di `docs/PEMBAGIAN.md`)**  
**Anggota Pelaksana:** **Moses** & **Dewa**  
**Prinsip Utama:**
1. **GPS & Maps tetap 100% dihandle Moses** (termasuk perbaikan Maps Android/Web, akses peta lintas peran, tombol ambil GPS di lab, dan halaman presensi khusus).
2. **Payment Gateway tetap 100% dihandle Dewa menggunakan Midtrans Snap Sandbox** (BUKAN Xendit — memanfaatkan implementasi & Server Key Midtrans Sandbox yang sudah dimiliki Dewa).
3. **Zero File Overlap:** Setiap file di repository memiliki **tepat 1 pemilik** agar Moses dan Dewa bisa kerja paralel cepat malam ini tanpa konflik merge.
4. **Selesaikan semua temuan P0, P1, dan P2** dari audit `docs/SRS_FIX.md` hingga 0 error TypeScript, 0 error/warning lint, 100% tes lulus, dan 6 Alur Demo siap presentasi.

---

## 1. Ringkasan Pembagian Tanggung Jawab (Moses vs Dewa)

| Pengembang | Kode SRS (`SRS_FIX.md`) | Fokus Modul & Perbaikan Utama | Branch Kerja |
|---|---|---|---|
| **MOSES** | **SRS-F04, F05, F06, F07, F08, F09, F10, F12, F13 (Client/GPS), F14, F19 (Lokasi), F20 (Design System & Dead UI)** | 1. **GPS & Maps (Prioritas 1):** Perbaikan Maps Android & Web (migrasi Leaflet+OSM agar bebas API key blank/crash), buka UI Peta untuk semua peran, tombol Ambil GPS di Form Lab, hapus `markAttendance()` lama, finalisasi branch `feature/presensi-gps-peta`.<br>2. **Perbaikan Modul Aslab (eks Andiny):** Konfirmasi Nama+Kelas sebelum simpan Single Member email, tombol "Terima Semua Valid" & dukungan kolom `email` pada Bulk CSV, kelengkapan Dashboard Aslab.<br>3. **Modul Asprak & Praktikan:** Perbaiki encoding & layout `src/app/izin.tsx`, badge tagihan & akses Peta di Praktikan/Asprak/Aslab, verifikasi sesi & rekap keterlambatan.<br>4. **UI Final & Clean UI:** Penyeragaman tema ke `DESIGN.md` (`presensi-ui.tsx`, `maps.tsx`, `presensi-lokasi.tsx`, `aslab-lab.tsx`) + hapus dead code UI Sprint 1–2. | `fix/moses-gps-maps-ui` *(lanjut dari perubahan lokal `feature/presensi-gps-peta` setelah sync Fase 0)* |
| **DEWA** | **SRS-F01, F02, F03, F11, F13 (Backend), F15, F16, F17, F18, F19 (Notifikasi), F20 (Layar Dewa & QA)** | 1. **Fase 0 Fondasi & Security (Prioritas 1):** Hapus rute legacy Asprak (`/pindah-kelas`, `/laboratorium`, `/explore`), buka `/maps` untuk 3 peran di `_layout.tsx` & `route-policy.ts`, pasang dependency (`react-native-webview` jika Leaflet), selaraskan `Laboratory` di `src/types/index.ts`, finalisasi `firestore.rules`.<br>2. **Payment Gateway Midtrans Snap Sandbox (Prioritas 1):** Hapus artefak `functions/lib/xendit.*` & `aggregates/fines`, tambah rekonsiliasi aman server-to-server di `checkPaymentStatus`, verifikasi `/tagihan` & `/riwayat-pembayaran`, deploy Cloud Functions + pasang `MIDTRANS_SERVER_KEY` secret + Webhook URL Dashboard Midtrans Sandbox.<br>3. **Review Izin Scoped & Perbaikan Tes/Lint:** Filter `/asisten-izin` sesuai lab penugasan Asprak, hapus 2 ESLint warning (`require()` di `izin-review.tsx`), perbaiki **3 unit test gagal** (`izin-review-boot.test.mjs`).<br>4. **Push Notification & Release:** Tambah In-App Notification Banner fallback, konfigurasi `google-services.json` + FCM V1 (EAS), verifikasi seed & build APK demo. | `fix/dewa-payment-backend-core` |

---

## 2. Alur Git & Koordinasi Kerja Malam Ini

Repository: `https://github.com/GAMPANG-BANGET-NIH/PPK-D2-Pertemuan-6`  
Branch dasar & target PR resmi: **`main`** (`origin/main`)  
> **PERINGATAN PENTING:** **JANGAN** membuat branch dari `origin/dev`! Berdasarkan audit Git aktual, seluruh PR Sprint 4 (#22–#28) di-merge ke **`origin/main`**, sehingga `origin/dev` tertinggal **43 commit** di belakang `origin/main`. Semua branch kerja baru wajib berangkat dari **`origin/main`** dan target PR ke **`main`**.

### Aturan Git, Branching, Commit & Merge Anti-Conflict (Wajib)
- **Wajib 2 branch terpisah — DILARANG push langsung ke `main` secara bersamaan:**
  - Branch **Dewa:** `fix/dewa-payment-backend-core` (dibuat dari `origin/main` terbaru).
  - Branch **Moses:** `fix/moses-gps-maps-ui` (membawa commit perubahan lokal dari `feature/presensi-gps-peta` yang juga berbasis `origin/main`).
  - Integrasi ke `main` **selalu melalui Pull Request / merge branch masing-masing** (bukan push langsung ke `main` barengan).
- **Kepemilikan folder `docs/` (mencegah konflik dokumen):** File `docs/SRS_FIX.md` dan `docs/PEMBAGIAN_FIX.md` cukup di-commit dan di-merge ke `main` oleh **Moses saja** lewat branch kecil `docs/srs-pembagian-fix` pada awal sesi; Dewa cukup `git fetch origin` lalu branch dari `origin/main` dan tidak perlu mengedit file di `docs/`.
- **Agent AI DILARANG menjalankan `git add`, `git commit`, atau `git push`.** Moses dan Dewa melakukan staging, commit, push, dan merge secara manual setelah memeriksa `git diff --name-only`.
- **Anti-Overwrite & Hygiene Commit:**
  - Sebelum `git add`, jalankan `git status` dan pastikan **100% file yang di-stage masuk daftar kepemilikan sendiri** (Bagian 3.1 untuk Dewa, Bagian 3.2 untuk Moses). Jangan pernah pakai `git add .` secara membabi-buta jika ada file luar kepemilikan atau file rahasia.
  - Dilarang `git push --force`, dilarang push ke branch partner, dilarang commit `.env.local`, `.env.demo`, `functions/.secret.local`, service account, atau key rahasia.
  - **Hanya Dewa** yang boleh mengubah `package.json`, `package-lock.json`, `app.json`, `eas.json`, `firebase.json`, `firestore.rules`, `scripts/**`, dan `functions/**`.
  - Penambahan file unit test baru (`*.test.mjs`) oleh Moses tidak perlu mengedit `scripts/run-unit-tests.mjs` karena runner sudah *auto-discover* seluruh `*.test.mjs` di `src/`.
- **Aturan Jika Terjadi Conflict Tak Terduga:** Berhenti dulu, cek file mana yang bentrok (`git status`), **dilarang** memakai `--ours`/`--theirs` membabi-buta; pemilik sah file sesuai Bagian 3 yang menentukan isi final lalu partner menyetujui sebelum commit merge.
- **PENTING (Kondisi Lokal Moses Saat Ini):** Working tree lokal Moses saat ini berada di branch `feature/presensi-gps-peta` (basis `origin/main` `5999dff`) dengan 8 file termodifikasi (`maps-canvas.tsx`, `maps-canvas.web.tsx`, `maps.tsx`, `presensi-lokasi.tsx`, `lokasi.ts`, `lokasi.test.mjs`, `presensi.ts`, `presensi.test.mjs`), 1 file test baru (`maps-presensi.test.mjs`), dan 2 file dokumen (`docs/SRS_FIX.md`, `docs/PEMBAGIAN_FIX.md`). **Jangan `git checkout` / `git reset` sebelum commit perubahan tersebut** agar kerjaan sebelumnya tidak hilang!

### Langkah Perintah Git Aman (Siap Pakai)

**1. Langkah Awal — Moses (Push `docs/SRS_FIX.md` & `docs/PEMBAGIAN_FIX.md` ke `main` + amankan kerjaan GPS lokal):**
```bash
# A. Buat branch kerja baru Moses & amankan 8 file GPS/Maps lokal terlebih dahulu (JANGAN ikutkan docs/ dulu)
git checkout -b fix/moses-gps-maps-ui
git add src/features/maps-canvas.tsx src/features/maps-canvas.web.tsx src/features/maps.tsx src/features/presensi-lokasi.tsx src/features/maps-presensi.test.mjs src/services/lokasi.ts src/services/lokasi.test.mjs src/services/presensi.ts src/services/presensi.test.mjs
git commit -m "feat(maps-gps): checkpoint perbaikan presensi GPS dan peta lab"

# B. Buat branch khusus dokumen dari origin/main (2 file docs/ yang untracked otomatis ikut terbawa)
git checkout -b docs/srs-pembagian-fix origin/main
git add docs/SRS_FIX.md docs/PEMBAGIAN_FIX.md
git commit -m "docs: tambahkan SRS_FIX dan PEMBAGIAN_FIX untuk eksekusi 2 orang"
git push -u origin docs/srs-pembagian-fix
# -> Buka Pull Request `docs/srs-pembagian-fix` -> `main` di GitHub, lalu langsung Merge!

# C. Kembali ke branch kerja Moses & sinkronkan commit docs dari main
git checkout fix/moses-gps-maps-ui
git fetch origin
git merge origin/main
```

**2. Langkah Awal — Dewa (Begitu PR `docs/srs-pembagian-fix` di-merge ke `main`):**
```bash
git fetch origin
git checkout -b fix/dewa-payment-backend-core origin/main
# Sekarang Dewa punya docs/SRS_FIX.md, docs/PEMBAGIAN_FIX.md, dan kode Sprint 4 terbaru!
# Kerjakan Paket D0 (install react-native-webview, update _layout.tsx, route-policy.ts, types, rules, hapus legacy)
# Cek diff: git status && git diff --name-only
git push -u origin fix/dewa-payment-backend-core
# -> Buka PR -> merge ke `main` (Fase 0 selesai!)
```

**3. Langkah Sync Setelah Fase 0 Masuk ke `main` — Moses:**
```bash
git fetch origin
git merge origin/main
npm install   # sinkronkan react-native-webview yang baru dipasang Dewa
# Lanjutkan M1 (Maps Leaflet+OSM), M2, M3, M4 di branch `fix/moses-gps-maps-ui`
```

**4. Langkah Push & Merge Final (Fase 3):**
```bash
# Baik Moses maupun Dewa push ke branch masing-masing kapan pun (boleh bersamaan):
git push origin <nama-branch-sendiri>

# Sebelum buka PR final ke `main`, masing-masing wajib sync `origin/main` terbaru:
git fetch origin
git merge origin/main
npx tsc --noEmit
npx expo lint
npm run test:unit
npm run test:payment

# Urutan merge PR ke `main`: Dewa (PR final) -> Moses (sync origin/main lalu merge PR final) -> uji 6 Alur Demo!
```

### Urutan Eksekusi 4 Fase (Target Selesai Malam Ini)

```text
[FASE 0 — 30 Menit] Sinkronisasi Fondasi (Dewa dulu, Moses amankan branch)
  ├── Moses : Push `docs/srs-pembagian-fix` -> PR & merge ke `main`, lalu amankan
  │           kerjaan lokal di `fix/moses-gps-maps-ui` (mulai paralel M2/M3/M4)
  └── Dewa  : Pull `origin/main` -> kerjakan D0 di `fix/dewa-payment-backend-core`
              (route guard, hapus legacy, pasang react-native-webview, types, rules)
              -> PR & merge ke `main`, lalu Moses `git merge origin/main`

[FASE 1 — 90 Menit] Eksekusi Paralel Inti (Zero Overlap)
  ├── Moses : M1 (Maps Leaflet+OSM Android & Web + GPS + akses 3 peran)
  │           M2 (Aslab: tombol GPS lab, konfirmasi email single member, bulk CSV email & Terima Semua)
  └── Dewa  : D1 (Midtrans: hapus xendit.js, rekonsiliasi checkPaymentStatus, deploy & webhook Sandbox)
              D2 (Review Izin scoped Asprak + fix 2 lint warning + fix 3 unit test gagal)

[FASE 2 — 60 Menit] Polish, Notifikasi & Penyeragaman UI (Paralel)
  ├── Moses : M3 (Fix izin.tsx, shortcut Peta & badge Tagihan di Praktikan/Asprak/Aslab, Dashboard Aslab)
  │           M4 (Seragamkan tema DESIGN.md di presensi-ui/maps/presensi-lokasi/aslab + hapus dead UI)
  └── Dewa  : D3 (In-App Notification Banner fallback + setup google-services.json & FCM V1)
              D4 (Verifikasi seed demo + deploy final Rules & Cloud Functions)

[FASE 3 — 60 Menit] Integrasi, Pengujian Penuh & Gladi Demo Bersama
  └── Moses + Dewa:
      1. Merge PR branch Dewa -> `main`, lalu sync & merge PR branch Moses -> `main`
      2. Jalankan: `npx tsc --noEmit`, `npx expo lint`, `npm run test:unit`,
         `npm run test:payment`, `node --test src/lib/firestore.rules.test.cjs`
      3. Build APK preview / jalankan demo di perangkat fisik
      4. Uji penuh 6 Alur Demo + 10 Validasi Defensif (Bab 9 `SRS_FIX.md`)
```

---

## 3. Matriks Kepemilikan File Eksklusif (ZERO OVERLAP)

> **Aturan Keras:** Dilarang mengedit file di luar daftar milik sendiri. Jika ada kebutuhan perubahan di file partner, catat dan minta partner mengeksekusinya.

### 3.1 Daftar File Eksklusif — DEWA

| Kategori | File / Direktori Milik Dewa |
|---|---|
| **Konfigurasi & Dependency** | `package.json`, `package-lock.json`, `app.json`, `eas.json`, `firebase.json`, `firestore.rules`, `firestore.indexes.json`, `google-services.json` (lokal/build), `.env.example`, `.env.local` (lokal, tidak di-commit), `.gitignore` |
| **Backend Cloud Functions** | Seluruh `functions/**` (`functions/src/**`, `functions/test/**`, `functions/package.json`, pembersihan `functions/lib/xendit.*`) |
| **Scripts & Seed** | Seluruh `scripts/**` (`scripts/seed.mjs`, `scripts/demo-env.mjs`, `scripts/README.md`, dll.) |
| **Rute & Guard** | `src/app/_layout.tsx`, `src/app/index.tsx`, `src/app/login.tsx`, `src/app/daftar.tsx`, `src/app/status-pendaftaran.tsx`, `src/app/asisten-izin.tsx`, `src/app/aslab-verifikasi.tsx`, `src/app/tagihan.tsx`, `src/app/riwayat-pembayaran.tsx` |
| **Hapus Rute & Fitur Legacy** | `src/app/pindah-kelas.tsx`, `src/app/laboratorium.tsx`, `src/app/explore.tsx`, `src/features/asisten-pindah-kelas.tsx`, `src/features/laboratorium.tsx`, `src/services/fines-aggregate.ts` |
| **Tipe, Lib & Context Inti** | `src/types/**`, `src/lib/**`, `src/context/**`, `src/utils/errors.ts` |
| **Payment (Midtrans), Auth, AI, Push, Review Izin** | `src/services/auth.ts`, `src/services/registration.ts`, `src/services/ai.ts`, `src/services/izin-review.ts`, `src/services/pembayaran.ts`, `src/services/pembayaran.test.mjs`, `src/services/notifications.ts`, `src/services/notifications.test.mjs`, `src/services/attendance-verification.ts`, `src/services/attendance-verification.test.mjs`, `src/hooks/use-notifications.ts`, `src/hooks/use-pembayaran.ts`, `src/hooks/use-pembayaran.test.mjs`, `src/hooks/use-network.ts`, `src/features/auth/**`, `src/features/izin-review.tsx`, `src/features/aslab-verifikasi.tsx`, `src/features/aslab-verifikasi.test.mjs`, `src/features/tagihan.tsx`, `src/features/riwayat-pembayaran.tsx`, `src/features/payment-screens.test.mjs`, `src/components/offline-banner.tsx`, `src/components/notification-permission-notice.tsx`, `src/components/in-app-notification-banner.tsx` *(baru)* |

### 3.2 Daftar File Eksklusif — MOSES

| Kategori | File / Direktori Milik Moses |
|---|---|
| **GPS, Maps & Presensi Lokasi** | `src/app/maps.tsx`, `src/app/presensi-lokasi.tsx`, `src/features/maps.tsx`, `src/features/maps-canvas.tsx`, `src/features/maps-canvas.web.tsx`, `src/features/presensi-lokasi.tsx`, `src/features/maps-presensi.test.mjs`, `src/services/lokasi.ts`, `src/services/lokasi.test.mjs`, `src/services/presensi.ts`, `src/services/presensi.test.mjs`, `src/hooks/use-lokasi.ts`, `src/hooks/use-presensi.ts`, `src/components/lab-radius-diagram.tsx` |
| **Praktikan & Izin Praktikan** | `src/app/praktikan.tsx`, `src/app/izin.tsx`, `src/features/praktikan.tsx`, `src/features/izin-praktikan.tsx`, `src/services/izin.ts`, `src/hooks/use-izin.ts` |
| **Asprak Sesi, Kelola, Rekap & Keterlambatan** | `src/app/asisten.tsx`, `src/app/asprak-sesi.tsx`, `src/app/kelola.tsx`, `src/app/rekap.tsx`, `src/features/asprak-sesi.tsx`, `src/features/rekap-kehadiran.tsx`, `src/features/asisten-kelola.tsx`, `src/features/asisten-ui.tsx`, `src/features/asisten-crud.test.mjs`, `src/services/sesi.ts`, `src/services/sesi.test.mjs`, `src/services/praktikum.ts`, `src/services/praktikum-crud.test.mjs`, `src/services/keterlambatan.ts`, `src/services/keterlambatan.test.mjs`, `src/hooks/use-sesi.ts`, `src/hooks/use-praktikum.ts`, `src/hooks/use-keterlambatan.ts` |
| **Aslab Lab, Anggota, Bulk CSV & Dashboard** | `src/app/aslab.tsx`, `src/app/aslab-lab.tsx`, `src/app/aslab-bulk.tsx`, `src/app/aslab-dashboard.tsx`, `src/features/aslab-home.tsx`, `src/features/aslab-lab.tsx`, `src/features/aslab-members.tsx`, `src/features/aslab-member-transfer.tsx`, `src/features/aslab-bulk.tsx`, `src/features/aslab-dashboard.tsx`, `src/features/aktivitas-lab.tsx`, `src/services/aslab.ts`, `src/services/aslab-sources.ts`, `src/services/laboratorium.ts`, `src/services/bulk-insert.ts`, `src/hooks/use-aslab.ts`, `src/hooks/use-dashboard.ts`, `src/hooks/use-laboratorium.ts`, `src/utils/template.ts` |
| **Design System & Shell UI** | `src/constants/design.ts`, `src/components/presensi-ui.tsx`, `src/components/role-screen.tsx`, `src/components/month-calendar.tsx`, `src/components/user-header.tsx`, `src/features/w1-screens.test.mjs` |
| **Hapus Dead Code UI** | `src/features/asisten.tsx`, `src/features/asisten-rekap.tsx`, `src/features/praktikan-presensi.tsx`, `src/features/jadwal.tsx`, `src/components/app-tabs.tsx`, `src/components/app-tabs.web.tsx` |

### 3.3 Kontrak Antar-Developer (Wajib Dijaga Agar Tidak Breaking)

1. **Dewa → Moses:**
   - Di Fase 0, Dewa memasang `react-native-webview` (via `npx expo install react-native-webview`) agar Moses langsung bisa migrasi `maps-canvas.tsx` ke Leaflet + OpenStreetMap tanpa API key Google Maps.
   - Di Fase 0, Dewa membuka rute `/maps` untuk `aslab`, `asprak`, dan `praktikan` pada `src/app/_layout.tsx` & `src/lib/route-policy.ts`.
   - Di Fase 0, Dewa menjaga tipe export lama di `src/types/index.ts` tetap kompatibel sembari melengkapi `Laboratory` (`mataKuliah?`, `gracePeriodMinutes?`, `lateFineAmount?`, `latitude: number | null`, `longitude: number | null`, `radiusMeters: number | null`) — atau menambahkan field opsional agar kode existing tidak break saat transisi.
   - Signature `verifyAndRecordAttendance(user, sessionId, coords)` (`src/services/attendance-verification.ts`) dan `classifyReason(reason)` (`src/services/ai.ts`) tetap dipertahankan.
2. **Moses → Dewa:**
   - Saat menyeragamkan warna di `src/components/presensi-ui.tsx` dan `src/components/role-screen.tsx`, Moses **wajib mempertahankan semua nama export & props** yang dipakai layar Dewa (`Action`, `Chips`, `ConfirmDialogModal`, `FieldRow`, `Metrics`, `StatusPill`, `SurfaceCard`, `UI`, `sheet`, `RoleScreen`, `RoleNav`) agar layar `tagihan.tsx`, `riwayat-pembayaran.tsx`, `izin-review.tsx`, dan `aslab-verifikasi.tsx` otomatis ikut rapi tanpa error TypeScript!
   - Saat merapikan `src/services/sesi.ts`, Moses **wajib mempertahankan signature export `subscribeAsprakWorkspace` dan `subscribeAsprakLabScope`** karena dapat digunakan Dewa untuk mem-filter daftar izin per lab penugasan Asprak pada `src/features/izin-review.tsx`.

---

## 4. Rincian Tugas Teknis — DEWA (`fix/dewa-payment-backend-core`)

### Paket D0 — Fase 0: Fondasi, Route Guard, Dependency & Clean Legacy (KERJAKAN PERTAMA)
- [ ] **D0.1 — Pasang `react-native-webview` untuk Leaflet+OSM Maps:**
  - Jalankan `npx expo install react-native-webview` lalu `npx expo-doctor`.
  - Pastikan tidak ada konflik versi dengan Expo SDK 57.
- [ ] **D0.2 — Bersihkan Route Guard & Buka Akses `/maps` Lintas Peran:**
  - Edit `src/app/_layout.tsx` dan `src/lib/route-policy.ts`:
    - **HAPUS** rute legacy dari `asprak`: `/pindah-kelas`, `/laboratorium`.
    - **HAPUS** rute `/explore`.
    - **TAMBAHKAN** rute `/maps` pada `Stack.Protected` dan `allowedByRole` untuk **`asprak`** dan **`aslab`** (selain `praktikan` yang sudah ada).
  - Hapus file fisik: `src/app/pindah-kelas.tsx`, `src/app/laboratorium.tsx`, `src/app/explore.tsx`, `src/features/asisten-pindah-kelas.tsx`, `src/features/laboratorium.tsx`, `src/services/fines-aggregate.ts`.
  - Perbarui test `src/lib/route-policy.test.mjs` sesuai daftar rute baru.
- [ ] **D0.3 — Penyelarasan Tipe & Audit `firestore.rules`:**
  - Perbarui `Laboratory` di `src/types/index.ts` agar mencerminkan field Sprint 4 (`mataKuliah?: string`, `gracePeriodMinutes?: number | null`, `lateFineAmount?: number | null`, koordinat/radius dapat dicek dengan aman).
  - Audit `firestore.rules`:
    - Pertahankan keamanan ketat `attendance`, `fines`, `payments`, `registrationRequests`, `fineDaily`.
    - Periksa apakah `schedules` write sebaiknya juga membatasi `isAsprakForLab(labId)` jika `labId` ada.
    - Pastikan aturan baca `sessions` untuk `aslab`, `asprak`, dan `praktikan` konsisten dengan halaman `/maps` dan semua kasus uji `src/lib/firestore.rules.test.cjs` lulus 100%.
- [ ] **D0.4 — Merge Fase 0 ke `main`** agar Moses langsung bisa `git merge origin/main` dan mulai M1.

### Paket D1 — Payment Gateway Midtrans Snap Sandbox & Denda (`SRS-F15`, `SRS-F16`, `SRS-F17`)
- [ ] **D1.1 — Hapus Total Artefak Xendit & Agregat Usang:**
  - Hapus `functions/lib/xendit.js` dan `functions/lib/xendit.js.map`.
  - Hapus fungsi usang `recomputeFinesAggregate` (`aggregates/fines`) dari `functions/src/attendance.ts` dan pemanggilannya di `functions/src/index.ts` (cukup gunakan `onFineWritten` → `refreshLabFineDay` yang menulis `laboratories/{labId}/fineDaily/{YYYY-MM-DD}`).
  - Jalankan build bersih: hapus isi `functions/lib/` lalu jalankan `npm --prefix functions run build`.
- [ ] **D1.2 — Perkuat `checkPaymentStatus` dengan Rekonsiliasi Server-to-Server Aman:**
  - Saat ini `checkPaymentStatus` (`functions/src/index.ts:536–548`) hanya membaca status Firestore tanpa menghubungi Midtrans API.
  - Perkuat agar bila `fine.status` masih `pending`/`failed` dan `activeOrderId` valid serta `MIDTRANS_SERVER_KEY` terkonfigurasi, `checkPaymentStatus` dapat memanggil `reconcileWebhook(order, key)` (yang memanggil Midtrans Core `GET /v2/{orderId}/status` dari server dengan `MIDTRANS_SERVER_KEY`) sebelum mengembalikan status terbaru.
  - **Jaminan Keamanan:** Status final **tetap 100% dari verifikasi server Midtrans** (bukan klaim client), idempoten via transaksi yang sama dengan webhook, dan hanya mengirim push notification 1x (`deliveryKey`).
  - Perbarui & jalankan `npm run test:payment` — pastikan 100% test lulus!
- [ ] **D1.3 — Validasi UX Layar `/tagihan` & `/riwayat-pembayaran`:**
  - Cek `src/features/tagihan.tsx` & `src/features/riwayat-pembayaran.tsx`:
    - Pastikan tidak terpotong di lebar `360px` & `390px`.
    - Pastikan setelah kembali dari `WebBrowser.openBrowserAsync(redirectUrl)` di Android/iOS, tersedia panduan jelas untuk menekan **"Cek Status Pembayaran"** atau otomatis memicu pengecekan status server aman.
    - Pastikan `RiwayatPembayaranScreen` menampilkan terpisah: Nama Sesi, Nama Lab, Nominal, Status, Tanggal Tagihan, Waktu Pesanan Dibuat, Waktu Transaksi, Tanggal Bayar (WIB, hanya saat `success`), Metode Bayar, dan ID Pesanan.
- [ ] **D1.4 — Setup Live Midtrans Sandbox + Cloud Functions Deploy:**
  - Pastikan `MIDTRANS_SERVER_KEY` (Sandbox, prefix `SB-Mid-server-`) TIDAK ADA di repo, `.env.local` Expo, maupun APK.
  - Untuk demo emulator lokal: set di `functions/.secret.local` (di-ignore Git).
  - Untuk demo Cloud/HP fisik:
    1. `firebase functions:secrets:set MIDTRANS_SERVER_KEY --project <PROJECT_ID>`
    2. `firebase deploy --only firestore:rules,functions --project <PROJECT_ID>`
    3. Masuk ke **Dashboard Midtrans Sandbox → Settings → Configuration → Payment Notification URL**, isi: `https://asia-southeast2-<PROJECT_ID>.cloudfunctions.net/midtransPaymentWebhook`.
    4. Uji 1 transaksi nyata di **Midtrans Sandbox Simulator** (bayar VA/QRIS → webhook masuk HTTP 200 → `fines.status === 'paid'`, `payments.status === 'success'`, `fineDaily` terupdate, riwayat bertahan setelah app restart).

### Paket D2 — Review Izin Scoped, Fix 3 Failing Test & 2 Lint Warning (`SRS-F11`)
- [ ] **D2.1 — Hilangkan 2 ESLint Warning di `src/features/izin-review.tsx`:**
  - Ganti `require('../components/role-screen')` & `require('../components/presensi-ui')` (baris 101–102) dengan static import atau pemisahan komponen/test yang bersih sehingga `eslint src` menghasilkan **0 error dan 0 warning**.
- [ ] **D2.2 — Batasi Review Izin Sesuai Penugasan Lab Asprak:**
  - Pada `src/features/izin-review.tsx` (dan/atau `src/services/izin-review.ts`), filter daftar pengajuan izin sehingga Asprak hanya melihat dan memutuskan izin yang `sessionId`-nya termasuk dalam sesi laboratorium penugasan Asprak (`laboratories/{labId}/asprak/{uid}`), konsisten dengan `PendingLeaveCard` di Beranda Asprak.
  - Pastikan label AI tetap tampil eksplisit sebagai *"info pendukung — saran bukan keputusan akhir"* dan `label === null` tampil *"Klasifikasi tidak tersedia"* (bukan `"netral"`).
- [ ] **D2.3 — Perbaiki 3 Unit Test Gagal di `src/lib/izin-review-boot.test.mjs`:**
  - Investigasi dan perbaiki error ESM/CJS loader (`Unexpected token 'typeof'` dari `@react-native-community/netinfo` & `react-native-web` pada lines 44, 62, 71) menggunakan mock/loader register yang tepat atau isolasi unit test sehingga **`npm run test:unit` lulus 100% (0 fail)**.

### Paket D3 — Push Notification, FCM V1 & In-App Notification Fallback (`SRS-F18`, `SRS-F19`)
- [ ] **D3.1 — Tambah In-App Notification Banner Fallback:**
  - Buat `src/components/in-app-notification-banner.tsx` dan pasang di `src/app/_layout.tsx` menggunakan `lastNotification` dari `useNotifications(user)`.
  - Saat notifikasi tiba ketika aplikasi sedang terbuka (foreground) atau ketika notifikasi sistem dibatasi, tampilkan banner modern (palet `DESIGN.md`: Navy/Sky/Orange) berisi judul, isi pesan, dan tombol tutup.
- [ ] **D3.2 — Konfigurasi FCM V1 & `google-services.json` untuk Android Fisik:**
  - Ikuti prosedur `scripts/README.md` (poin Verifikasi FCM):
    1. Unduh `google-services.json` untuk package `com.morell29.Praktikum6PPK094` dan set `expo.android.googleServicesFile: "./google-services.json"` di `app.json`.
    2. Pastikan Cloud Messaging API (V1) aktif dan unggah Service Account FCM V1 ke EAS melalui `npx eas-cli@latest credentials -p android`.
    3. Uji penerimaan notifikasi pada HP Android fisik (foreground & background) untuk event: sesi dibuka, sesi ditutup, jadwal berubah, izin diputuskan, denda dibuat, pembayaran sukses, dan registrasi baru (ke Aslab), serta verifikasi akun non-sasaran **tidak** menerima notifikasi.

### Paket D4 — Verifikasi Seed, Integrasi Cloud & Build APK Demo
- [ ] **D4.1 — Verifikasi Seed & Data Demo:**
  - Pastikan `scripts/seed.mjs` menghasilkan data lengkap (Aslab dengan `aslabCourses`, 2+ lab aktif berkoordinat & `gracePeriodMinutes`/`lateFineAmount`, Asprak tertaut di `laboratories/{id}/asprak`, Praktikan tertaut di `laboratories/{id}/praktikan`, sesi demo, tagihan pending + lunas, dan dokumen `fineDaily` agar Dashboard Aslab langsung berisi angka yang akurat).
- [ ] **D4.2 — Build Preview APK (Jika Demo di HP Fisik Cloud):**
  - Pastikan `.env` build memakai Firebase Cloud (bukan mode emulator), jalankan `npx eas-cli@latest build -p android --profile preview` setelah integrasi Fase 3 selesai.

---

## 5. Rincian Tugas Teknis — MOSES (`fix/moses-gps-maps-ui`)

### Paket M0 — Amankan Pekerjaan Lokal Saat Ini (KERJAKAN PERTAMA)
- [ ] **M0.1 — Amankan Branch Lokal `feature/presensi-gps-peta`:**
  - Periksa `git status` dan `git diff` pada 8 file + `src/features/maps-presensi.test.mjs` yang sudah dikerjakan.
  - Commit rapi secara manual di branch `feature/presensi-gps-peta` (atau pindahkan ke branch `fix/moses-gps-maps-ui`).
  - Begitu Dewa selesai merge **Fase 0 (D0)** ke `main`, lakukan `git fetch origin` lalu `git merge origin/main` ke branch kerja Moses agar mendapat `react-native-webview`, route `/maps` lintas peran, dan update `src/types/index.ts`.

### Paket M1 — GPS, Halaman Presensi Khusus & Peta Laboratorium Interaktif (`SRS-F12`, `SRS-F13`, `SRS-F14`)
- [ ] **M1.1 — Perbaikan Kritis Kanvas Peta ke Leaflet + OpenStreetMap (Bebas API Key Blank/Crash):**
  - Perbarui `src/features/maps-canvas.tsx` (Android/iOS memakai `WebView` dari `react-native-webview` yang merender Leaflet JS + tile OpenStreetMap) dan `src/features/maps-canvas.web.tsx` (Web memakai `<iframe>` Leaflet + OpenStreetMap sehingga Web juga menampilkan peta interaktif sungguhan!).
  - Fitur wajib pada kanvas peta Leaflet+OSM:
    - Marker **Lokasi Perangkat** (dot biru `#34B7F1`/`#2563EB` dengan halo) diperbarui dinamis lewat `injectJavaScript` / `postMessage` saat `userLocation` berubah (tanpa reload seluruh peta!).
    - Marker **Laboratorium** dari Firestore: lab terpilih (`#FF4F20` Orange), lab aktif lain (`#1D2A6F` Navy), lab nonaktif (`#A5AAC5` abu).
    - **Lingkaran Radius Presensi (`L.circle`)** sesuai `lab.radiusMeters` (visualisasi area, bukan bukti otorisasi).
    - **Interaksi Klik Marker 2 Arah:** klik marker lab di Leaflet mengirim `postMessage({ type: 'select_lab', labId })` ke React Native → memanggil `onSelectLab(labId)` dan membuka detail + aktivitas lab di panel bawah.
    - **Fokus Kamera:** `focusTarget` memanggil `map.flyTo([lat, lon], 17)` saat tombol *"Pusatkan ke Posisi Saya"* atau *"Pusatkan ke Lab"* ditekan.
    - **Legenda visual** dan **fallback non-blocking** saat offline / tile peta gagal dimuat (daftar chip lab tetap dapat dipilih).
- [ ] **M1.2 — Peta Lab Lintas Peran (`src/features/maps.tsx`):**
  - Pastikan `MapsScreen` bekerja mulus untuk **`praktikan`**, **`asprak`**, dan **`aslab`**:
    - Pada `<RoleScreen role={user.role} ...>`, tampilkan navigasi sesuai peran pengguna yang login.
    - Hilangkan error noise `permission-denied`: untuk `praktikan`, langsung gunakan `subscribeMySessions(user.classId, ...)` (atau query sah sesuai rules) alih-alih menembak `subscribeLabActivity` yang pasti ditolak rules dulu.
    - Tampilkan tombol *"Buka Presensi Sesi Ini →"* hanya untuk `praktikan` pada sesi kelasnya; tampilkan tombol *"Ubah Konfigurasi Lab →"* (`/aslab-lab?labId=...`) untuk `aslab` pada lab mata kuliahnya.
  - Tambahkan pintasan menuju `/maps` pada:
    - Beranda Asprak (`src/features/asprak-sesi.tsx` — Quick Actions / kartu Peta Lab).
    - Beranda Aslab (`src/features/aslab-home.tsx` & detail lab `src/features/aslab-lab.tsx` — tombol *"Lihat di Peta Lab"*).
- [ ] **M1.3 — Finalisasi Halaman Presensi GPS & Hapus Legacy Direct Write:**
  - Di `src/services/presensi.ts`: **hapus fungsi `markAttendance()`** (baris 375–423, direct client write Sprint 2 yang sudah diblokir `firestore.rules`); pastikan tidak ada pemanggil tersisa (`use-presensi.ts` jika masih mengimpor `markAttendance`, hapus juga eksposurnya).
  - Di `src/features/presensi-lokasi.tsx`: gunakan `MapsCanvas` Leaflet+OSM baru untuk mini-map radius di Android & Web, pastikan semua kondisi error (`permission_denied`, `permission_blocked`, `gps_disabled`, `timeout`, `accuracy_too_low`, `stale_location`, `outside_radius`, `offline`, duplikat) tertangani rapi dengan tombol **Coba Ambil Lokasi Lagi** dan **Buka Pengaturan**.
  - Pastikan `src/services/lokasi.test.mjs`, `src/services/presensi.test.mjs`, dan `src/features/maps-presensi.test.mjs` semua lulus!

### Paket M2 — Perbaikan Modul Aslab: Form GPS, Konfirmasi Email, Bulk CSV & Dashboard (`SRS-F04`, `SRS-F05`, `SRS-F06`)
- [ ] **M2.1 — Tombol "Ambil Koordinat GPS Saat Ini" di Form Lab (`src/features/aslab-lab.tsx`):**
  - Pada `LabForm`, tambahkan tombol **"Ambil Koordinat GPS Saat Ini"** di dekat field Latitude & Longitude.
  - Saat ditekan: memanggil `getCurrentLocation()` (`src/services/lokasi.ts`), menampilkan state loading, mengisi `latitude` & `longitude` otomatis (6 desimal), dan menampilkan pesan error ramah jika GPS mati / izin ditolak.
- [ ] **M2.2 — Konfirmasi Nama & Kelas pada Single Insert Anggota (`src/features/aslab-members.tsx`):**
  - Ubah alur tombol tambah anggota menjadi **2 langkah sesuai hasil audit demo**:
    1. Aslab mengisi **email** lalu menekan **"Cari Akun"** → query `users` by email → validasi akun ditemukan, tidak ambigu, dan peran cocok (`praktikan`/`asprak`).
    2. Tampilkan **kartu/modal konfirmasi** berisi **Nama Lengkap, Email, Peran, dan Kelas** (untuk praktikan) + lab tujuan → setelah Aslab menekan **"Ya, Tambahkan"**, barulah memanggil `addLabMember(...)`.
- [ ] **M2.3 — Perbaikan Bulk Insert CSV (`src/features/aslab-bulk.tsx`, `src/services/bulk-insert.ts`, `src/services/aslab.ts`, `src/utils/template.ts`):**
  - Tambahkan tombol **"Terima Semua Baris Valid"** pada tahap Review ScrollView agar Aslab bisa langsung menyetujui semua baris tanpa error dalam 1 klik (tetap bisa edit inline / tolak per baris).
  - Untuk bulk **`praktikan`** dan **`asprak`**, perbarui template CSV & parser agar mendukung identifikasi via **`email`** (kolom `email` sebagai cara utama yang manusiawi saat demo — saat review/commit otomatis lookup ke koleksi `users` untuk mengisi `uid`, `name`, `classId` valid — sambil tetap mendukung `uid` jika file CSV lama digunakan).
  - Uji unduh 3 template CSV terpisah (`template_laboratorium.csv`, `template_praktikan.csv`, `template_asprak.csv`), upload file CSV valid & sebagian invalid, edit inline, tolak 1 baris, dan commit.
- [ ] **M2.4 — Lengkapi Dashboard Keberlangsungan Aslab (`src/features/aslab-dashboard.tsx`, `src/hooks/use-dashboard.ts`, `src/services/aslab-sources.ts`):**
  - Pastikan Dashboard menampilkan: total lab (aktif/nonaktif), total praktikan, status setiap lab beserta koordinat/radius, **jadwal praktikum berlangsung & mendatang** (waktu + lab), riwayat sesi selesai, dan **Agregat Keuangan Denda** dengan filter **Hari / Minggu / Bulan**.
  - Pastikan semua kondisi loading, error, kosong, offline, dan cleanup listener berjalan sempurna.

### Paket M3 — Perbaikan Modul Asprak & Praktikan (`SRS-F07`, `SRS-F08`, `SRS-F09`, `SRS-F10`)
- [ ] **M3.1 — Perbaiki `src/app/izin.tsx`:**
  - Perbaiki karakter encoding rusak `â†  Ganti Sesi` → `← Ganti Sesi`.
  - Bungkus tampilan pemilih sesi (saat dibuka tanpa `?sessionId`) menggunakan `<RoleScreen role="praktikan" title="Pilih Sesi Izin" active="jadwal" back>` agar tampil seragam dengan bottom nav dan palet `DESIGN.md`.
- [ ] **M3.2 — Perkuat Akses Navigasi Praktikan & Asprak (`src/features/praktikan.tsx`, `src/features/asprak-sesi.tsx`, `src/components/role-screen.tsx`):**
  - Pada Beranda Praktikan (`praktikan.tsx`): tampilkan badge mencolok pada kartu/quick-action **Tagihan** jika `standing.unpaidFines.length > 0`, dan pastikan shortcut **Peta Lab** mudah diakses langsung dari Beranda (bukan hanya tersembunyi di menu Lainnya).
  - Pada Asprak (`asprak-sesi.tsx` & `asisten-kelola.tsx`): pastikan **tidak ada** tautan/tombol menuju rute legacy `/pindah-kelas` atau `/laboratorium`, dan tambahkan shortcut menuju `/maps`.
  - Verifikasi rekap kehadiran (`rekap-kehadiran.tsx` & `keterlambatan.ts`): 4 status (**✔ Hadir (tepat waktu)**, **⏱ Terlambat (+X menit)**, **✎ Izin (excused)**, **○ Belum hadir**) tampil jelas dan real-time.

### Paket M4 — Penyeragaman UI `DESIGN.md` & Hapus Dead Code UI (`SRS-F20`)
- [ ] **M4.1 — Selaraskan Palet `src/components/presensi-ui.tsx` ke `DESIGN.md` (`src/constants/design.ts`):**
  - Migrasi konstanta warna `UI` di `presensi-ui.tsx` dari biru lama (`#1E53A9`, `#2F67BE`, `#DCFCE7`, `#FEE2E2`) ke token resmi `src/constants/design.ts`:
    - Primary / Brand / Ink: **Navy `#1D2A6F`** (`navyDark: '#162053'`), teks sekunder `#6A72A0`, disabled `#A5AAC5`.
    - CTA / Active Tab / Hadir: **Orange `#FF4F20`** (`orangeDark: '#E0461C'`, `orangeTint: '#FFEDE9'`).
    - Info / GPS / Lab Chip: **Sky `#34B7F1`** (`skyTint: '#E7F6FD'`).
    - Warning / Izin / Terlambat: **Soft Yellow `#F7E1A0`** (`yellowTint: '#FCF3D9'`).
    - Permukaan: `#FFFFFF`, canvas `#F6F7FB`, border `#EDEEF3`.
  - **Jaga seluruh nama export & props** agar semua layar milik Dewa (`tagihan.tsx`, `riwayat-pembayaran.tsx`, `izin-review.tsx`, `aslab-verifikasi.tsx`) langsung ikut seragam tanpa breaking change!
- [ ] **M4.2 — Bersihkan Warna Hard-Coded di Layar Moses:**
  - Selaraskan warna di `src/features/maps.tsx`, `src/features/presensi-lokasi.tsx`, `src/features/aslab-lab.tsx`, dan `src/features/asisten-ui.tsx` agar memakai `Palette`/`Derived` (`design.ts`) atau `UI` (`presensi-ui.tsx`), dengan tetap menjaga kontras WCAG AA/AAA dan simbol+teks pada setiap badge.
- [ ] **M4.3 — Hapus Dead Code UI Sprint 1–2:**
  - Hapus file yatim yang sudah tidak direferensikan di mana pun:
    - `src/features/asisten.tsx`
    - `src/features/asisten-rekap.tsx`
    - `src/features/praktikan-presensi.tsx`
    - `src/features/jadwal.tsx`
    - `src/components/app-tabs.tsx`
    - `src/components/app-tabs.web.tsx`

---

## 6. Checklist Pengujian Wajib Sebelum Merge & Presentasi

### 6.1 Checklist Mandiri — DEWA
- [ ] `npm --prefix functions run build` bersih dan **tidak ada** `functions/lib/xendit.*`.
- [ ] `npm run test:payment` lulus **100%** (termasuk skenario rekonsiliasi `checkPaymentStatus` aman).
- [ ] `npm run test:unit` lulus **100%** (0 fail — 3 tes `izin-review-boot.test.mjs` sudah diperbaiki).
- [ ] `node --test src/lib/firestore.rules.test.cjs` lulus **100%**.
- [ ] `npx tsc --noEmit` lulus (**0 error**) dan ESLint lulus (**0 error, 0 warning**).
- [ ] Rute `/pindah-kelas`, `/laboratorium`, `/explore` sudah hilang; `/maps` dapat dibuka `praktikan`, `asprak`, dan `aslab`.
- [ ] Review izin `/asisten-izin` hanya menampilkan izin dari lab penugasan Asprak.
- [ ] Midtrans Snap Sandbox diuji end-to-end: bayar sukses → status `paid` + `paidAt` WIB + `fineDaily` terupdate + notifikasi sampai ke pemilik tagihan saja; webhook palsu ditolak 403; tidak ada secret di klien/Git.
- [ ] In-App Notification Banner tampil saat notifikasi foreground/fallback, dan FCM V1/`google-services.json` siap untuk build APK Android fisik.

### 6.2 Checklist Mandiri — MOSES
- [ ] Peta `/maps` (Leaflet + OpenStreetMap) tampil interaktif penuh di **Android DAN Web** tanpa layar blank/API key error, dengan pembeda visual jelas (lokasi perangkat, marker lab, lingkaran radius) & legenda.
- [ ] `/maps` berfungsi pada akun `praktikan`, `asprak`, dan `aslab`; memilih marker menampilkan jarak, status radius, dan aktivitas lab berlangsung/berikutnya secara real-time; watcher lokasi berhenti saat blur/unmount.
- [ ] `/presensi-lokasi` memvalidasi dalam/luar radius, GPS mati, izin ditolak/diblokir, akurasi `> 500 m`, lokasi basi, offline, dan klik ganda; tidak ada lagi fungsi `markAttendance()` direct write.
- [ ] `/aslab-lab`: tombol **"Ambil Koordinat GPS Saat Ini"** mengisi lat/lon otomatis dan tersimpan ke Firestore.
- [ ] `/aslab-lab?view=members`: tambah anggota via email menampilkan preview & konfirmasi **Nama + Kelas** sebelum simpan.
- [ ] `/aslab-bulk`: 3 template CSV unduhan terpisah berfungsi, review ScrollView mendukung edit inline + accept/deny + **"Terima Semua Valid"** + dukungan email untuk praktikan/asprak, dan mutasi praktikan antar-lab berjalan tanpa ubah jadwal.
- [ ] `/aslab-dashboard`: metrik lab, praktikan, jadwal berlangsung/mendatang, riwayat kegiatan, dan agregat denda berubah sesuai filter Hari/Minggu/Bulan.
- [ ] `/izin` bebas karakter encoding rusak (`← Ganti Sesi`) dan memakai `<RoleScreen>`.
- [ ] Seluruh layar seragam mengikuti palet `DESIGN.md` (`#1D2A6F`, `#FF4F20`, `#34B7F1`, `#F7E1A0`), rapi di lebar `360px` & `390px`, dan dead code UI sudah dihapus.
- [ ] `npx tsc --noEmit`, ESLint, dan semua unit test modul Moses (`lokasi.test.mjs`, `presensi.test.mjs`, `maps-presensi.test.mjs`, `sesi.test.mjs`, `keterlambatan.test.mjs`, `praktikum-crud.test.mjs`, `asisten-crud.test.mjs`) lulus 100%.

### 6.3 Pengujian Integrasi Lintas Modul (Moses + Dewa Bersama di Fase 3)
1. **Aslab (Moses) → Peta & Presensi (Moses) → Backend (Dewa):** Aslab ubah koordinat/radius/grace period/nominal denda lab → Peta langsung memperbarui lingkaran radius → Praktikan presensi terlambat dalam radius → Backend Dewa menerbitkan tepat 1 denda sesuai nominal baru.
2. **Payment Midtrans (Dewa) → Rekap (Moses) & Dashboard (Moses):** Praktikan bayar denda via Midtrans Sandbox → webhook/rekonsiliasi Dewa ubah status `paid` → Riwayat pembayaran (Dewa) tampil lunas, status kehadiran di Rekap Asprak (Moses) **tetap Terlambat**, dan agregat keuangan Dashboard Aslab (Moses) otomatis bertambah pada filter Hari/Minggu/Bulan.
3. **Izin (Moses) → Review Izin (Dewa) → Rekap & Denda (Moses + Dewa):** Praktikan ajukan izin → AI lokal Dewa memberi label → Asprak setujui di `/asisten-izin` → Praktikan menerima push notification Dewa → Rekap Asprak (Moses) menandai **Izin (excused)** dan denda pending otomatis **Dibatalkan**.
4. **Sesi (Moses) → Push Notification (Dewa) → Peta (Moses):** Asprak buka & tutup sesi → Praktikan kelas terkait menerima push/in-app notification (kelas lain tidak menerima) → aktivitas di Peta Lab langsung berubah real-time.

---

## 7. Panduan Cepat untuk Agent AI Saat Membantu Moses / Dewa

Jika Moses atau Dewa menggunakan Agent AI malam ini untuk mengeksekusi tugas di atas, berikan instruksi awal singkat ini agar eksekusi tetap rapi dan bebas konflik:
- **Untuk Agent Moses:** *"Baca `AGENTS.md`, `docs/SRS_FIX.md`, dan `docs/PEMBAGIAN_FIX.md` bagian MOSES. Kerjakan HANYA file pada Bagian 3.2 (file eksklusif Moses). Jangan sentuh `package.json`, `app.json`, `firestore.rules`, `functions/**`, atau file milik Dewa. Jangan jalankan `git add/commit/push`. Jalankan `npx tsc --noEmit`, ESLint, dan unit test terkait sebelum selesai."*
- **Untuk Agent Dewa:** *"Baca `AGENTS.md`, `docs/SRS_FIX.md`, dan `docs/PEMBAGIAN_FIX.md` bagian DEWA. Kerjakan HANYA file pada Bagian 3.1 (file eksklusif Dewa). Pertahankan Midtrans Snap Sandbox (jangan migrasi ke Xendit), jangan simpan secret di klien/Git, jangan jalankan `git add/commit/push`. Jalankan `npx tsc --noEmit`, ESLint, `npm run test:payment`, `npm run test:unit`, dan tes rules sebelum selesai."*
