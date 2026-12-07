# Skrip Demo Sprint 4 — Denda, Payment Midtrans & Notifikasi

Demo ini **tidak menampilkan kode**. Semua lewat tombol, interaksi layar, dan hasilnya.
Target durasi: **10–15 menit**. Jalankan gladi sekali sebelum tampil.

---

## 0. Persiapan (sebelum dosen datang)

### 0.1 Nyalakan backend (terminal 1)

```bash
cd server
npm start
```

Tunggu muncul: `[server] listening on http://0.0.0.0:3000`. Biarkan terminal ini terbuka selama demo. Kalau baris `[polling]` muncul tiap ~30 detik, itu normal.

### 0.2 Nyalakan app (terminal 2)

```bash
npx expo start
```

Tunggu QR / menu muncul. Biarkan terminal ini terbuka.

### 0.3 Sambungkan HP (lakukan SETIAP KALI HP dicolok)

```bash
adb reverse tcp:3000 tcp:3000
```

Cek: `adb devices` harus menampilkan status `device` (bukan `unauthorized`/kosong).

### 0.4 HP & akun

| HP | Akun | Peran |
|---|---|---|
| HP 1 (dicolok USB) | `asprak-nara@...` | Asprak |
| HP 2 (juga boleh emulator kedua / web di laptop) | `praktikan@...` | Praktikan |

Gunakan password seed seperti biasa. Pastikan dua HP login **akun berbeda** sebelum mulai.

---

## 1. Skenario utama: Terlambat → Tagihan → Bayar → Riwayat

### Langkah 1 — Asprak membuka sesi

**HP 1 (Asprak):**
1. Login sebagai Asprak.
2. Masuk modul sesi → pilih sesi hari ini di Lab.
3. Tekan **Buka Sesi** → konfirmasi modal.
4. **Hasil:** status berubah jadi **Dibuka**.

Kalau dosen bertanya: praktikan di HP 2 melihat status berubah **tanpa refresh** (realtime).

### Langkah 2 — Praktikan A presensi TEPAT WAKTU (kontrol positif)

**HP 2 (Praktikan A):**
1. Tunggu notifikasi "Sesi Praktikum Dibuka" masuk. Kalau push tidak muncul (server lama/HP tidur), buka app manual — sebut saja "push diproses server lokal, latency ±30 detik".
2. Masuk halaman **Presensi Lokasi**.
3. Layar menampilkan koordinat, akurasi, jarak ke lab, dan tulisan **Di dalam radius**.
4. Tekan **Konfirmasi Presensi**.
5. **Hasil:** muncul konfirmasi berhasil + waktu presensi.

**HP 1 (Asprak):**
6. Buka **Rekap** → praktikan A muncul **✔ Hadir (tepat waktu)** **tanpa refresh**.

Poin ini penting: satu kehadiran tepat waktu **tidak** menimbulkan tagihan. Sebutkan saat demo.

### Langkah 3 — Praktikan B presensi TERLAMBAT (memicu denda)

Sebelum ini, pastikan waktu sekarang sudah melewati `mulai sesi + grace period`. Kalau belum, **tunggu sampai lewat**, atau tambahkan trik: Asprak buat sesi baru dengan jam mulai 30–60 menit di masa lalu, lalu buka sesi itu. Cara kedua lebih aman dan cepat.

**HP 2 (Praktikan B, akun lain):**
1. Presensi sama seperti Langkah 2 → **Konfirmasi Presensi**.
2. **Hasil:** presensi berhasil. Status di rekap Asprak nanti jadi **⏱ Terlambat +X menit**.

**Dua perangkat:**
3. Tunggu **maksimal ±30 detik** (polling server). Praktikan B menerima notifikasi **"Tagihan Denda Keterlambatan — Rp 15.000 untuk sesi ..."**.

> Ini momen "wow". Biarkan dosen melihat notif muncul sendiri. Kalimat: *"backend saya mendeteksi keterlambatan, menerbitkan tepat satu tagihan, dan mengirim notifikasi ke pemilik tagihan — otomatis, tanpa sentuhan manual."*

### Langkah 4 — Lihat tagihan & bayar via Midtrans

**HP 2 (Praktikan B):**
1. Buka layar **Tagihan**.
2. Ada 1 tagihan: nama sesi, lab, nominal, status **Pending**, banner "Midtrans Sandbox — simulasi, bukan uang nyata".
3. Tekan **Bayar Rp 15.000**.
4. Browser in-app terbuka ke **halaman Snap Midtrans Sandbox**.
5. Pilih metode, misal **QRIS** atau **GoPay/VA** → lanjut.
6. Di layar simulasi Midtrans, tekan **Simulasi Pembayaran Berhasil** (tombol oranye "Pay/Succeed" — teks persisnya bisa berbeda, ikuti layar sandbox).
7. **Hasil:** halaman Snap menampilkan **Payment Successful / Berhasil**.

### Langkah 5 — Status berubah otomatis

**HP 2:**
1. Tutup browser Midtrans, kembali ke app.
2. Buka **Tagihan** → tunggu maks ±30 detik (polling server mengecek status ke Midtrans).
3. **Hasil:** status tagihan berubah **Lunas/Paid** **tanpa refresh**.
4. Notifikasi **"Pembayaran Denda Berhasil"** masuk.

**HP 1 (Asprak):**
5. Buka **Dashboard Aslab** → bagian keuangan → angka denda masuk ke riwayat hari ini.
6. Bagian terkecil ini menunjukkan agregat **fineDaily** ikut terupdate.

### Langkah 6 — Riwayat pembayaran persisten

**HP 2:**
1. Buka **Riwayat Pembayaran**.
2. Tampil: nominal, tanggal bayar WIB, tanggal tagihan (terpisah), lab, sesi, metode pembayaran, ID order, status Lunas.
3. **Tutup app total** (swipe away / force close), buka lagi, login tetap, buka Riwayat lagi.
4. **Hasil:** transaksi masih ada. Kalimat: *"data pembayaran persisten di Firestore, bukan cache lokal."*

### Langkah 7 — Bukti bayar tidak mengubah kehadiran

**HP 1 (Asprak):**
1. Buka Rekap lagi → praktikan B tetap **⏱ Terlambat +X menit**, **bukan** berubah jadi Hadir.
2. Kalimat: *"pelunasan denda tidak pernah memodifikasi catatan kehadiran."*

---

## 2. Skenario negatif yang wajib ditunjukkan (pilih minimal 3)

### N1 — Presensi di luar radius ditolak
**HP 2:** jauhi area lab (atau matikan GPS), coba presensi → ditolak dengan pesan jelas, tombol presensi tidak menambah data. Kalau sulit simulasi jauh di kelas: bilang saja *"validasi radius dijalankan server-side di Security Rules; baris berikutnya menunjukkan itu"* → lanjut N3.

### N2 — Presensi ganda ditolak
**HP 2:** praktikan A yang sudah hadir coba presensi lagi → ditolak / tombol disabled. **Rekap tidak bertambah duplikat.**

### N3 — Klien tidak bisa menulis tagihan/pembayaran langsung
Ini paling kuat. Ceritakan: *"aturan keamanan Firestore menolak penulisan langsung dari aplikasi ke koleksi tagihan dan pembayaran — hanya backend yang boleh."* Kalau dosen mau bukti cepat: di Firebase Console → Firestore → coba edit satu dokumen fines (pemilik proyek boleh lewat console, jelaskan itu jalur admin) — klien biasa **tidak punya** tombol untuk itu. Poin kunci: di APK tidak ada jalur untuk membuat tagihan palsu.

### N4 — Tutup Snap tanpa bayar = status tetap Pending, tidak dobel
**HP 2:** buat tagihan kedua (praktikan lain terlambat, atau tunda bayar tagihan yang ada) → tekan **Bayar** → **tutup browser Midtrans tanpa bayar** → kembali ke Tagihan → status masih **Pending**. Tekan **Bayar** lagi → Snap terbuka lagi dengan **order yang sama** (lihat ID di URL/detail), tidak menciptakan order baru.

### N5 — Izin disetujui membatalkan denda
1. Praktikan C telat (denda terbit, status Pending).
2. Praktikan C buka **Izin** → isi alasan ≥ 10 karakter, cantumkan kata yang dikenali model (contoh: *"Sakit demam, ada surat dokter"*) → kirim → label sentimen tampil sebagai info pendukung.
3. Asprak buka **Review Izin** → **Setujui**.
4. **Hasil di HP praktikan C:** notif "Pengajuan Izin: Disetujui", tagihan denda berubah **Dibatalkan (Bebas Denda)**, rekap menampilkan **✎ Izin (excused)** — kehadiran tidak berubah jadi Hadir.

### N6 — Offline ditolak aman
**HP 2:** matikan WiFi/data → banner offline muncul → tombol tulis (presensi/bayar) dinonaktifkan atau ditolak dengan pesan → nyalakan lagi.

### N7 — Push tidak sampai? In-app banner jalan
Kalau izin notifikasi di HP ditolak: app tetap jalan, muncul banner notifikasi dalam-app, tidak crash.

---

## 3. Jawaban siap pakai kalau dosen bertanya

**"Backend-nya jalan di mana?"**
"Backend tepercaya kami jalankan lokal di laptop sesuai arahan asprak — tanpa Cloud Functions dan tanpa biaya. Server Key Midtrans hanya ada di laptop, tidak pernah ada di APK."

**"Kenapa status pembayaran bisa dipercaya?"**
"Kami tidak percaya respons dari HP. Status final selalu diverifikasi server-to-server langsung ke Midtrans Core API pakai Server Key, lalu ditulis atomik ke Firestore. Respons klien hanya penanda sementara."

**"Kalau webhook?"**
"Laptop tidak punya URL publik, jadi webhook diputar: server menarik status Midtrans tiap 30 detik dan setiap kali praktikan membuka tagihan. Verifikasinya tetap server-to-server, sama kekuatannya dengan webhook, hanya arah komunikasinya pull bukan push."

**"Anti-GPS palsu?"**
"Validasi radius dijalankan di Security Rules server-side, jadi klien tidak bisa lewat. Tapi koordinat berasal dari perangkat; anti-spoofing penuh butuh device attestation yang di luar cakupan tugas — ini terdokumentasi di PRD."

**"Kenapa pakai polling, bukan trigger?"**
"Cloud Functions butuh plan berbayar. Polling 30 detik memakai idempotency key sehingga tidak ada tagihan ganda dan tidak ada notifikasi dobel."

---

## 4. Checklist gladi (dikerjakan sekali sebelum demo)

- [ ] `server/.env` terisi `MIDTRANS_SERVER_KEY=***`
- [ ] `cd server && npm start` → muncul `listening`
- [ ] `npx expo start` → app bisa dibuka di HP
- [ ] `adb reverse tcp:3000 tcp:3000` sudah dijalankan setelah HP tercolok
- [ ] Login 2 akun (Asprak di HP 1, Praktikan di HP 2)
- [ ] Ada 1 sesi yang bisa dibuka, jam mulainya memungkinkan simulasi "terlambat"
- [ ] Data lab: radius kecil (mis. 50 m), grace period 10 menit, denda Rp 15.000
- [ ] HP 2: izin notifikasi **diberikan**
- [ ] Cadangan: kalau push gagal, in-app banner tetap memunculkan info

## 5. Batal/demo gagal — penyelamat cepat

| Gejala | Perbaikan cepat |
|---|---|
| App bilang "Alamat backend belum diatur" | `.env.local` tidak terbaca → restart `npx expo start` (tekan `r`) |
| Bayar → error "Sandbox belum dikonfigurasi" | `MIDTRANS_SERVER_KEY` kosong/salah di `server/.env` → isi, restart `npm start` |
| Tagihan tidak terbit setelah telat | pastikan denda > 0 di lab, presensi benar-benar lewat grace period, tunggu 30 detik |
| Notif tidak muncul | cek izin notifikasi HP; in-app banner tetap jalan, lanjut demo |
| `adb reverse` hilang | jalankan ulang perintahnya |
| Server mati | `cd server && npm start` ulang; data Firestore aman, watermark polling melanjutkan dari posisi terakhir |
