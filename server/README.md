# Server lokal Prak06

Backend Express pengganti Cloud Functions. Butuh Node 20+.

## Menjalankan

```bash
cd server
npm install
cp .env.example .env      # isi MIDTRANS_SERVER_KEY sandbox
mkdir -p .secret && cp <serviceAccount.json> .secret/serviceAccount.json
npm start                 # http://localhost:3000, polling tiap 30 detik
npm test                  # node --test
```

`GOOGLE_APPLICATION_CREDENTIALS` dibaca Admin SDK dari `.env`; jangan commit `.env` atau `.secret/`.

## Endpoint

Semua endpoint selain `/health` wajib header `Authorization: Bearer <Firebase ID token>`.

| Endpoint | Body | Balasan |
|---|---|---|
| `GET /health` | - | `{ ok: true }` |
| `POST /payment/create` | `{ fineId }` | `{ token, redirectUrl }` |
| `POST /payment/status` | `{ fineId }` | `{ status }` (`paid`/`failed`/`dibatalkan`/`pending`/`no-session`) |
| `POST /registration/submit` | `{ name, requestedRole }` | `{ ok: true }` |
| `POST /registration/review` | `{ uid, decision, finalRole?, classId? }` | `{ ok: true }` |

Error selalu `{ error: { code, message } }` dengan status HTTP yang sesuai.

## Polling

Tiap 30 detik: presensi baru -> denda, sesi buka/tutup -> push, izin diputuskan -> batalkan denda + push, order kedaluwarsa -> cek status Midtrans + push. Watermark di `serverState/polling`.

Push memakai FCM `messaging().send()` ke token di `users/{uid}/pushTokens`. Matikan laptop = tidak ada denda/push otomatis.
