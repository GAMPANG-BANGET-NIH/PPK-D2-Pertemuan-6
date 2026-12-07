require('dotenv').config();
const crypto = require('node:crypto');
const express = require('express');
const { FieldValue, Timestamp } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');

const { db } = require('./firebase');
const { HttpError, isAllowedCorsOrigin } = require('./helpers');
const { PROVIDER, matchesOrder, payable, toExpiresAtMs, reconcilePayment } = require('./billing');
const { createSnap, isAmount, isOrderId, isSandboxKey, isSnapCheckout, SNAP_MINUTES } = require('./midtrans');
const { submitRegistration, reviewRegistration } = require('./registration');
const { startPolling } = require('./polling');

const PORT = Number(process.env.PORT) || 3000;

process.on('unhandledRejection', (reason) => {
  console.error('[server] unhandledRejection', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[server] uncaughtException', err?.stack ?? err);
});

function serverKey() {
  const key = process.env.MIDTRANS_SERVER_KEY?.trim() ?? '';
  if (!isSandboxKey(key)) {
    throw new HttpError(412, 'failed-precondition', 'Midtrans Sandbox belum dikonfigurasi.');
  }
  return key;
}

function fail(res, err) {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message } });
    return;
  }
  console.error('[server]', err?.stack ?? err);
  res.status(500).json({ error: { code: 'internal', message: 'Terjadi kesalahan pada server.' } });
}

function requireAuth(req, res, next) {
  const header = req.get('authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) {
    res.status(401).json({ error: { code: 'unauthenticated', message: 'Autentikasi diperlukan.' } });
    return;
  }
  getAuth().verifyIdToken(match[1])
    .then((decoded) => {
      req.uid = decoded.uid;
      req.token = decoded;
      next();
    })
    .catch(() => {
      res.status(401).json({ error: { code: 'unauthenticated', message: 'Sesi login tidak valid. Silakan masuk kembali.' } });
    });
}

// ==================================================
// PAYMENT
// ==================================================

function validFineId(id) {
  return typeof id === 'string' && !!id.trim() && !id.includes('/') && id !== '.' && id !== '..' &&
    !/^__.*__$/.test(id) && Buffer.byteLength(id) <= 1500;
}

function ownerRequest(uid, id) {
  if (!validFineId(id)) throw new HttpError(400, 'invalid-argument', 'ID tagihan tidak valid.');
  return { uid, fineId: id, fineRef: db.collection('fines').doc(id) };
}

function mismatch() {
  return new HttpError(412, 'failed-precondition', 'Sesi pembayaran tidak cocok.');
}

function busy() {
  return new HttpError(409, 'aborted', 'Permintaan pembayaran sedang diproses. Coba sesaat lagi.');
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function createPayment(uid, body) {
  const { fineId, fineRef } = ownerRequest(uid, body?.fineId);
  const claimId = crypto.randomUUID();
  for (let i = 0; i < 4; i++) {
    const result = await db.runTransaction(async (tx) => {
      const fine = (await tx.get(fineRef)).data();
      if (!fine) throw new HttpError(404, 'not-found', 'Tagihan tidak ditemukan.');
      if (fine.uid !== uid) throw new HttpError(403, 'permission-denied', 'Anda bukan pemilik tagihan ini.');
      if (!payable(fine.status) || !isAmount(fine.amount)) {
        throw new HttpError(412, 'failed-precondition', 'Tagihan tidak dapat dibayar.');
      }
      serverKey(); // No reservation on missing/wrong-environment configuration.
      const now = Date.now();
      const active = fine.activeOrderId;
      if (active != null && !isOrderId(active)) throw mismatch(); // Leave historical records untouched.
      const orderId = active ?? `MID-${crypto.randomUUID()}`;
      const order = { orderId, fineId, uid, amount: fine.amount };
      const paymentRef = db.collection('payments').doc(orderId);
      let started = now;
      if (active) {
        const payment = (await tx.get(paymentRef)).data();
        if (!payment || !matchesOrder(payment, order) || payment.status !== 'pending') throw mismatch();
        const expiry = toExpiresAtMs(payment.expiresAt);
        if (!expiry) throw mismatch();
        if (expiry <= now) return { kind: 'expired', order };
        if (payment.redirectUrl != null) {
          if (!isSnapCheckout(payment.redirectUrl, payment.checkoutToken)) throw mismatch();
          return { kind: 'open', checkout: { token: String(payment.checkoutToken), redirectUrl: String(payment.redirectUrl) } };
        }
        started = expiry - SNAP_MINUTES * 60_000;
      }
      if (fine.paymentLock?.untilMs > now) return { kind: 'wait' };
      if (!active) {
        tx.create(paymentRef, {
          ...order, provider: PROVIDER, status: 'pending', paymentType: null, transactionTime: null,
          expiresAt: Timestamp.fromMillis(started + SNAP_MINUTES * 60_000), createdAt: FieldValue.serverTimestamp(),
        });
      }
      tx.update(fineRef, { status: 'pending', activeOrderId: orderId, paymentLock: { claimId, untilMs: now + 15_000 }, updatedAt: FieldValue.serverTimestamp() });
      return { kind: 'claimed', order, paymentRef, started };
    });
    if (result.kind === 'open') return result.checkout;
    if (result.kind === 'wait') {
      await sleep(200);
      continue;
    }
    if (result.kind === 'expired') {
      throw new HttpError(412, 'failed-precondition', 'Sesi pembayaran berakhir. Tunggu konfirmasi Midtrans sebelum mencoba lagi.');
    }
    const { order, paymentRef, started } = result;
    try {
      const checkout = await createSnap(serverKey(), order.orderId, order.amount, started, fetch);
      await db.runTransaction(async (tx) => {
        const fine = (await tx.get(fineRef)).data();
        const payment = (await tx.get(paymentRef)).data();
        if (!fine || fine.uid !== uid || fine.amount !== order.amount || !payable(fine.status) ||
            fine.activeOrderId !== order.orderId || fine.paymentLock?.claimId !== claimId ||
            !matchesOrder(payment, order) || payment?.status !== 'pending') throw mismatch();
        tx.update(paymentRef, { checkoutToken: checkout.token, redirectUrl: checkout.redirectUrl, updatedAt: FieldValue.serverTimestamp() });
        tx.update(fineRef, { paymentLock: null });
      });
      return checkout;
    } catch (err) {
      // Timeout may mean the POST succeeded. Release only our lease; retry the SAME order ID.
      await db.runTransaction(async (tx) => {
        const fine = (await tx.get(fineRef)).data();
        if (fine?.activeOrderId === order.orderId && fine.paymentLock?.claimId === claimId) {
          tx.update(fineRef, { paymentLock: null });
        }
      });
      if (err instanceof HttpError) throw err;
      console.error('[payment/create]', err?.stack ?? err);
      throw new HttpError(503, 'unavailable', 'Checkout Midtrans Sandbox belum tersedia.');
    }
  }
  throw busy();
}

async function checkPaymentStatus(uid, body) {
  const { fineId, fineRef } = ownerRequest(uid, body?.fineId);
  const fine = (await fineRef.get()).data();
  if (!fine || fine.uid !== uid) throw new HttpError(403, 'permission-denied', 'Tagihan tidak dapat diakses.');
  if (fine.status === 'paid' || fine.status === 'dibatalkan') return { status: fine.status };
  const orderId = fine.activeOrderId;
  if (orderId == null) return { status: fine.status === 'failed' ? 'failed' : 'no-session' };
  if (!isOrderId(orderId) || !isAmount(fine.amount)) throw mismatch();
  const order = { uid, fineId, orderId, amount: fine.amount };
  const payment = (await db.collection('payments').doc(orderId).get()).data();
  if (!matchesOrder(payment, order)) throw mismatch();
  // Notifikasi bisa hilang, jadi tanya Midtrans langsung. Jawabannya yang menentukan status final.
  const key = process.env.MIDTRANS_SERVER_KEY?.trim() ?? '';
  if (payable(fine.status) && isSandboxKey(key)) {
    await reconcilePayment(db, order, key).catch(() => undefined);
  }
  return { status: (await fineRef.get()).data()?.status ?? fine.status };
}

// ==================================================
// APP
// ==================================================

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  const origin = req.get('origin');
  if (origin && isAllowedCorsOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Accept, Authorization, Content-Type');
    res.setHeader('Access-Control-Max-Age', '600');
    if (req.get('access-control-request-private-network') === 'true') {
      res.setHeader('Access-Control-Allow-Private-Network', 'true');
    }
  }
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});
app.use(express.json({ limit: '32kb' }));

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/payment/create', requireAuth, async (req, res) => {
  try {
    res.json(await createPayment(req.uid, req.body));
  } catch (err) {
    fail(res, err);
  }
});

app.post('/payment/status', requireAuth, async (req, res) => {
  try {
    res.json(await checkPaymentStatus(req.uid, req.body));
  } catch (err) {
    fail(res, err);
  }
});

app.post('/registration/submit', requireAuth, async (req, res) => {
  try {
    await submitRegistration(db, req.uid, req.token?.email, req.body);
    res.json({ ok: true });
  } catch (err) {
    fail(res, err);
  }
});

app.post('/registration/review', requireAuth, async (req, res) => {
  try {
    await reviewRegistration(db, req.uid, req.body);
    res.json({ ok: true });
  } catch (err) {
    fail(res, err);
  }
});

app.use((_req, res) => {
  res.status(404).json({ error: { code: 'not-found', message: 'Endpoint tidak ditemukan.' } });
});

app.use((err, _req, res, _next) => {
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ error: { code: 'invalid-argument', message: 'Body JSON tidak valid.' } });
    return;
  }
  console.error('[server]', err?.stack ?? err);
  res.status(500).json({ error: { code: 'internal', message: 'Terjadi kesalahan pada server.' } });
});

app.listen(PORT, () => {
  console.log(`[server] listening on http://0.0.0.0:${PORT}`);
  startPolling();
});
