const { FieldValue, Timestamp } = require('firebase-admin/firestore');

const { db } = require('./firebase');
const { onAttendanceCreated, reconcilePayment } = require('./billing');
const { refreshLabFineDay } = require('./helpers');
const { isAmount, isOrderId, isSandboxKey } = require('./midtrans');
const {
  buildWorkflowPushMessage,
  resolveTargetedClassRecipients,
  sendTargetedGroupPush,
  sendUserPush,
} = require('./notifications');

const POLL_MS = 30_000;
const STATE_REF = () => db.doc('serverState/polling');
let pollingRunning = false;
let timer = null;

const log = (...args) => console.error('[polling]', ...args);

function serverKey() {
  const key = process.env.MIDTRANS_SERVER_KEY?.trim() ?? '';
  return isSandboxKey(key) ? key : '';
}

async function readWatermark() {
  const snap = await STATE_REF().get();
  const value = snap.data()?.watermark;
  return value?.toMillis?.() ?? Date.now() - POLL_MS;
}

// 1. Presensi baru -> hitung telat, terbitkan denda, segarkan agregat harian.
async function pollAttendance(since) {
  // Query per sesi supaya tidak butuh collection-group index attendance.attendedAt.
  const sessions = await db.collection('sessions').where('status', 'in', ['dibuka', 'ditutup']).get();
  for (const session of sessions.docs) {
    try {
      const rows = await session.ref.collection('attendance')
        .where('attendedAt', '>', Timestamp.fromMillis(since)).get();
      for (const row of rows.docs) {
        try {
          await onAttendanceCreated(db, session.id, row.id, row.data(), row.ref);
        } catch (err) {
          log('attendance', session.id, row.id, err?.message ?? err);
        }
      }
    } catch (err) {
      log('attendance query', session.id, err?.message ?? err);
    }
  }
}

// 2. Sesi dibuka/ditutup -> push ke praktikan kelas terkait.
async function pollSessions(since) {
  const at = Timestamp.fromMillis(since);
  const [opened, closed] = await Promise.all([
    db.collection('sessions').where('openedAt', '>', at).get(),
    db.collection('sessions').where('closedAt', '>', at).get(),
  ]);

  for (const [snap, type] of [[opened, 'session_opened'], [closed, 'session_closed']]) {
    for (const docSnap of snap.docs) {
      try {
        const data = docSnap.data();
        if (data.status !== (type === 'session_opened' ? 'dibuka' : 'ditutup')) continue;
        const sessionId = docSnap.id;
        const classId = typeof data.classId === 'string' ? data.classId : '';
        const labId = typeof data.labId === 'string' ? data.labId : null;
        const sessionTitle =
          typeof data.title === 'string' && data.title.trim() ? data.title.trim() : 'Sesi Praktikum';

        let labName;
        if (labId) {
          const labSnap = await db.collection('laboratories').doc(labId).get();
          const rawName = labSnap.exists ? labSnap.data()?.name : undefined;
          if (typeof rawName === 'string' && rawName.trim()) labName = rawName.trim();
        }

        const recipients = await resolveTargetedClassRecipients(db, classId, labId);
        await sendTargetedGroupPush(
          db,
          recipients,
          buildWorkflowPushMessage({ type, sessionId, sessionTitle, classId, labName }),
          `${type}_${sessionId}`,
        );
      } catch (err) {
        log(type, docSnap.id, err?.message ?? err);
      }
    }
  }
}

// 3. Izin diputuskan -> batalkan denda pending bila disetujui, lalu push.
async function pollPermissions(since) {
  const snap = await db.collection('permissions')
    .where('decidedAt', '>', Timestamp.fromMillis(since)).get();

  for (const docSnap of snap.docs) {
    try {
      const data = docSnap.data();
      if (data.status !== 'disetujui' && data.status !== 'ditolak') continue;
      const sessionId = typeof data.sessionId === 'string' ? data.sessionId : '';
      const uid = typeof data.uid === 'string' ? data.uid : '';
      if (!uid) continue;

      if (data.status === 'disetujui' && sessionId) {
        const fineRef = db.collection('fines').doc(`${sessionId}_${uid}`);
        const refreshed = await db.runTransaction(async (tx) => {
          const fineSnap = await tx.get(fineRef);
          if (!fineSnap.exists) return null;
          const fine = fineSnap.data();
          if (fine?.status !== 'pending' && fine?.status !== 'failed') return null;
          tx.update(fineRef, {
            status: 'dibatalkan',
            canceledReason: 'Izin disetujui oleh Asprak',
            activeOrderId: null,
            paymentLock: null,
            updatedAt: FieldValue.serverTimestamp(),
          });
          return {
            labId: typeof fine.labId === 'string' ? fine.labId : null,
            date: fine.createdAt instanceof Timestamp ? fine.createdAt.toDate() : null,
          };
        });
        if (refreshed?.labId && refreshed.date) {
          await refreshLabFineDay(db, refreshed.labId, refreshed.date).catch(() => undefined);
        }
      }

      const sessionTitle =
        typeof data.sessionTitle === 'string' && data.sessionTitle.trim()
          ? data.sessionTitle.trim()
          : 'Sesi Praktikum';
      await sendUserPush(
        db,
        uid,
        buildWorkflowPushMessage({
          type: 'permission_decided',
          permissionId: docSnap.id,
          sessionTitle,
          status: data.status,
        }),
        `permission_decided_${docSnap.id}_${data.status}`,
      );
    } catch (err) {
      log('permission', docSnap.id, err?.message ?? err);
    }
  }
}

// 4. Order pending yang sudah lewat expiresAt -> tanya Midtrans, finalkan bila terminal.
async function pollPayments() {
  const key = serverKey();
  if (!key) return;

  const snap = await db.collection('payments')
    .where('expiresAt', '<=', Timestamp.now())
    .orderBy('expiresAt', 'desc')
    .limit(100)
    .get();

  for (const docSnap of snap.docs) {
    try {
      const payment = docSnap.data();
      if (payment.status !== 'pending') continue;
      if (!isOrderId(payment.orderId) || !isAmount(payment.amount)) continue;
      if (typeof payment.fineId !== 'string' || typeof payment.uid !== 'string') continue;
      await reconcilePayment(db, {
        orderId: payment.orderId,
        fineId: payment.fineId,
        uid: payment.uid,
        amount: payment.amount,
      }, key);
    } catch (err) {
      log('payment', docSnap.id, err?.message ?? err);
    }
  }
}

async function pollOnce() {
  if (pollingRunning) return;
  pollingRunning = true;
  const startedAt = new Date();
  try {
    const since = await readWatermark();
    for (const [name, step] of [
      ['attendance', () => pollAttendance(since)],
      ['sessions', () => pollSessions(since)],
      ['permissions', () => pollPermissions(since)],
      ['payments', () => pollPayments()],
    ]) {
      try {
        await step();
      } catch (err) {
        log(name, err?.message ?? err);
      }
    }
  } catch (err) {
    log('round', err?.message ?? err);
  } finally {
    try {
      await STATE_REF().set(
        { watermark: Timestamp.fromDate(startedAt), updatedAt: FieldValue.serverTimestamp() },
        { merge: true },
      );
    } catch (err) {
      log('watermark', err?.message ?? err);
    }
    pollingRunning = false;
  }
}

function startPolling() {
  if (timer) return;
  void pollOnce();
  timer = setInterval(() => void pollOnce(), POLL_MS);
}

module.exports = { POLL_MS, pollOnce, startPolling };
