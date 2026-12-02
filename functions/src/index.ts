import crypto from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { setGlobalOptions } from 'firebase-functions/v2';
import {
  onDocumentCreated,
  onDocumentUpdated,
  onDocumentWritten,
} from 'firebase-functions/v2/firestore';
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';

import { recomputeFinesAggregate, recordTrustedAttendance, refreshLabFineDay } from './attendance';
import {
  buildPushMessage,
  evaluateAttendanceLateness,
  isAllowedPaymentTransition,
} from './helpers';
import {
  buildWorkflowPushMessage,
  hasScheduleChanged,
  resolveTargetedClassRecipients,
  sendTargetedGroupPush,
  sendUserPush as sendTargetedUserPush,
} from './notifications';
import { isXenditTestCheckout, parseXenditSessionEvent, readXenditTestSession, requestXenditTestSession, verifyXenditCallbackToken } from './xendit';

initializeApp();
const db = getFirestore();

setGlobalOptions({ region: 'asia-southeast2' });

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

    const permissionSnap = await db.collection('permissions').doc(`${sessionId}_${uid}`).get();
    if (permissionSnap.exists && permissionSnap.data()?.status === 'disetujui') {
      return;
    }

    const lateFineAmount = labData.lateFineAmount;
    if (typeof lateFineAmount !== 'number' || !Number.isFinite(lateFineAmount) || lateFineAmount <= 0) {
      return;
    }

    const fineId = `${sessionId}_${uid}`;
    const fineRef = db.collection('fines').doc(fineId);
    const sessionTitle =
      typeof sessionData.title === 'string' && sessionData.title.trim()
        ? sessionData.title
        : 'Sesi Praktikum';
    const studentName = typeof data.name === 'string' ? data.name : 'Praktikan';

    const created = await db.runTransaction(async (tx) => {
      const existing = await tx.get(fineRef);
      if (existing.exists) return false;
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
      await recomputeFinesAggregate(db).catch(() => undefined);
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

  if (before.status === 'dibuka' || after.status !== 'dibuka') {
    return;
  }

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
      type: 'session_opened',
      sessionId,
      sessionTitle,
      classId,
      labName,
    }),
    `session_opened_${sessionId}`,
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
    const canceled = await db.runTransaction(async (tx) => {
      const fineSnap = await tx.get(fineRef);
      if (!fineSnap.exists) return false;
      const fineData = fineSnap.data();
      if (fineData?.status !== 'pending' && fineData?.status !== 'failed') return false;
      tx.update(fineRef, {
        status: 'dibatalkan',
        canceledReason: 'Izin disetujui oleh Asprak',
        activeOrderId: null,
        paymentLock: null,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return true;
    });
    if (canceled) {
      await recomputeFinesAggregate(db).catch(() => undefined);
    }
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

export const createPayment = onCall(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'Autentikasi diperlukan.');
  }

  const fineId = typeof request.data?.fineId === 'string' ? request.data.fineId.trim() : '';
  if (!fineId) {
    throw new HttpsError('invalid-argument', 'ID tagihan wajib diisi.');
  }

  const isEmulator = process.env.FUNCTIONS_EMULATOR === 'true';
  const xenditKey = process.env.XENDIT_TEST_SECRET_KEY?.trim() ?? '';
  if (!isEmulator || !/^xnd_development_\S+$/.test(xenditKey)) {
    throw new HttpsError('failed-precondition', 'Konfigurasi Xendit Test Mode belum lengkap.', {
      reason: 'xendit-test-mode-not-configured',
    });
  }

  const fineRef = db.collection('fines').doc(fineId);
  let claimedOrderId: string | null = null;
  let amount = 0;

  for (let attempt = 0; attempt < 15; attempt++) {
    const txResult = await db.runTransaction(async (tx) => {
      const fineSnap = await tx.get(fineRef);
      if (!fineSnap.exists) {
        throw new HttpsError('not-found', 'Tagihan tidak ditemukan.');
      }
      const fine = fineSnap.data() ?? {};
      if (fine.uid !== uid) {
        throw new HttpsError('permission-denied', 'Anda bukan pemilik tagihan ini.');
      }
      if (fine.status !== 'pending' && fine.status !== 'failed') {
        throw new HttpsError('failed-precondition', 'Tagihan sudah lunas atau dibatalkan.');
      }

      const amount = typeof fine.amount === 'number' ? Math.round(fine.amount) : 0;
      if (amount <= 0) {
        throw new HttpsError('failed-precondition', 'Nominal tagihan tidak valid.');
      }

      const nowMs = Date.now();
      const activeOrderId = typeof fine.activeOrderId === 'string' ? fine.activeOrderId : '';
      let clearedExpiredActive = false;

      if (activeOrderId) {
        const activeRef = db.collection('payments').doc(activeOrderId);
        const activeSnap = await tx.get(activeRef);
        if (activeSnap.exists) {
          const active = activeSnap.data() ?? {};
          if (active.status === 'pending') {
            if (active.provider === 'xendit') {
              if (typeof active.checkoutToken !== 'string' || typeof active.redirectUrl !== 'string' ||
                  !isXenditTestCheckout(active.redirectUrl) || toExpiresAtMs(active.expiresAt) <= nowMs) {
                throw new HttpsError('unavailable', 'Menunggu konfirmasi sesi dari Xendit.');
              }
              return { kind: 'reused_xendit' as const, token: active.checkoutToken, redirectUrl: active.redirectUrl };
            }
            tx.update(activeRef, { status: 'failed', failureReason: 'legacy_provider_retired', updatedAt: FieldValue.serverTimestamp() });
            clearedExpiredActive = true;
          }
        } else {
          clearedExpiredActive = true;
        }
      }

      const lock = fine.paymentLock as { orderId?: string; untilMs?: number } | null | undefined;
      if (lock && typeof lock.untilMs === 'number' && lock.untilMs > nowMs) {
        return { kind: 'wait' as const };
      }

      const orderId = `XDT-${crypto.randomUUID()}`;
      tx.update(fineRef, {
        ...(clearedExpiredActive ? { activeOrderId: null } : {}),
        paymentLock: { orderId, untilMs: nowMs + 15_000 },
      });

      return {
        kind: 'claimed' as const,
        orderId,
        amount,
      };
    });

    if (txResult.kind === 'reused_xendit') {
      return { token: txResult.token, redirectUrl: txResult.redirectUrl };
    }
    if (txResult.kind === 'wait') {
      await sleep(150);
      continue;
    }

    claimedOrderId = txResult.orderId;
    amount = txResult.amount;
    break;
  }

  if (!claimedOrderId) {
    throw new HttpsError('aborted', 'Permintaan pembayaran bersamaan sedang diproses. Coba sesaat lagi.');
  }

  try {
    const gwData = await requestXenditTestSession(xenditKey, claimedOrderId, amount);

    const paymentRef = db.collection('payments').doc(claimedOrderId);
    const expiresTimestamp = Timestamp.fromMillis(gwData.expiresAt);

    await db.runTransaction(async (tx) => {
      const fineSnap = await tx.get(fineRef);
      if (!fineSnap.exists) {
        throw new HttpsError('not-found', 'Tagihan tidak ditemukan.');
      }
      const latestFine = fineSnap.data() ?? {};
      if (latestFine.status === 'paid' || latestFine.status === 'dibatalkan') {
        throw new HttpsError('failed-precondition', 'Tagihan sudah lunas atau dibatalkan.');
      }

      tx.set(paymentRef, {
        fineId,
        uid,
        orderId: claimedOrderId,
        amount,
        status: 'pending',
        paymentType: null,
        transactionTime: null,
        provider: 'xendit',
        checkoutToken: gwData.token,
        redirectUrl: gwData.checkoutUrl,
        expiresAt: expiresTimestamp,
        processedEventIds: [],
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      tx.update(fineRef, {
        activeOrderId: claimedOrderId,
        paymentLock: null,
        updatedAt: FieldValue.serverTimestamp(),
      });
    });

    return { token: gwData.token, redirectUrl: gwData.checkoutUrl };
  } catch (err) {
    await db
      .runTransaction(async (tx) => {
        const snap = await tx.get(fineRef);
        if (!snap.exists) return;
        const lock = snap.data()?.paymentLock as { orderId?: string } | null | undefined;
        if (lock?.orderId === claimedOrderId) {
          tx.update(fineRef, { paymentLock: null });
        }
      })
      .catch(() => undefined);

    if (err instanceof HttpsError) {
      throw err;
    }
    throw new HttpsError('unavailable', 'Gagal membuat sesi checkout Xendit Test Mode.');
  }
});

export const xenditPaymentWebhook = onRequest(async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, message: 'Method Not Allowed' });
    return;
  }

  const authentic = process.env.FUNCTIONS_EMULATOR === 'true' &&
    verifyXenditCallbackToken(process.env.XENDIT_WEBHOOK_TOKEN?.trim() ?? '', req.get('x-callback-token') ?? '');
  if (!authentic) {
    res.status(403).json({ ok: false, message: 'Invalid signature' });
    return;
  }

  const xenditEvent = parseXenditSessionEvent(req.body);
  if (!xenditEvent) {
    res.status(400).json({ ok: false, message: 'Payload Xendit tidak valid.' });
    return;
  }
  const outcome = await applyXenditStatus(xenditEvent);
  res.status(outcome.status).json(outcome.body);
});

export const checkPaymentStatus = onCall(async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Autentikasi diperlukan.');
  const key = process.env.XENDIT_TEST_SECRET_KEY?.trim() ?? '';
  if (process.env.FUNCTIONS_EMULATOR !== 'true' || !/^xnd_development_\S+$/.test(key)) {
    throw new HttpsError('failed-precondition', 'Xendit Test Mode tidak tersedia.');
  }
  const fineId = request.data?.fineId;
  if (typeof fineId !== 'string' || !/^[^/]{1,500}$/.test(fineId) || fineId === '.' || fineId === '..') {
    throw new HttpsError('invalid-argument', 'ID tagihan tidak valid.');
  }
  const fineRef = db.collection('fines').doc(fineId);
  const fine = (await fineRef.get()).data();
  if (!fine || fine.uid !== uid) throw new HttpsError('permission-denied', 'Tagihan tidak dapat diakses.');
  if (fine.status === 'paid' || fine.status === 'dibatalkan') return { status: fine.status };
  const orderId = fine.activeOrderId;
  if (typeof orderId !== 'string' || !/^XDT-[a-f0-9-]{36}$/.test(orderId)) return { status: 'no-session' };
  const payment = (await db.collection('payments').doc(orderId).get()).data();
  if (!payment || payment.fineId !== fineId || payment.uid !== uid || payment.provider !== 'xendit' ||
      typeof payment.checkoutToken !== 'string' || !Number.isSafeInteger(payment.amount) || payment.amount <= 0) {
    throw new HttpsError('failed-precondition', 'Sesi pembayaran tidak cocok.');
  }
  const event = await readXenditTestSession(key, payment.checkoutToken, orderId, payment.amount).catch(() => {
    throw new HttpsError('unavailable', 'Status belum bisa diverifikasi dari Xendit. Coba lagi.');
  });
  if (!event) return { status: 'pending' };
  const outcome = await applyXenditStatus(event);
  if (outcome.status !== 200) throw new HttpsError('failed-precondition', 'Status pembayaran tidak cocok.');
  return { status: (await fineRef.get()).get('status') };
});

async function applyXenditStatus(xenditEvent: NonNullable<ReturnType<typeof parseXenditSessionEvent>>) {
  const { orderId, amount: grossAmountRaw, created: transactionTimeRaw, success } = xenditEvent;
  const eventId = `${xenditEvent.sessionId}:${success ? 'completed' : 'expired'}`;
  const mapped = success
    ? { paymentStatus: 'success' as const, fineStatus: 'paid' }
    : { paymentStatus: 'failed' as const, fineStatus: 'failed' };

  const paymentRef = db.collection('payments').doc(orderId);
  const parsedTxTime = transactionTimeRaw ? new Date(transactionTimeRaw) : null;
  const txTimestamp =
    parsedTxTime && !Number.isNaN(parsedTxTime.getTime())
      ? Timestamp.fromDate(parsedTxTime)
      : FieldValue.serverTimestamp();

  let notifyTarget: {
    uid: string;
    sessionTitle: string;
    amount: number;
    event: 'payment.success' | 'payment.failed';
  } | null = null;

  const outcome = await db.runTransaction(async (tx) => {
    const paymentSnap = await tx.get(paymentRef);
    if (!paymentSnap.exists) {
      return { status: 404, body: { ok: false, message: 'Transaksi tidak ditemukan.' } };
    }

    const paymentData = paymentSnap.data() ?? {};
    if (paymentData.provider !== 'xendit' || paymentData.checkoutToken !== xenditEvent.sessionId) {
      return { status: 400, body: { ok: false, message: 'Sesi pembayaran tidak cocok.' } };
    }
    const expectedAmount =
      typeof paymentData.amount === 'number' ? Math.round(paymentData.amount) : 0;
    if (Math.round(grossAmountRaw) !== expectedAmount) {
      return { status: 400, body: { ok: false, message: 'Nominal pembayaran tidak sesuai.' } };
    }

    const processedEvents = Array.isArray(paymentData.processedEventIds)
      ? (paymentData.processedEventIds as unknown[])
      : [];
    if (eventId && processedEvents.includes(eventId)) {
      return { status: 200, body: { ok: true, deduplicated: true, status: paymentData.status } };
    }

    if (!isAllowedPaymentTransition(paymentData.status, mapped.paymentStatus)) {
      return { status: 200, body: { ok: true, ignored: true, status: paymentData.status } };
    }

    const fineId = typeof paymentData.fineId === 'string' ? paymentData.fineId : '';
    const fineRef = db.collection('fines').doc(fineId);
    const fineSnap = fineId ? await tx.get(fineRef) : null;
    const fineData = fineSnap?.exists ? fineSnap.data() ?? {} : {};

    tx.update(paymentRef, {
      status: mapped.paymentStatus,
      paymentType: 'xendit',
      transactionTime: txTimestamp,
      ...(eventId ? { processedEventIds: FieldValue.arrayUnion(eventId) } : {}),
      updatedAt: FieldValue.serverTimestamp(),
    });

    const fineWasCanceled = fineData.status === 'dibatalkan';
    const fineAlreadyPaid = fineData.status === 'paid';

    if (fineSnap?.exists && fineData.uid === paymentData.uid && Math.round(fineData.amount) === expectedAmount &&
        fineData.activeOrderId === orderId && !fineWasCanceled && !fineAlreadyPaid) {
      tx.update(fineRef, {
        status: mapped.fineStatus,
        ...(mapped.fineStatus !== 'pending' && fineData.activeOrderId === orderId
          ? { activeOrderId: null }
          : {}),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    if (
      !fineWasCanceled &&
      (mapped.paymentStatus === 'success' || mapped.paymentStatus === 'failed')
    ) {
      notifyTarget = {
        uid: String(paymentData.uid ?? ''),
        sessionTitle: String(fineData.sessionTitle ?? 'Sesi Praktikum'),
        amount: expectedAmount,
        event: mapped.paymentStatus === 'success' ? 'payment.success' : 'payment.failed',
      };
    }

    return { status: 200, body: { ok: true, status: mapped.paymentStatus } };
  });

  if (outcome.status === 200 && !('ignored' in outcome.body) && !('deduplicated' in outcome.body)) {
    await recomputeFinesAggregate(db).catch(() => undefined);
  }

  if (notifyTarget) {
    const target = notifyTarget as {
      uid: string;
      sessionTitle: string;
      amount: number;
      event: 'payment.success' | 'payment.failed';
    };
    if (target.uid) {
      await sendTargetedUserPush(
        db,
        target.uid,
        buildPushMessage(target.event, target.sessionTitle, target.amount, orderId),
        `payment_${target.event}_${orderId}`,
      ).catch(() => undefined);
    }
  }

  return outcome;
}
