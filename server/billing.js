const { FieldValue, Timestamp } = require('firebase-admin/firestore');

const { buildPushMessage, evaluateAttendanceLateness, refreshLabFineDay, HttpError } = require('./helpers');
const { getStatus, isAmount, isOrderId } = require('./midtrans');
const { sendUserPush } = require('./notifications');

const PROVIDER = 'midtrans-sandbox';

// ==================================================
// DENDA KETERLAMBATAN (dulu onAttendanceCreated)
// ==================================================

function resolveAttendedAtMs(attendedAt) {
  if (attendedAt instanceof Timestamp) return attendedAt.toMillis();
  if (attendedAt && typeof attendedAt === 'object' && typeof attendedAt.toMillis === 'function') {
    return attendedAt.toMillis();
  }
  return Date.now();
}

async function onAttendanceCreated(db, sessionId, uid, data, attendanceRef) {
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

  let lateness;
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
    await attendanceRef.update({
      onTime: lateness.onTime,
      lateMinutes: lateness.lateMinutes,
    });
  }

  if (lateness.onTime) return;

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

  if (!created) return;

  if (labId) {
    await refreshLabFineDay(db, labId, new Date()).catch(() => undefined);
  }
  await sendUserPush(
    db,
    uid,
    buildPushMessage('fine.created', sessionTitle, lateFineAmount, fineId),
    `fine_created_${fineId}`,
  );
}

// ==================================================
// REKONSILIASI STATUS PEMBAYARAN
// ==================================================

function toExpiresAtMs(value) {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value && typeof value === 'object' && typeof value.toMillis === 'function') {
    return value.toMillis();
  }
  return 0;
}

function matchesOrder(data, order) {
  return data?.provider === PROVIDER && data.orderId === order.orderId && data.uid === order.uid &&
    data.fineId === order.fineId && data.amount === order.amount;
}

function mismatch() {
  return new HttpError(412, 'failed-precondition', 'Sesi pembayaran tidak cocok.');
}

const payable = (status) => status === 'pending' || status === 'failed';

function parseMidtransTime(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(value)) return null;
  const iso = value.replace(' ', 'T');
  const ms = Date.parse(`${iso}+07:00`);
  return ms >= Date.parse('0001-01-01T00:00:00Z') && new Date(ms + 7 * 3600_000).toISOString().slice(0, 19) === iso
    ? Timestamp.fromMillis(ms) : null;
}

async function reconcilePayment(db, order, key) {
  const checkedAt = Date.now();
  let transactionTime, verifiedPaidTime;
  const verified = await getStatus(key, order.orderId, order.amount, async (...args) => {
    const response = await fetch(...args);
    // Read the transaction dates from the same response that verified the order.
    if (response.ok) {
      const body = await response.clone().json();
      transactionTime = body?.transaction_time;
      if (body?.transaction_status === 'settlement') verifiedPaidTime = body.settlement_time;
      if (body?.transaction_status === 'capture') verifiedPaidTime = transactionTime;
    }
    return response;
  }).catch(() => {
    throw new HttpError(503, 'unavailable', 'Status belum dapat diverifikasi. Coba lagi.');
  });
  if (!verified) throw new HttpError(503, 'unavailable', 'Status belum tersedia.');
  const paidAt = verified.state === 'success' ? parseMidtransTime(verifiedPaidTime) : null;
  const paymentRef = db.collection('payments').doc(order.orderId);
  const fineRef = db.collection('fines').doc(order.fineId);
  const change = await db.runTransaction(async (tx) => {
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
      status: next, paymentType: verified.paymentType ?? null, transactionId: verified.transactionId ?? null,
      transactionTime: parseMidtransTime(transactionTime),
      ...(next === 'success' ? { paidAt } : {}),
      updatedAt: FieldValue.serverTimestamp(),
    });
    // Keep accurate order history, but never revive or settle a different fine/order.
    if (fine.activeOrderId !== order.orderId || !payable(fine.status)) return { status: fine.status };
    const status = next === 'success' ? 'paid' : 'failed';
    tx.update(fineRef, { status, activeOrderId: null, paymentLock: null, updatedAt: FieldValue.serverTimestamp() });
    return {
      status,
      event: next === 'success' ? 'payment.success' : 'payment.failed',
      title: String(fine.sessionTitle || 'Sesi Praktikum'),
      labId: typeof fine.labId === 'string' ? fine.labId : null,
      fineDate: fine.createdAt instanceof Timestamp ? fine.createdAt.toDate() : null,
    };
  });
  if (change.event) {
    await sendUserPush(db, order.uid, buildPushMessage(change.event, change.title, order.amount, order.orderId),
      `payment_${change.event}_${order.orderId}`).catch(() => undefined);
  }
  // Padanan onFineWritten: agregat harian ikut diperbarui saat status denda berubah.
  if (change.labId && change.fineDate) {
    await refreshLabFineDay(db, change.labId, change.fineDate).catch(() => undefined);
  }
  return change.status;
}

module.exports = {
  PROVIDER,
  payable,
  matchesOrder,
  toExpiresAtMs,
  mismatch,
  onAttendanceCreated,
  reconcilePayment,
};
