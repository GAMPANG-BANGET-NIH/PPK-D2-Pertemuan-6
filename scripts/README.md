# Panduan demo lokal

## Pembayaran denda — Midtrans Snap Sandbox

**Tanpa akun atau key:** dari root, `npm --prefix functions run build` lalu `npm run test:payment`. Tes menjalankan source handler, adapter, hook, dan layar dengan transport/penyimpanan uji di memori. Tidak menyalakan emulator, membuat pesanan di Midtrans, atau menguji pengiriman webhook publik.

**Konfigurasi operator (hanya jika diizinkan melakukan transaksi Sandbox):**

1. Di [Dashboard Midtrans](https://docs.midtrans.com/docs/midtrans-account#retrieving-api-access-keys), pilih **Sandbox → Settings → Access Keys → Server Key**. Simpan secara privat. Redirect yang di-host Midtrans tidak memerlukan Client Key, Merchant ID di aplikasi, Snap.js, atau `EXPO_PUBLIC_MIDTRANS_*`.
2. Tes offline tidak perlu file secret. Untuk Functions Emulator, salin `functions/.secret.local.example` ke **`functions/.secret.local`** hanya jika belum ada. Biarkan `MIDTRANS_SERVER_KEY=DISABLED_NO_CHECKOUT` untuk demo tanpa pembayaran: ini bukan key, dan nilai kosong bisa memicu pencarian di Cloud Secret Manager. Hanya untuk checkout Sandbox yang diizinkan, operator mengganti placeholder di salinan lokal lalu me-restart Functions. `npm run setup:demo` tidak membuat atau mengisi key. Jangan simpan key di Expo, chat, log, Git, APK, atau arsip build.
3. Untuk backend Firebase yang kelak disetujui: buat secret **`MIDTRANS_SERVER_KEY`** pada proyek Firebase tujuan melalui prompt `firebase functions:secrets:set MIDTRANS_SERVER_KEY --project <PROJECT_ID>`. `functions/src/index.ts` mengikat secret tersebut ke `createPayment`, `checkPaymentStatus`, `midtransPaymentWebhook` saja ([Firebase Functions secrets](https://firebase.google.com/docs/functions/config-env#secret_parameters)). Jangan deploy dari workspace demo. `firebase.json` mengecualikan `.secret*`, `.env*`, dan file `*.local` lewat `functions[].ignore`. Periksa daftar isi arsip rilis sebelum deploy; `.gitignore` saja tidak cukup. Gunakan direktori rilis bersih tanpa `.secret.local` atau dotenv privat, termasuk `functions/.env` lama. Jangan salin kredensial provider sebelumnya. Build dan deploy ketiga fungsi dari source yang sama hanya dengan izin terpisah. Backend cloud juga hanya memakai endpoint **Sandbox**. Region klien `EXPO_PUBLIC_FIREBASE_FUNCTIONS_REGION=asia-southeast2`.
4. Untuk webhook otomatis: **Dashboard Midtrans Sandbox → Settings → Configuration → Payment Notification URL**: `https://asia-southeast2-<PROJECT_ID>.cloudfunctions.net/midtransPaymentWebhook` (cocokkan dengan URL HTTPS fungsi yang benar-benar terpasang). Endpoint harus dapat menerima POST publik; backend memverifikasi signature dan membaca status melalui Server Key. Midtrans tidak bisa mengirim ke localhost. Endpoint emulator `http://127.0.0.1:5001/demo-praktikum/asia-southeast2/midtransPaymentWebhook` bukan URL dashboard. Jangan ekspos port emulator. Tombol **Cek Status Pembayaran** hanya membaca status yang sudah tersimpan. Tanpa webhook Midtrans yang terverifikasi, transaksi tidak berpindah ke status final.
5. **Settings → Snap Preference / Snap Checkout → System Settings → Redirection URLs**: isi Finish, Unfinish, dan Error dengan URL kembali milik aplikasi demo yang disetujui, **bukan** URL webhook. Redirect dan tombol kembali tidak membuktikan pelunasan; gunakan status backend. Untuk uji manual terpisah, cocokkan satu ID pesanan dan nominal antara dashboard Sandbox, `payments/{orderId}` dan `fines/{fineId}`. Pastikan riwayat muncul untuk pemilik setelah buka ulang, dan presensi tidak berubah.

**Kontrak checkout.** Callable menerima `fineId` saja. Pemilik dari Firebase Auth; nominal rupiah bulat dari tagihan. Backend meminta [Snap hosted redirect](https://docs.midtrans.com/docs/snap-snap-integration-guide) di `https://app.sandbox.midtrans.com/snap/v1/transactions`; klien hanya membuka URL Sandbox. Satu pesanan aktif per tagihan. Tutup halaman atau timeout bukan sukses/gagal. Buka lagi memakai pesanan yang sama.

**Verifikasi.** [Webhook Midtrans](https://docs.midtrans.com/docs/https-notification-webhooks) menandatangani `order_id + status_code + gross_amount + ServerKey` dengan SHA-512, bukan seluruh payload. Backend mengecek signature, lalu [GET status](https://docs.midtrans.com/docs/get-status-api-requests) memakai order miliknya; order, nominal, IDR, status, dan fraud diperiksa sebelum menulis. `settlement` atau `capture` kartu diterima sesuai status fraud; `pending`, challenge, authorize, dan status tak dikenal tidak melunasi. `deny`/`failure` dan percobaan lain yang tidak berhasil belum tentu mengakhiri [pesanan Snap yang dapat dicoba ulang](https://docs.midtrans.com/docs/snap-advanced-feature#multiple-payment-attempts). Checkout meminta [expiry menyeluruh 30 menit](https://docs.midtrans.com/reference/expire-a-snap-session). Sesudah batas tersebut, status gagal/expire/cancel yang diproses dari webhook terverifikasi mengizinkan pesanan baru. Tanpa webhook, pesanan lama tetap tercatat dan checkout pengganti tidak otomatis dibuat. Status pending di Midtrans tetap pending walaupun halaman kedaluwarsa. Kesalahan jaringan bukan bukti gagal.

Update terminal berlaku sekali secara transaksional. Pembayaran pesanan lama tidak menghidupkan tagihan batal, mengubah pesanan penggantinya, atau memberi notifikasi ganda. Riwayat lintas provider tetap dapat dibaca. Jika tagihan masih menunjuk pesanan lama, hentikan checkout dan minta operator merekonsiliasi, jangan hapus/ubah riwayat otomatis. Refund, chargeback, reversal, dan pengiriman push ke perangkat perlu rekonsiliasi/pengujian terpisah.

## Prasyarat
- Node.js 22.13+ & npm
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
   - Membuat `.env.local` dan `.env.demo` dengan konfigurasi emulator jika belum ada (semua di-ignore Git).
   - Mem-build Cloud Functions (`functions/lib`).
   - Pembayaran hanya memakai **Midtrans Snap Sandbox**; tidak ada server gateway lokal.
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
- Tes pembayaran offline: `npm run test:payment`.
- Unit tests: `npm run test:unit`
- Security Rules tests (Firestore Emulator): `node --test src/lib/firestore.rules.test.cjs`
- Integration tests (Auth + Firestore + Functions Emulator; tidak menghubungi provider pembayaran): `npm run test:emulator`
- Typecheck & Lint: `npx tsc --noEmit && npx expo lint`

## Uji APK Demo di HP Android lewat USB
`Praktikum6PPK-094-demo.apk` adalah build demo `arm64-v8a`, bukan rilis produksi. APK lama tidak membuktikan checkout versi ini; gunakan build baru untuk validasi Midtrans Sandbox. APK demo memakai `127.0.0.1`; memasang APK saja belum cukup untuk login. Jangan buka port emulator ke jaringan publik.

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

## Verifikasi FCM dan notifbar Android (manual, poin 8–9)

Login sebagai Owner Firebase belum mengatur pengiriman di Expo. Perlu akses ke project Firebase **dan** project Expo/EAS yang tercantum di `app.json`.

1. Di Firebase Console, buka **Project settings → General → Your apps**. Pilih atau daftarkan aplikasi Android dengan package persis `com.morell29.Praktikum6PPK094`. Unduh `google-services.json` ke root repo dan set `expo.android.googleServicesFile` ke `./google-services.json` di `app.json`. Ini file konfigurasi aplikasi, bukan private key.
2. Cek **Cloud Messaging API (V1)** aktif. Di project Google Cloud yang sama, gunakan service account khusus push dengan role **Firebase Cloud Messaging API Admin**. Jika Expo belum punya key yang cocok, buat JSON key sesuai kebijakan tim, simpan di luar repo, lalu unggah **langsung ke Expo/EAS** melalui `npx eas-cli@latest credentials -p android` → **Google Service Account → Push Notifications (FCM V1)**. Jika akses EAS kurang, minta pengelola project Expo mengunggahnya. Jangan kirim private key lewat chat dan jangan commit.
3. Pastikan Cloud Functions pemicu sesi dan Firestore Rules untuk token sudah terpasang di project yang sama. Bangun APK baru: `npx eas-cli@latest build -p android --profile preview`. Pakai Firebase client config project cloud di environment build dan jangan aktifkan mode emulator. APK lama tidak otomatis mendapat konfigurasi baru.
4. Instal APK di HP Android, login sebagai Praktikan cloud yang terdaftar pada lab/kelas sesi, lalu izinkan notifikasi. Tekan Home agar aplikasi di background, jangan paksa berhenti. Dari akun Asprak di perangkat lain, buka lalu tutup **sesi baru**. Bukti lulus: panel notifikasi HP menampilkan pesan buka dan tutup, sementara akun bukan sasaran tidak menerimanya. Untuk diagnosis, uji kirim ke token perangkat lewat [Expo Push Tool](https://expo.dev/notifications) sebelum menguji trigger. Status Firestore berubah atau tiket Expo sukses saja belum membuktikan tampilan notifbar.

Acuan: [Konfigurasi FCM V1 di Expo](https://docs.expo.dev/push-notifications/fcm-credentials/) dan [Build APK Android](https://docs.expo.dev/build-reference/apk/).

## Akun Uji Firebase Cloud

Password di bagian **Akun Demo Lokal** hanya untuk emulator, bukan acuan untuk Firebase Cloud `tugasfirebase-ppk`. Jika akun uji Cloud yang sudah ada perlu dipulihkan, admin dapat mengganti password melalui Firebase Admin SDK tanpa mengganti UID, role, atau profil Firestore. Gunakan password unik per akun dan bagikan secara privat, bukan lewat README atau Git.

## Seed Online (Opsional, Explicit Opt-in)
Secara default `node scripts/seed.mjs` **menolak** berjalan jika emulator tidak aktif. Jika anggota tim membutuhkan seed ke project Firebase online untuk pengujian Sprint 1–3, gunakan flag eksplisit `--allow-online` dengan `GOOGLE_APPLICATION_CREDENTIALS`, `SEED_DATA_FILE`, dan `FIREBASE_PROJECT_ID` tanpa variabel emulator aktif.
