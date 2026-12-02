# Panduan Menjalankan Environment Demo Lokal (Firebase Emulator + Mock Payment Gateway)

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
   - Menyalakan **Mock Payment Gateway** pada `http://127.0.0.1:4100`.
   - Menyalakan **Firebase Emulator Suite** (Auth `:9099`, Firestore `:8080`, Functions `:5001`, UI `:4000`) pada project terisolasi `demo-praktikum` dengan persistensi `.emulator-data/`.
   - Menjalankan seed idempoten (`scripts/seed.mjs`) untuk akun `aslab`, `asprak`, `praktikan`, kelas, lab, jadwal, sesi, dan tagihan demo awal.
3. Di terminal kedua, jalankan Expo:
   ```bash
   npx expo start -c
   ```
   Tekan `w` untuk Web atau `a` untuk Android Emulator (`10.0.2.2` terdeteksi otomatis).
4. Untuk menghentikan emulator sambil menyimpan state ke `.emulator-data/`, tekan `Ctrl+C` pada terminal `npm run demo`.

## Akun Demo Lokal (Password Tetap)
Password demo ditulis oleh `setup:demo` ke `.env.demo` (gitignored) per peran, sama untuk seluruh tim:

| Peran | Email | Password |
| --- | --- | --- |
| Aslab | `aslab@praktikum.test` | `kampusaslab1` |
| Asprak | `rina@praktikum.test` | `kampusasprak1` |
| Praktikan SI-5B | `andi@praktikum.test`, `dina@praktikum.test` | `kampuspraktikan1` |
| Praktikan SI-5A | `budi@praktikum.test`, `citra@praktikum.test` | `kampuspraktikan1` |

Catatan:
- Password hanya dipakai saat seed **membuat akun baru** di Auth emulator. Jika `.emulator-data/` masih menyimpan akun lama dengan password acak lama, hapus folder `.emulator-data/` lalu jalankan ulang `npm run demo` agar seed membuat ulang akun dengan password di atas.
- Kredensial ini hanya untuk emulator lokal (`demo-praktikum`), bukan project Firebase online.

## Pengujian
- Unit tests: `npm run test:unit`
- Integration tests (Auth + Firestore + Functions Emulator + Mock Gateway): `npm run test:emulator`
- Typecheck & Lint: `npx tsc --noEmit && npx expo lint`

## Konfigurasi Minimum HP Android Fisik (Wi-Fi yang Sama)
Default emulator dan Mock Gateway hanya mengikat `127.0.0.1` demi keamanan. Jika ingin menguji dari HP Android fisik di jaringan lokal yang sama:
1. Isi `EXPO_PUBLIC_FIREBASE_EMULATOR_HOST=<IP_LAN_LAPTOP>` di `.env.local`.
2. Isi `MOCK_GATEWAY_PUBLIC_URL=http://<IP_LAN_LAPTOP>:4100` di `functions/.env` dan `MOCK_GATEWAY_HOST=0.0.0.0` di `.env.demo`.
3. Di `firebase.json` (khusus pengujian lokal sementara, jangan commit jika tidak disepakati), ubah `host` emulator yang diperlukan atau gunakan port-forwarding `adb reverse tcp:9099 tcp:9099 && adb reverse tcp:8080 tcp:8080 && adb reverse tcp:5001 tcp:5001 && adb reverse tcp:4100 tcp:4100` via USB agar tidak perlu membuka firewall sama sekali.

## Seed Online (Opsional, Explicit Opt-in)
Secara default `node scripts/seed.mjs` **menolak** berjalan jika emulator tidak aktif. Jika anggota tim membutuhkan seed ke project Firebase online untuk pengujian Sprint 1–3, gunakan flag eksplisit `--allow-online` dengan `GOOGLE_APPLICATION_CREDENTIALS`, `SEED_DATA_FILE`, dan `FIREBASE_PROJECT_ID` tanpa variabel emulator aktif.
