# Panduan Demo Lokal (Firebase Emulator + Xendit Test Mode)

## Pembayaran Xendit Test Mode

`npm run demo` memakai Xendit Test Mode. Untuk demo tanpa webhook, isi `XENDIT_TEST_SECRET_KEY`, buka checkout dari Tagihan, selesaikan simulasi di Xendit, kembali ke aplikasi, lalu klik **Cek Status Pembayaran**. Backend memverifikasi sesi langsung ke Xendit. Tidak perlu tunnel untuk alur ini.

Jika juga ingin menguji webhook, isi kedua variabel di `functions/.env` (file lokal yang diabaikan Git):

```dotenv
XENDIT_TEST_SECRET_KEY=
XENDIT_WEBHOOK_TOKEN=
```

Gunakan secret API key **Test Mode** dan token verifikasi webhook. Ini bukan tempat URL webhook. Jangan gunakan Live Mode atau kirim kredensial lewat chat/Git. Jalankan ulang backend setelah konfigurasi berubah.

1. Jalankan `npm run demo` dan tunggu `Environment demo siap!`.
2. Jalankan `node scripts/xendit-webhook-proxy.mjs`. Proxy hanya menerima `POST /xendit/webhook`.
3. Jalankan `cloudflared tunnel --url http://127.0.0.1:4177`. Jangan arahkan tunnel langsung ke port Firebase. Operator mendaftarkan URL HTTPS dari tunnel, ditambah `/xendit/webhook`, untuk **Payment Session – Completed** dan **Payment Session – Expired** di dashboard Test Mode. Perbarui URL jika Quick Tunnel dimulai ulang. Biarkan ketiga proses berjalan selama demo.
4. Uji checkout Test Mode sampai Firestore berubah. Percobaan bayar gagal yang masih bisa diulang di sesi yang sama tidak menutup sesi; expiry dipetakan ke `failed`. Test lokal tanpa akun: `npm --prefix functions run build` lalu `node --test scripts/xendit.test.mjs`.

Mock lama hanya dipakai ketika `PAYMENT_PROVIDER=mock` diset eksplisit untuk regresi lokal, bukan fallback Xendit.

## Prasyarat
- Node.js 20+ (direkomendasikan Node 22) & npm
- JDK 21+ (dibutuhkan oleh Firebase Emulator Suite; `scripts/java-env.mjs` mendeteksi JDK 21 di sistem atau `%LOCALAPPDATA%\Programs\Eclipse Adoptium\jdk-21*`)
- Firebase CLI (`npm install -g firebase-tools`, teruji di v15.37.0)

## Fresh Clone Setup & Menjalankan Demo
1. Instal dependency root dan Cloud Functions:
   ```bash
   npm install
   npm --prefix functions install
   ```
2. Jalankan seluruh backend demo lokal dalam satu perintah:
   ```bash
   npm run demo
   ```
   Perintah ini otomatis:
   - Membuat `.env.local`, `.env.demo`, dan `functions/.env` dengan secret kriptografis acak serta password demo lokal jika belum ada (semua di-ignore Git).
   - Mem-build Cloud Functions (`functions/lib`).
   - Menggunakan **Xendit Test Mode**; port mock `4100` hanya dipakai dalam mode mock eksplisit.
   - Menyalakan **Firebase Emulator Suite** (Auth `:9099`, Firestore `:8080`, Functions `:5001`, UI `:4000`) pada project terisolasi `demo-praktikum` dengan persistensi `.emulator-data/`.
   - Menjalankan seed idempoten (`scripts/seed.mjs`) untuk akun `aslab`, `asprak`, `praktikan`, kelas, lab, jadwal, sesi, dan tagihan demo awal.
3. Di terminal kedua, jalankan Expo:
   ```bash
   npx expo start -c
   ```
   Tekan `w` untuk Web atau `a` untuk Android Emulator (`10.0.2.2` terdeteksi otomatis).
4. Untuk menghentikan emulator sambil menyimpan state ke `.emulator-data/`, tekan `Ctrl+C` pada terminal `npm run demo`.

## Akun Demo Lokal
Password demo lokal per role dikonfigurasi di `.env.demo` (jangan di-commit, jangan dibundel ke UI/APK):
- Aslab: `aslab@praktikum.test` · password `kampusaslab1`
- Asprak: `rina@praktikum.test` · password `kampusasprak1`
- Praktikan SI-5B: `andi@praktikum.test`, `dina@praktikum.test` · password `kampuspraktikan1`
- Praktikan SI-5A: `budi@praktikum.test`, `citra@praktikum.test` · password `kampuspraktikan1`

Re-seed pada emulator lokal menyelaraskan password akun fixture lama via Admin Auth tanpa menghapus `.emulator-data/`.

## Scope Aslab

Admin Firebase mengisi `users/{uid}.aslabCourses` dengan daftar string yang persis sama dengan `laboratories/{labId}.mataKuliah`. Tanpa assignment, Aslab tidak punya akses lab. Klien tidak bisa mengubah assignment atau memindahkan lab ke mata kuliah lain. Seed demo memberi Aslab contoh akses `Basis Data` tanpa menimpa assignment yang sudah ada.

Dashboard membaca `laboratories/{labId}/fineDaily/{YYYY-MM-DD}`, hasil Functions berdasarkan tanggal pembuatan denda (WIB). Dokumen ringkasan tidak memuat identitas. Denda historis tidak otomatis dibackfill; perlu `labId` dan `createdAt` valid serta hitung ulang per hari sebelum ringkasan historis dipakai.

## Pengujian
- Smoke Xendit Test Mode lokal, setelah emulator siap: `node --env-file=functions/.env scripts/xendit-emulator-smoke.mjs`. Membuat sesi Xendit asli di Test Mode dan menguji callback lokal, bukan pengiriman webhook dari Xendit.
- Unit tests: `npm run test:unit`
- Security Rules tests (Firestore Emulator): `node --test src/lib/firestore.rules.test.cjs`
- Integration tests (Auth + Firestore + Functions Emulator + Mock Gateway): `npm run test:emulator`
- Typecheck & Lint: `npx tsc --noEmit && npx expo lint`

## Uji APK Demo di HP Android lewat USB
`Praktikum6PPK-094-demo.apk` adalah build demo `arm64-v8a`, bukan rilis produksi. Backend tetap di laptop; checkout Test Mode dibuka di Xendit. APK demo memakai `127.0.0.1`; memasang APK saja belum cukup untuk login. Jangan buka port emulator ke jaringan publik.

1. Jalankan `npm run demo` di laptop. Tunggu seed selesai. APK sudah memuat bundle, jadi tidak perlu `expo start`.
2. Sambungkan HP lewat kabel data, aktifkan USB debugging, lalu setujui permintaan akses pada HP. Pastikan `adb devices` menampilkan satu HP berstatus `device`. Teruskan tiga port Firebase:
   ```bash
   adb reverse tcp:9099 tcp:9099
   adb reverse tcp:8080 tcp:8080
   adb reverse tcp:5001 tcp:5001
   ```
3. Pasang APK. Cek login tiap role, tutup dan buka ulang aplikasi, lalu logout. Bandingkan header dan menu tiap role, termasuk saat keyboard terbuka.
4. Buka sesi sebagai Asprak. Sebagai Praktikan, uji izin GPS ditolak, presensi di dalam/luar radius, dan pengajuan izin yang diputuskan Asprak. Untuk pembayaran, buka tagihan, uji batal, gagal, lalu bayar ulang hingga sukses. Pastikan riwayat tersimpan dan presensi tetap tercatat terlambat. Seed ulang tidak mengubah tagihan lama yang sudah lunas.
5. Push ke HP perlu build dengan konfigurasi Android FCM/Expo yang valid dan izin notifikasi. Uji penerima dan bukan penerima, dengan aplikasi aktif, di latar, dan setelah ditutup. Hasil mock push emulator tidak membuktikan pesan tiba di HP.

## Seed Online (Opsional, Explicit Opt-in)
Secara default `node scripts/seed.mjs` **menolak** berjalan jika emulator tidak aktif. Jika anggota tim membutuhkan seed ke project Firebase online untuk pengujian Sprint 1–3, gunakan flag eksplisit `--allow-online` dengan `GOOGLE_APPLICATION_CREDENTIALS`, `SEED_DATA_FILE`, dan `FIREBASE_PROJECT_ID` tanpa variabel emulator aktif.
