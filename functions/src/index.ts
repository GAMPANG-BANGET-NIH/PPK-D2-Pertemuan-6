import crypto from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { setGlobalOptions } from 'firebase-functions/v2';
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';

import {
  buildPushMessage,
  evaluateAttendanceLateness,
  isAllowedPaymentTransition,
  isLocalSimulatorUrl,
  mapMockGatewayStatus,
  verifyMockWebhookSignature,
} from './helpers';

initializeApp();
const db = getFirestore();

setGlobalOptions({ region: 'asia-southeast2' });

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getPushApiEndpoint(): string {
  const custom = process.env.MOCK_PUSH_ENDPOINT?.trim();
  if (custom && process.env.FUNCTIONS_EMULATOR === 'true' && isLocalSimulatorUrl(custom)) {
    return custom;
  }
  return 'https://exp.host/--/api/v2/push/send';
}

async function sendUserPush(
  uid: string,
  payload: { title: string; body: string; data: Record<string, string> },
): Promise<void> {
  try {
    const tokenSnap = await db.collection('users').doc(uid).collection('pushTokens').get();
    if (tokenSnap.empty) return;

    const validDocs = tokenSnap.docs.filter((docSnap) => {
      const token = docSnap.data().token;
      return typeof token === 'string' && (token.startsWith('ExponentPushToken') || token.length > 20);
    });
    if (validDocs.length === 0) return;

    const messages = validDocs.map((docSnap) => ({
      to: docSnap.data().token as string,
      sound: 'default',
      title: payload.title,
      body: payload.body,
      data: { ...payload.data, targetUid: uid },
    }));

    const response = await fetch(getPushApiEndpoint(), {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(messages),
    });

    if (!response.ok) return;
    const body = (await response.json()) as {
      data?: Array<{ status?: string; details?: { error?: string } }>;
    };
    if (Array.isArray(body.data)) {
      await Promise.all(
        body.data.map(async (ticket, index) => {
          if (ticket?.status === 'error' && ticket.details?.error === 'DeviceNotRegistered') {
            await validDocs[index].ref.delete().catch(() => undefined);
          }
        }),
      );
    }
  } catch {
    // Kegagalan push tidak boleh menggagalkan transaksi denda/pembayaran.
  }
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
    if (sessionDate && sessionStartTime) {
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
      await sendUserPush(uid, buildPushMessage('fine.created', sessionTitle, lateFineAmount, fineId));
    }
  },
);

export const onPermissionUpdated = onDocumentUpdated('permissions/{permissionId}', async (event) => {
  const before = event.data?.before.data();
  const after = event.data?.after.data();
  if (!before || !after) return;
  if (before.status === 'disetujui' || after.status !== 'disetujui') return;

  const sessionId = typeof after.sessionId === 'string' ? after.sessionId : '';
  const uid = typeof after.uid === 'string' ? after.uid : '';
  if (!sessionId || !uid) return;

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
  const simulatorEnabled = process.env.MOCK_PAYMENT_SIMULATOR_ENABLED === 'true';
  const gatewayUrl = process.env.MOCK_GATEWAY_URL?.trim() ?? '';
  const gatewayPublicUrl = process.env.MOCK_GATEWAY_PUBLIC_URL?.trim() || gatewayUrl;
  const gatewaySecret = process.env.MOCK_GATEWAY_SECRET?.trim() ?? '';

  if (!isEmulator || !simulatorEnabled || !isLocalSimulatorUrl(gatewayUrl) || !gatewaySecret) {
    throw new HttpsError(
      'failed-precondition',
      'Mock Payment Gateway hanya aktif pada lingkungan emulator lokal dengan konfigurasi lengkap.',
    );
  }

  const fineRef = db.collection('fines').doc(fineId);
  let claimedOrderId: string | null = null;
  let fineMeta: {
    amount: number;
    sessionId: string;
    sessionTitle: string;
    studentName: string;
  } | null = null;
  const ignoreOrderIds = new Set<string>();

  for (let attempt = 0; attempt < 15; attempt++) {
    let candidateReuse: { orderId: string; token: string; redirectUrl: string } | null = null;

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
          const activeExpiresMs = toExpiresAtMs(active.expiresAt);
          const sessionLost = ignoreOrderIds.has(activeOrderId);
          if (!sessionLost && active.status === 'pending' && activeExpiresMs > nowMs) {
            if (typeof active.checkoutToken === 'string' && typeof active.redirectUrl === 'string') {
              return {
                kind: 'candidate_reuse' as const,
                orderId: activeOrderId,
                token: active.checkoutToken,
                redirectUrl: active.redirectUrl,
              };
            }
          } else if (active.status === 'pending' && (sessionLost || activeExpiresMs <= nowMs)) {
            tx.update(activeRef, {
              status: 'failed',
              failureReason: sessionLost ? 'gateway_session_lost' : 'expired',
              updatedAt: FieldValue.serverTimestamp(),
            });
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

      const orderId = `MOCK-${fineId}-${nowMs}-${crypto.randomBytes(3).toString('hex')}`.slice(0, 64);
      tx.update(fineRef, {
        ...(clearedExpiredActive ? { activeOrderId: null } : {}),
        paymentLock: { orderId, untilMs: nowMs + 15_000 },
      });

      return {
        kind: 'claimed' as const,
        orderId,
        amount,
        sessionId: String(fine.sessionId ?? ''),
        sessionTitle: String(fine.sessionTitle ?? 'Denda Keterlambatan'),
        studentName: String(fine.name ?? 'Praktikan'),
      };
    });

    if (txResult.kind === 'candidate_reuse') {
      candidateReuse = {
        orderId: txResult.orderId,
        token: txResult.token,
        redirectUrl: txResult.redirectUrl,
      };
      try {
        const checkRes = await fetch(`${gatewayUrl}/api/transactions/${encodeURIComponent(candidateReuse.token)}`, {
          headers: { 'X-Gateway-Secret': gatewaySecret },
        });
        if (checkRes.ok) {
          const info = (await checkRes.json()) as { exists?: boolean; expired?: boolean; status?: string };
          if (info.exists && !info.expired && info.status === 'pending') {
            return { token: candidateReuse.token, redirectUrl: candidateReuse.redirectUrl };
          }
        }
        ignoreOrderIds.add(candidateReuse.orderId);
        continue;
      } catch {
        throw new HttpsError('unavailable', 'Mock Payment Gateway tidak dapat dijangkau.');
      }
    }
    if (txResult.kind === 'wait') {
      await sleep(150);
      continue;
    }

    claimedOrderId = txResult.orderId;
    fineMeta = {
      amount: txResult.amount,
      sessionId: txResult.sessionId,
      sessionTitle: txResult.sessionTitle,
      studentName: txResult.studentName,
    };
    break;
  }

  if (!claimedOrderId || !fineMeta) {
    throw new HttpsError('aborted', 'Permintaan pembayaran bersamaan sedang diproses. Coba sesaat lagi.');
  }

  try {
    const sessionSnap = fineMeta.sessionId
      ? await db.collection('sessions').doc(fineMeta.sessionId).get()
      : null;
    const sessionData = sessionSnap?.exists ? sessionSnap.data() ?? {} : {};

    const projectId = process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || 'demo-praktikum';
    const region = process.env.FUNCTIONS_REGION || 'asia-southeast2';
    const webhookBase = process.env.MOCK_WEBHOOK_BASE_URL?.trim() || 'http://127.0.0.1:5001';
    const webhookUrl = `${webhookBase}/${projectId}/${region}/mockPaymentWebhook`;
    const ttlSecondsRaw = Number(process.env.MOCK_CHECKOUT_TTL_SECONDS ?? 900);
    const ttlSeconds = Number.isFinite(ttlSecondsRaw) && ttlSecondsRaw > 0 ? ttlSecondsRaw : 900;

    const gatewayResponse = await fetch(`${gatewayUrl}/api/transactions`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Gateway-Secret': gatewaySecret,
      },
      body: JSON.stringify({
        orderId: claimedOrderId,
        fineId,
        amount: fineMeta.amount,
        sessionTitle: fineMeta.sessionTitle,
        classId: typeof sessionData.classId === 'string' ? sessionData.classId : '',
        sessionDate: typeof sessionData.date === 'string' ? sessionData.date : '',
        sessionTime:
          typeof sessionData.startTime === 'string' && typeof sessionData.endTime === 'string'
            ? `${sessionData.startTime}–${sessionData.endTime}`
            : '',
        studentName: fineMeta.studentName,
        ttlSeconds,
        publicBaseUrl: gatewayPublicUrl,
        webhookUrl,
      }),
    });

    if (!gatewayResponse.ok) {
      throw new HttpsError('unavailable', 'Gagal membuat transaksi ke Mock Payment Gateway.');
    }

    const gwData = (await gatewayResponse.json()) as {
      token?: string;
      checkoutUrl?: string;
      expiresAt?: number;
    };

    if (!gwData.token || !gwData.checkoutUrl || typeof gwData.expiresAt !== 'number') {
      throw new HttpsError('internal', 'Respon Mock Payment Gateway tidak lengkap.');
    }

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
        amount: fineMeta.amount,
        status: 'pending',
        paymentType: null,
        transactionTime: null,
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
    throw new HttpsError('unavailable', 'Gagal menghubungi Mock Payment Gateway.');
  }
});

export const mockPaymentWebhook = onRequest(async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, message: 'Method Not Allowed' });
    return;
  }

  const webhookSecret = process.env.MOCK_WEBHOOK_SECRET?.trim() ?? '';
  const rawBody =
    req.rawBody && req.rawBody.length > 0
      ? req.rawBody.toString('utf8')
      : JSON.stringify(req.body ?? {});
  const signatureHeader = req.get('x-mock-signature') ?? '';

  if (
    !verifyMockWebhookSignature({
      rawPayload: rawBody,
      signatureHeader,
      secret: webhookSecret,
    })
  ) {
    res.status(403).json({ ok: false, message: 'Invalid signature' });
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const eventId = typeof body.eventId === 'string' ? body.eventId.trim() : '';
  const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
  const grossAmountRaw =
    typeof body.grossAmount === 'number'
      ? body.grossAmount
      : typeof body.grossAmount === 'string'
        ? Number(body.grossAmount)
        : NaN;
  const transactionStatus =
    typeof body.transactionStatus === 'string' ? body.transactionStatus : '';
  const paymentType = typeof body.paymentType === 'string' ? body.paymentType : null;
  const transactionTimeRaw =
    typeof body.transactionTime === 'string' ? body.transactionTime : null;

  const mapped = mapMockGatewayStatus(transactionStatus);
  if (!orderId || !mapped || !Number.isFinite(grossAmountRaw) || grossAmountRaw <= 0) {
    res.status(400).json({ ok: false, message: 'Payload webhook tidak valid.' });
    return;
  }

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
    const expectedAmount =
      typeof paymentData.amount === 'number' ? Math.round(paymentData.amount) : 0;
    if (Math.round(grossAmountRaw) !== expectedAmount) {
      return { status: 400, body: { ok: false, message: 'Nominal pembayaran tidak sesuai.' } };
    }

    const processedEvents = Array.isArray(paymentData.processedEventIds)
      ? (paymentData.processedEventIds as unknown[])
      : [];
    if (eventId && processedEvents.includes(eventId)) {
      return { status: 200, body: { ok: true, deduplicated: true } };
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
      paymentType,
      transactionTime: txTimestamp,
      ...(eventId ? { processedEventIds: FieldValue.arrayUnion(eventId) } : {}),
      updatedAt: FieldValue.serverTimestamp(),
    });

    const fineWasCanceled = fineData.status === 'dibatalkan';
    const fineAlreadyPaid = fineData.status === 'paid';

    if (fineSnap?.exists && !fineWasCanceled && !fineAlreadyPaid) {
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

  if (notifyTarget) {
    const target = notifyTarget as {
      uid: string;
      sessionTitle: string;
      amount: number;
      event: 'payment.success' | 'payment.failed';
    };
    if (target.uid) {
      await sendUserPush(
        target.uid,
        buildPushMessage(target.event, target.sessionTitle, target.amount, orderId),
      );
    }
  }

  res.status(outcome.status).json(outcome.body);
});
