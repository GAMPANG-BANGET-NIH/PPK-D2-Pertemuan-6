# Rencana: Migrasi Backend Cloud Functions ke Backend Lokal

Status: rencana, belum ada kode yang diubah.
Branch kerja: `fix/dewa-payment-backend-core` (mulai dari `a40fb2a`).
Dasar keputusan: arahan Asprak (backend lokal di laptop, tanpa Cloud Functions, tanpa deploy).

## 1. Keputusan final

| Topik | Keputusan |
|---|---|
| Cloud Functions | Tidak dipakai. `functions/` dibubarkan, kodenya dipindah ke `server/` |
| Plan Firebase | Spark. Tidak ada Blaze, tidak ada billing account |
| Payment | Midtrans Snap Sandbox, Server Key hanya di laptop |
| Webhook Midtrans | Tidak dipakai. Status dibaca lewat `GET /v2/{order_id}/status` |
| Push notification | Firebase Admin SDK `messaging().send()` ke token FCM perangkat |
| Pemicu denda & push | Polling Firestore tiap 30 detik dari `server/` |
| Presensi GPS | App tulis langsung ke `attendance`, radius divalidasi di Security Rules (level C) |
| Registrasi | `submitRegistration` dan `reviewRegistration` pindah ke endpoint lokal |
| Anti-spoofing GPS | Di luar cakupan, sesuai `PRD.md:303` |

## 2. Arsitektur target

```
HP (APK)                          Laptop
┌──────────────────┐              ┌─────────────────────────────┐
│ Expo / React Nat │  HTTP LAN    │ server/ (Express, port 3000)│
│                  │─────────────▶│  POST /payment/create       │
│                  │              │  POST /payment/status       │
│                  │              │  POST /registration/*       │
│                  │              │                             │
│                  │  Firestore   │  Admin SDK (service account)│
│                  │◀────────────▶│  polling 30s:               │
│                  │   langsung   │   - fine dari attendance    │
│                  │              │   - push sesi/izin/bayar    │
└──────────────────┘              │  Midtrans API (internet)    │
                                  │  FCM API (internet)         │
                                  └─────────────────────────────┘
```

Yang tetap langsung dari HP ke Firebase: Auth, Firestore (baca/tulis data biasa, presensi, izin).
Yang harus lewat laptop: apa pun yang butuh Server Key atau service account.

## 3. Perubahan per file

### App

| File | Aksi |
|---|---|
| `src/lib/firebase.ts` | Buang `getFunctions` + `connectFunctionsEmulator` (baris 5, 65-68, 78). Tambah `export const backendUrl = process.env.EXPO_PUBLIC_BACKEND_URL` |
| `src/services/pembayaran.ts` | `createPayment` dan `checkPaymentStatus` ganti `httpsCallable` jadi `fetch` ke `${backendUrl}/payment/...` |
| `src/services/attendance-verification.ts` | Buang callable `recordAttendance`. Ganti jadi `setDoc` langsung ke `sessions/{id}/attendance/{uid}` dengan field `latitude`, `longitude`, `accuracy`, `attendedAt` |
| `src/services/registration.ts` | `submitRegistration` dan `reviewRegistration` ganti jadi `fetch` |
| `src/services/notifications.ts` | `getExpoPushTokenAsync` ganti `getDevicePushTokenAsync` supaya dapat token FCM. `sendExpoPushNotification` dihapus, pengiriman hanya dari server |
| `src/hooks/use-notifications.ts` | Sesuaikan dengan token FCM dan kirim `Authorization: Bearer <idToken>` saat daftar token |

### Backend baru

```
server/
  package.json          express, firebase-admin, dotenv
  index.js              bootstrap, semua route, timer polling
  firebase.js           initializeApp pakai service account
  midtrans.js           hasil pindahan functions/src/midtrans.ts
  notifications.js      hasil pindahan functions/src/notifications.ts, ganti ke messaging().send()
  billing.js            hasil pindahan fungsi denda dari functions/src/index.ts (onAttendanceCreated)
  polling.js            loop 30 detik
  .env                  PORT, MIDTRANS_SERVER_KEY, GOOGLE_APPLICATION_CREDENTIALS
  .secret/serviceAccount.json
  .gitignore
```

### Dihapus

`functions/` seluruhnya, setelah isinya terbukti terpindah dan tes lulus.
`firebase.json` bagian `functions` dan `emulators.functions` dibuang.
`firestore.indexes.json` tidak berubah.

### Security Rules

`firestore.rules:184` saat ini `allow create, update, delete: if false;`. Diganti level C:

```
match /attendance/{uid} {
  function lab() {
    return get(/databases/$(database)/documents/laboratories/$(session(sessionId).labId)).data;
  }
  function inRadius() {
    let dLat = (request.resource.data.latitude - lab().latitude) * 111320;
    let dLng = (request.resource.data.longitude - lab().longitude) * 111320
      * math.cos(lab().latitude * 3.14159265358979 / 180);
    return math.sqrt(dLat * dLat + dLng * dLng) <= lab().radiusMeters;
  }
  allow get: if isAsprakForLab(session(sessionId).labId) || (isPraktikan() && uid == request.auth.uid);
  allow list: if isAsprakForLab(session(sessionId).labId);
  allow create: if isPraktikan()
    && uid == request.auth.uid
    && session(sessionId).status == 'dibuka'
    && session(sessionId).labId is string
    && lab().active == true
    && request.resource.data.keys().hasOnly(['uid','name','classId','attendedAt','latitude','longitude','accuracy'])
    && request.resource.data.uid == uid
    && inRadius();
  allow update, delete: if false;
}
```

`onTime` dan `lateMinutes` diisi server lewat Admin SDK (bypass rules), bukan oleh klien.

## 4. Desain polling

Interval 30 detik, satu putaran tidak boleh tumpang tindih.

```
tiap 30s, kalau tidak sedang jalan:
  1. attendance where attendedAt > watermark
       -> hitung telat (grace period dari laboratories)
       -> update onTime, lateMinutes
       -> kalau telat: buat fines/{sessionId}_{uid} (transaksi, skip kalau sudah ada)
       -> refreshLabFineDay(labId, tanggal)
  2. sessions where status berubah sejak watermark
       -> push session_opened / session_closed ke praktikan kelas terkait
  3. permissions where status berubah sejak watermark
       -> disetujui: batalkan fines pending, push
       -> ditolak: push
  4. payments where status pending dan expiresAt lewat
       -> GET status Midtrans, update kalau sudah final, push
  watermark = waktu mulai putaran
```

Watermark disimpan di `serverState/polling` (satu dokumen), supaya server restart tidak mengulang dari nol dan tidak mengirim ulang semua notifikasi.

Anti dobel re-usable dari kode lama:
- `pushDeliveries` + `claimDeliveryKey` transaksi (`functions/src/notifications.ts:19`), sudah aman untuk dua jalur
- docId fine `{sessionId}_{uid}` sudah idempoten

Pengaman wajib:
- setiap handler dan setiap langkah polling dibungkus `try/catch`, error hanya di-log
- `process.on('unhandledRejection')` dan `uncaughtException` hanya log, tidak `process.exit`
- flag `pollingRunning` mencegah putaran bertumpuk

## 5. Kontrak endpoint

Semua endpoint butuh header `Authorization: Bearer <Firebase ID token>`, diverifikasi `admin.auth().verifyIdToken()`.

| Endpoint | Body | Balasan |
|---|---|---|
| `POST /payment/create` | `{ fineId }` | `{ token, redirectUrl }` |
| `POST /payment/status` | `{ fineId }` | `{ status }` |
| `POST /registration/submit` | `{ name, requestedRole }` | `{ ok: true }` |
| `POST /registration/review` | `{ uid, decision }` | `{ ok: true }` |
| `GET /health` | - | `{ ok: true }` |

Logika pembuatan Snap, verifikasi nominal, order id, dan rekonsiliasi status memakai `functions/src/midtrans.ts` apa adanya. File itu murni HTTP + crypto, tidak bergantung pada Firebase Functions.

## 6. Environment

`.env.local` app (tambahan):
```
EXPO_PUBLIC_BACKEND_URL=http://192.168.x.x:3000
```
`localhost` tidak bisa dipakai karena dari HP artinya HP itu sendiri. HP dan laptop harus satu WiFi, dan firewall Windows harus mengizinkan port 3000 masuk.

`server/.env`:
```
PORT=3000
MIDTRANS_SERVER_KEY=SB-Mid-server-xxxx
GOOGLE_APPLICATION_CREDENTIALS=./.secret/serviceAccount.json
```
`.secret/`, `.env`, dan `*.local` masuk `.gitignore`.

## 7. Urutan kerja

| Fase | Isi | Selesai kalau |
|---|---|---|
| 1 | `server/` bootstrap: Express, Admin SDK, `/health` | curl `/health` balas ok |
| 2 | Pindahkan `midtrans.ts`, buat `/payment/create` + `/payment/status` | Snap token sandbox didapat dari curl |
| 3 | App: buang `getFunctions`, ganti `pembayaran.ts` ke fetch | Tombol bayar di APK membuka halaman Midtrans |
| 4 | Polling: denda dari attendance + agregat dashboard | Presensi telat memunculkan `fines` dalam 30 detik |
| 5 | Push: token FCM + `messaging().send()` | Notif masuk di APK saat app background |
| 6 | Registrasi: 2 endpoint + ganti `registration.ts` | Alur daftar dan verifikasi aslab jalan |
| 7 | Rules level C + presensi tulis langsung | Presensi dalam radius lolos, luar radius ditolak |
| 8 | Hapus `functions/`, bersihkan `firebase.json` | `npx tsc --noEmit` dan `npx expo lint` lulus |

Fase 1-3 dulu, karena payment yang paling kelihatan saat demo.

## 8. Verifikasi

| Yang diuji | Cara | Harapan |
|---|---|---|
| Health | `curl http://<IP>:3000/health` | `{"ok":true}` |
| Snap | `curl -X POST /payment/create` + token | dapat `redirectUrl` sandbox |
| Status bayar | bayar di sandbox, tunggu 30s | fine jadi `paid`, pembayaran `success` |
| Denda | presensi setelah grace period | `fines` muncul, nominal sesuai lab |
| Izin | setujui izin setelah denda terbit | fine jadi `dibatalkan` |
| Push | app background | notif masuk |
| Rules radius | tulis attendance dengan koordinat jauh (REST) | ditolak `permission-denied` |
| Rules radius | tulis attendance dalam radius | diterima |
| Rules field | tulis attendance dengan field `onTime` | ditolak |
| Typecheck | `npx tsc --noEmit` | lulus |
| Lint | `npx expo lint` | lulus |

## 9. Batas yang harus ditulis di laporan

1. Presensi divalidasi radius di sisi server (rules), tapi koordinat berasal dari perangkat. Anti-spoofing GPS butuh device attestation, di luar cakupan (`PRD.md:303`).
2. Webhook Midtrans tidak dipakai karena laptop tidak punya URL publik. Status diverifikasi lewat `GET /v2/{order_id}/status` dengan Server Key, jadi status final tetap dari Midtrans, bukan dari klien.
3. Push hanya terkirim selama laptop dan server hidup. Kalau laptop mati, tidak ada denda otomatis dan tidak ada notifikasi sampai server dinyalakan lagi.
4. Alamat backend memakai IP LAN, jadi IP bisa berubah kalau router memberi DHCP baru. Pakai IP statis atau cek `ipconfig` sebelum demo.

## 10. Yang perlu dari pemilik proyek

1. Midtrans Server Key sandbox.
2. Service account JSON dari Firebase Console (gratis, tidak perlu Blaze).
3. IP LAN laptop saat demo.
