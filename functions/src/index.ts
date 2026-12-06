import crypto from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { defineSecret } from 'firebase-functions/params';
import { setGlobalOptions } from 'firebase-functions/v2';
import {
  onDocumentCreated,
  onDocumentUpdated,
  onDocumentWritten,
} from 'firebase-functions/v2/firestore';
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';

import { recordTrustedAttendance, refreshLabFineDay } from './attendance';
import {
  buildPushMessage,
  evaluateAttendanceLateness,
} from './helpers';
import {
  buildWorkflowPushMessage,
  hasScheduleChanged,
  resolveTargetedClassRecipients,
  sendTargetedGroupPush,
  sendUserPush as sendTargetedUserPush,
} from './notifications';
import { createSnap, getStatus, isAmount, isOrderId, isSandboxKey, isSnapCheckout, SNAP_MINUTES, verifyNotice } from './midtrans';

initializeApp();
const db = getFirestore();

setGlobalOptions({ region: 'asia-southeast2' });

export { submitRegistration, reviewRegistration } from './registration';

export const onRegistrationRequested = onDocumentCreated(
  'registrationRequests/{uid}',
  async (event) => {
    const data = event.data?.data();
    if (!data || data.status !== 'pending') return;

    const { uid } = event.params;
    if (data.uid !== uid) return;
    if (data.requestedRole !== 'praktikan' && data.requestedRole !== 'asprak') return;

    const aslabSnap = await db.collection('users').where('role', '==', 'aslab').get();
    const recipientUids = aslabSnap.docs.map((docSnap) => docSnap.id);

    await sendTargetedGroupPush(
      db,
      recipientUids,
      {
        title: 'Pengajuan Registrasi Baru',
        body: 'Terdapat pengajuan akun baru yang menunggu verifikasi.',
        data: {
          type: 'registration_requested',
          registrationUid: uid,
        },
      },
      `registration_requested_${uid}`,
    );
  },
);

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function resolveAttendedAtMs(attendedAt: unknown): number {
  if (attendedAt instanceof Timestamp) {
    return attendedAt.toMillis();
  }
  if (
    attendedAt &&
    typeof attendedAt === 'object' &&
    'toMillis' in attendedAt &&
    typeof (attendedAt as { toMillis: unknown }).toMillis === 'function'
  ) {
    return (attendedAt as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function toExpiresAtMs(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (
    value &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as { toMillis: unknown }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export const recordAttendance = onCall(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'Autentikasi diperlukan.');
  }
  return await recordTrustedAttendance(db, uid, request.data);
});

export const onAttendanceCreated = onDocumentCreated(
  'sessions/{sessionId}/attendance/{uid}',
  async (event) => {
    const data = event.data?.data();
    if (!data) return;

    const { sessionId, uid } = event.params;
    const sessionSnap = await db.collection('sessions').doc(sessionId).get();
    if (!sessionSnap.exists) return;
    const sessionData = sessionSnap.data() ?? {};

    const labId = typeof sessionData.labId === 'string' ? sessionData.labId : null;
    const labSnap = labId ? await db.collection('laboratories').doc(labId).get() : null;
    const labData = labSnap?.exists ? labSnap.data() ?? {} : {};

    const gracePeriodMinutes =
      typeof labData.gracePeriodMinutes === 'number' && Number.isFinite(labData.gracePeriodMinutes)
        ? labData.gracePeriodMinutes
        : 0;

    const sessionDate = typeof sessionData.date === 'string' ? sessionData.date : null;
    const sessionStartTime = typeof sessionData.startTime === 'string' ? sessionData.startTime : null;

    let lateness: { onTime: boolean; lateMinutes: number };
    if (typeof data.onTime === 'boolean' && typeof data.lateMinutes === 'number') {
      lateness = {
        onTime: data.onTime,
        lateMinutes: data.onTime ? 0 : Math.max(1, Math.round(data.lateMinutes)),
      };
    } else if (sessionDate && sessionStartTime) {
      lateness = evaluateAttendanceLateness({
        attendedAtMs: resolveAttendedAtMs(data.attendedAt),
        sessionDate,
        sessionStartTime,
        gracePeriodMinutes,
      });
    } else if (typeof data.onTime === 'boolean') {
      lateness = {
        onTime: data.onTime,
        lateMinutes:
          !data.onTime && typeof data.lateMinutes === 'number' && data.lateMinutes > 0
            ? Math.round(data.lateMinutes)
            : !data.onTime
              ? 1
              : 0,
      };
    } else {
      lateness = { onTime: true, lateMinutes: 0 };
    }

    if (data.onTime !== lateness.onTime || data.lateMinutes !== lateness.lateMinutes) {
      await event.data!.ref.update({
        onTime: lateness.onTime,
        lateMinutes: lateness.lateMinutes,
      });
    }

    if (lateness.onTime) {
      return;
    }

    const lateFineAmount = labData.lateFineAmount;
    if (typeof lateFineAmount !== 'number' || !Number.isFinite(lateFineAmount) || lateFineAmount <= 0) {
      return;
    }

    const fineId = `${sessionId}_${uid}`;
    const fineRef = db.collection('fines').doc(fineId);
    const permissionRef = db.collection('permissions').doc(fineId);
    const sessionTitle =
      typeof sessionData.title === 'string' && sessionData.title.trim()
        ? sessionData.title
        : 'Sesi Praktikum';
    const studentName = typeof data.name === 'string' ? data.name : 'Praktikan';

    const created = await db.runTransaction(async (tx) => {
      // Approval and fine creation must share the same transaction snapshot.
      const [existing, permission] = await tx.getAll(fineRef, permissionRef);
      if (existing.exists || permission.data()?.status === 'disetujui') return false;
      tx.set(fineRef, {
        uid,
        name: studentName,
        sessionId,
        ...(labId ? { labId } : {}),
        sessionTitle,
        attendancePath: `sessions/${sessionId}/attendance/${uid}`,
        amount: lateFineAmount,
        status: 'pending',
        canceledReason: null,
        activeOrderId: null,
        paymentLock: null,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      return true;
    });

    if (created) {
      await sendTargetedUserPush(
        db,
        uid,
        buildPushMessage('fine.created', sessionTitle, lateFineAmount, fineId),
        `fine_created_${fineId}`,
      );
    }
  },
);

export const onFineWritten = onDocumentWritten('fines/{fineId}', async (event) => {
  const before = event.data?.before.data();
  const after = event.data?.after.data();
  if (before && after && before.labId === after.labId && before.amount === after.amount &&
    before.status === after.status && before.createdAt?.isEqual?.(after.createdAt)) return;
  const buckets = new Map<string, { labId: string; date: Date }>();
  for (const fine of [before, after]) {
    if (typeof fine?.labId !== 'string' || !fine.labId || !(fine.createdAt instanceof Timestamp)) continue;
    const date = fine.createdAt.toDate();
    buckets.set(JSON.stringify([fine.labId, new Date(date.getTime() + 7 * 3600_000).toISOString().slice(0, 10)]), { labId: fine.labId, date });
  }
  await Promise.all([...buckets.values()].map(({ labId, date }) => refreshLabFineDay(db, labId, date)));
});

export const onSessionUpdated = onDocumentUpdated('sessions/{sessionId}', async (event) => {
  const before = event.data?.before.data();
  const after = event.data?.after.data();
  if (!before || !after) return;

  const type = before.status === 'belum_dibuka' && after.status === 'dibuka' ? 'session_opened'
    : before.status === 'dibuka' && after.status === 'ditutup' ? 'session_closed' : null;
  if (!type) return;

  const sessionId = event.params.sessionId;
  const classId = typeof after.classId === 'string' ? after.classId : '';
  const labId = typeof after.labId === 'string' ? after.labId : null;
  const sessionTitle =
    typeof after.title === 'string' && after.title.trim() ? after.title.trim() : 'Sesi Praktikum';

  let labName: string | undefined;
  if (labId) {
    const labSnap = await db.collection('laboratories').doc(labId).get();
    const rawName = labSnap.exists ? labSnap.data()?.name : undefined;
    if (typeof rawName === 'string' && rawName.trim()) {
      labName = rawName.trim();
    }
  }

  const recipients = await resolveTargetedClassRecipients(db, classId, labId);
  await sendTargetedGroupPush(
    db,
    recipients,
    buildWorkflowPushMessage({
      type,
      sessionId,
      sessionTitle,
      classId,
      labName,
    }),
    `${type}_${sessionId}`,
  );
});

export const onScheduleUpdated = onDocumentUpdated('schedules/{scheduleId}', async (event) => {
  const before = event.data?.before.data() as Record<string, unknown> | undefined;
  const after = event.data?.after.data() as Record<string, unknown> | undefined;
  if (!before || !after) return;

  if (!hasScheduleChanged(before, after)) {
    return;
  }

  const scheduleId = event.params.scheduleId;
  const classId = typeof after.classId === 'string' ? after.classId : '';
  const labId = typeof after.labId === 'string' ? after.labId : null;
  const course =
    typeof after.course === 'string' && after.course.trim() ? after.course.trim() : 'Praktikum';

  const recipients = await resolveTargetedClassRecipients(db, classId, labId);
  await sendTargetedGroupPush(
    db,
    recipients,
    buildWorkflowPushMessage({
      type: 'schedule_changed',
      scheduleId,
      course,
      classId,
    }),
    `schedule_changed_${event.id}`,
  );
});

export const onPermissionUpdated = onDocumentUpdated('permissions/{permissionId}', async (event) => {
  const before = event.data?.before.data();
  const after = event.data?.after.data();
  if (!before || !after) return;

  const sessionId = typeof after.sessionId === 'string' ? after.sessionId : '';
  const uid = typeof after.uid === 'string' ? after.uid : '';
  const sessionTitle =
    typeof after.sessionTitle === 'string' && after.sessionTitle.trim()
      ? after.sessionTitle.trim()
      : 'Sesi Praktikum';

  if (before.status !== 'disetujui' && after.status === 'disetujui' && sessionId && uid) {
    const fineRef = db.collection('fines').doc(`${sessionId}_${uid}`);
    await db.runTransaction(async (tx) => {
      const fineSnap = await tx.get(fineRef);
      if (!fineSnap.exists) return;
      const fineData = fineSnap.data();
      if (fineData?.status !== 'pending' && fineData?.status !== 'failed') return;
      tx.update(fineRef, {
        status: 'dibatalkan',
        canceledReason: 'Izin disetujui oleh Asprak',
        activeOrderId: null,
        paymentLock: null,
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
  }

  if (
    before.status === 'menunggu' &&
    (after.status === 'disetujui' || after.status === 'ditolak') &&
    uid
  ) {
    const permissionId = event.params.permissionId;
    await sendTargetedUserPush(
      db,
      uid,
      buildWorkflowPushMessage({
        type: 'permission_decided',
        permissionId,
        sessionTitle,
        status: after.status,
      }),
      `permission_decided_${permissionId}_${after.status}`,
    );
  }
});

const midtransKey = defineSecret('MIDTRANS_SERVER_KEY');
const paymentOptions = { secrets: [midtransKey] };
const PROVIDER = 'midtrans-sandbox';

function serverKey() {
  const key = midtransKey.value()?.trim() ?? '';
  if (!isSandboxKey(key)) throw new HttpsError('failed-precondition', 'Midtrans Sandbox belum dikonfigurasi.', {
    reason: 'midtrans-sandbox-not-configured',
  });
  return key;
}

function validFineId(id: unknown): id is string {
  return typeof id === 'string' && !!id.trim() && !id.includes('/') && id !== '.' && id !== '..' &&
    !/^__.*__$/.test(id) && Buffer.byteLength(id) <= 1500;
}

function ownerRequest(uid: string | undefined, id: unknown) {
  if (!uid) throw new HttpsError('unauthenticated', 'Autentikasi diperlukan.');
  if (!validFineId(id)) throw new HttpsError('invalid-argument', 'ID tagihan tidak valid.');
  return { uid, fineId: id, fineRef: db.collection('fines').doc(id) };
}

type Order = { orderId: string; fineId: string; uid: string; amount: number };
function matchesOrder(data: FirebaseFirestore.DocumentData | undefined, order: Order) {
  return data?.provider === PROVIDER && data.orderId === order.orderId && data.uid === order.uid &&
    data.fineId === order.fineId && data.amount === order.amount;
}
function mismatch() { return new HttpsError('failed-precondition', 'Sesi pembayaran tidak cocok.', { reason: 'payment-order-mismatch' }); }
function busy() { return new HttpsError('aborted', 'Permintaan pembayaran sedang diproses. Coba sesaat lagi.'); }
const payable = (status: unknown) => status === 'pending' || status === 'failed';

export const createPayment = onCall(paymentOptions, async (request) => {
  const { uid, fineId, fineRef } = ownerRequest(request.auth?.uid, request.data?.fineId);
  const claimId = crypto.randomUUID();
  for (let i = 0; i < 4; i++) {
    const result = await db.runTransaction(async tx => {
      const fine = (await tx.get(fineRef)).data();
      if (!fine) throw new HttpsError('not-found', 'Tagihan tidak ditemukan.');
      if (fine.uid !== uid) throw new HttpsError('permission-denied', 'Anda bukan pemilik tagihan ini.');
      if (!payable(fine.status) || !isAmount(fine.amount)) throw new HttpsError('failed-precondition', 'Tagihan tidak dapat dibayar.');
      serverKey(); // No reservation on missing/wrong-environment configuration.
      const now = Date.now();
      const active = fine.activeOrderId;
      if (active != null && !isOrderId(active)) throw mismatch(); // Leave historical records untouched.
      const orderId: string = active ?? `MID-${crypto.randomUUID()}`;
      const order: Order = { orderId, fineId, uid, amount: fine.amount };
      const paymentRef = db.collection('payments').doc(orderId);
      let started = now;
      if (active) {
        const payment = (await tx.get(paymentRef)).data();
        if (!payment || !matchesOrder(payment, order) || payment.status !== 'pending') throw mismatch();
        const expiry = toExpiresAtMs(payment.expiresAt);
        if (!expiry) throw mismatch();
        if (expiry <= now) return { kind: 'expired' as const, order };
        if (payment.redirectUrl != null) {
          if (!isSnapCheckout(payment.redirectUrl, payment.checkoutToken)) throw mismatch();
          return { kind: 'open' as const, checkout: { token: String(payment.checkoutToken), redirectUrl: String(payment.redirectUrl) } };
        }
        started = expiry - SNAP_MINUTES * 60_000;
      }
      if (fine.paymentLock?.untilMs > now) return { kind: 'wait' as const };
      if (!active) tx.create(paymentRef, {
        ...order, provider: PROVIDER, status: 'pending', paymentType: null, transactionTime: null,
        expiresAt: Timestamp.fromMillis(started + SNAP_MINUTES * 60_000), createdAt: FieldValue.serverTimestamp(),
      });
      tx.update(fineRef, { status: 'pending', activeOrderId: orderId, paymentLock: { claimId, untilMs: now + 15_000 }, updatedAt: FieldValue.serverTimestamp() });
      return { kind: 'claimed' as const, order, paymentRef, started };
    });
    if (result.kind === 'open') return result.checkout;
    if (result.kind === 'wait') { await sleep(200); continue; }
    if (result.kind === 'expired') {
      throw new HttpsError('failed-precondition', 'Sesi pembayaran berakhir. Tunggu konfirmasi Midtrans sebelum mencoba lagi.', { reason: 'payment-check-status' });
    }
    const { order, paymentRef, started } = result;
    try {
      const checkout = await createSnap(serverKey(), order.orderId, order.amount, started, fetch);
      await db.runTransaction(async tx => {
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
      await db.runTransaction(async tx => {
        const fine = (await tx.get(fineRef)).data();
        if (fine?.activeOrderId === order.orderId && fine.paymentLock?.claimId === claimId) tx.update(fineRef, { paymentLock: null });
      });
      if (err instanceof HttpsError) throw err;
      throw new HttpsError('unavailable', 'Checkout Midtrans Sandbox belum tersedia.');
    }
  }
  throw busy();
});

function parseMidtransTime(value: unknown): Timestamp | null {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(value)) return null;
  const iso = value.replace(' ', 'T');
  const ms = Date.parse(`${iso}+07:00`);
  return ms >= Date.parse('0001-01-01T00:00:00Z') && new Date(ms + 7 * 3600_000).toISOString().slice(0, 19) === iso
    ? Timestamp.fromMillis(ms) : null;
}

async function reconcileWebhook(order: Order, key: string) {
  const checkedAt = Date.now();
  let transactionTime: unknown, verifiedPaidTime: unknown;
  const verified = await getStatus(key, order.orderId, order.amount, async (...args) => {
    const response = await fetch(...args);
    // ponytail: read dates from the same response; move date parsing into the gateway adapter when its contract changes.
    if (response.ok) {
      const body = await response.clone().json();
      transactionTime = body?.transaction_time;
      if (body?.transaction_status === 'settlement') verifiedPaidTime = body.settlement_time;
      if (body?.transaction_status === 'capture') verifiedPaidTime = transactionTime;
    }
    return response;
  }).catch(() => {
    throw new HttpsError('unavailable', 'Status belum dapat diverifikasi. Coba lagi.');
  });
  // A notification implies a transaction exists. Allow Midtrans to retry during a status API lag.
  if (!verified) throw new HttpsError('unavailable', 'Status belum tersedia.');
  const paidAt = verified.state === 'success' ? parseMidtransTime(verifiedPaidTime) : null;
  const paymentRef = db.collection('payments').doc(order.orderId);
  const fineRef = db.collection('fines').doc(order.fineId);
  const change = await db.runTransaction(async tx => {
    const payment = (await tx.get(paymentRef)).data();
    const fine = (await tx.get(fineRef)).data();
    if (!payment || !matchesOrder(payment, order) || !fine || fine.uid !== order.uid || fine.amount !== order.amount) throw mismatch();
    const expiry = toExpiresAtMs(payment.expiresAt);
    if (!expiry) throw mismatch();
    // Snap retries failed attempts on the SAME order while its page is open.
    // Never expire an in-flight (pending/challenge) transaction on local time alone.
    const failed = checkedAt >= expiry && verified.state === 'unsuccessful';
    const next = verified.state === 'success' ? 'success' : failed ? 'failed' : null;
    // A card may already be successful at capture, before settlement supplies a date.
    if (payment.status === 'success' && payment.transactionId === verified.transactionId && !payment.paidAt && paidAt) {
      tx.update(paymentRef, { paidAt });
    }
    if (payment.status !== 'pending' || !next) return { status: fine.status };
    tx.update(paymentRef, {
      status: next, paymentType: verified?.paymentType ?? null, transactionId: verified?.transactionId ?? null,
      transactionTime: parseMidtransTime(transactionTime),
      ...(next === 'success' ? { paidAt } : {}),
      updatedAt: FieldValue.serverTimestamp(),
    });
    // Keep accurate order history, but never revive or settle a different fine/order.
    if (fine.activeOrderId !== order.orderId || !payable(fine.status)) return { status: fine.status };
    const status = next === 'success' ? 'paid' : 'failed';
    tx.update(fineRef, { status, activeOrderId: null, paymentLock: null, updatedAt: FieldValue.serverTimestamp() });
    return { status, event: next === 'success' ? 'payment.success' as const : 'payment.failed' as const,
      title: String(fine.sessionTitle || 'Sesi Praktikum') };
  });
  if (change.event) {
    await sendTargetedUserPush(db, order.uid, buildPushMessage(change.event, change.title, order.amount, order.orderId),
      `payment_${change.event}_${order.orderId}`).catch(() => undefined);
  }
  return change.status;
}

export const midtransPaymentWebhook = onRequest(paymentOptions, async (req, res) => {
  if (req.method !== 'POST') { res.status(405).json({ ok: false }); return; }
  try {
    const key = serverKey();
    const signed = verifyNotice(req.body, key);
    if (!signed) { res.status(403).json({ ok: false }); return; }
    const payment = (await db.collection('payments').doc(signed.orderId).get()).data();
    if (!payment) { res.status(404).json({ ok: false }); return; }
    if (payment.provider !== PROVIDER || payment.orderId !== signed.orderId || signed.amount !== payment.amount ||
        !validFineId(payment.fineId) || typeof payment.uid !== 'string' || !payment.uid) {
      res.status(400).json({ ok: false }); return;
    }
    await reconcileWebhook({ ...signed, uid: payment.uid, fineId: payment.fineId }, key);
    res.status(200).json({ ok: true });
  } catch (err) {
    const details = err instanceof HttpsError ? err.details : null;
    const inconsistent = details && typeof details === 'object' && 'reason' in details && details.reason === 'payment-order-mismatch';
    res.status(inconsistent ? 400 : 503).json({ ok: false });
  }
});

export const checkPaymentStatus = onCall(paymentOptions, async (request) => {
  const { uid, fineId, fineRef } = ownerRequest(request.auth?.uid, request.data?.fineId);
  const fine = (await fineRef.get()).data();
  if (!fine || fine.uid !== uid) throw new HttpsError('permission-denied', 'Tagihan tidak dapat diakses.');
  if (fine.status === 'paid' || fine.status === 'dibatalkan') return { status: fine.status };
  const orderId = fine.activeOrderId;
  if (orderId == null) return { status: fine.status === 'failed' ? 'failed' : 'no-session' };
  if (!isOrderId(orderId) || !isAmount(fine.amount)) throw mismatch();
  const order: Order = { uid, fineId, orderId, amount: fine.amount };
  const payment = (await db.collection('payments').doc(orderId).get()).data();
  if (!matchesOrder(payment, order)) throw mismatch();
  // Notifications can be lost, so ask Midtrans directly. Only its verified answer can settle the
  // order (same transaction as the webhook, same deliveryKey). Offline gateway => stored status.
  const key = midtransKey.value()?.trim() ?? '';
  if (payable(fine.status) && isSandboxKey(key)) await reconcileWebhook(order, key).catch(() => undefined);
  return { status: (await fineRef.get()).data()?.status ?? fine.status };
});
