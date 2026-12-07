const { FieldValue } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');

async function claimDeliveryKey(db, deliveryKey) {
  if (!deliveryKey) return true;
  const safeId = deliveryKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  const ref = db.collection('pushDeliveries').doc(safeId);
  return await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) return false;
    tx.set(ref, {
      key: deliveryKey,
      createdAt: FieldValue.serverTimestamp(),
    });
    return true;
  });
}

function pushData(payload, uid) {
  // FCM hanya menerima string pada data payload.
  return Object.fromEntries(
    Object.entries({ ...payload.data, targetUid: uid })
      .filter(([, value]) => value != null)
      .map(([key, value]) => [key, String(value)]),
  );
}

async function sendUserPush(db, uid, payload, deliveryKey) {
  try {
    if (deliveryKey) {
      const claimed = await claimDeliveryKey(db, `${deliveryKey}_${uid}`);
      if (!claimed) return;
    }

    const tokenSnap = await db.collection('users').doc(uid).collection('pushTokens').get();
    if (tokenSnap.empty) return;

    const seenTokens = new Set();
    const validDocs = tokenSnap.docs.filter((docSnap) => {
      const token = docSnap.data().token;
      if (typeof token !== 'string') return false;
      const trimmed = token.trim();
      // Token FCM panjang; token Expo lama juga lolos filter ini dan ditolak FCM.
      if (trimmed.length <= 20 || seenTokens.has(trimmed)) return false;
      seenTokens.add(trimmed);
      return true;
    });
    if (validDocs.length === 0) return;

    const data = pushData(payload, uid);
    await Promise.all(
      validDocs.map(async (docSnap) => {
        try {
          await getMessaging().send({
            token: String(docSnap.data().token).trim(),
            notification: { title: payload.title, body: payload.body },
            data,
          });
        } catch (err) {
          const code = err?.code;
          if (code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-argument') {
            await docSnap.ref.delete().catch(() => undefined);
          }
        }
      }),
    );
  } catch {
    // Kegagalan push tidak boleh menggagalkan transaksi utama.
  }
}

async function resolveTargetedClassRecipients(db, classId, labId) {
  const recipientUids = new Set();

  if (labId) {
    const labMembersSnap = await db
      .collection('laboratories')
      .doc(labId)
      .collection('praktikan')
      .get();
    if (!labMembersSnap.empty) {
      for (const docSnap of labMembersSnap.docs) {
        const data = docSnap.data();
        const memberClassId = typeof data.classId === 'string' ? data.classId : '';
        if (!classId || !memberClassId || memberClassId === classId) {
          recipientUids.add(typeof data.uid === 'string' && data.uid ? data.uid : docSnap.id);
        }
      }
      return Array.from(recipientUids);
    }
  }

  if (!classId) return [];
  const usersSnap = await db
    .collection('users')
    .where('role', '==', 'praktikan')
    .where('classId', '==', classId)
    .get();
  for (const docSnap of usersSnap.docs) {
    recipientUids.add(docSnap.id);
  }
  return Array.from(recipientUids);
}

async function sendTargetedGroupPush(db, uids, payload, deliveryKey) {
  const uniqueUids = Array.from(new Set(uids.filter((u) => typeof u === 'string' && u.trim())));
  if (uniqueUids.length === 0) return;

  if (deliveryKey) {
    const claimed = await claimDeliveryKey(db, deliveryKey);
    if (!claimed) return;
  }

  await Promise.all(uniqueUids.map((uid) => sendUserPush(db, uid, payload)));
}

const SCHEDULE_WATCHED_FIELDS = [
  'course',
  'dayOfWeek',
  'startTime',
  'endTime',
  'room',
  'classId',
  'labId',
];

function hasScheduleChanged(before, after) {
  return SCHEDULE_WATCHED_FIELDS.some((field) => (before[field] ?? null) !== (after[field] ?? null));
}

function buildWorkflowPushMessage(event) {
  if (event.type === 'session_closed') {
    return {
      title: `Sesi Praktikum Ditutup: ${event.sessionTitle}`,
      body: `Presensi untuk kelas ${event.classId} telah ditutup. Lihat rekap kehadiran Anda.`,
      data: { type: event.type, sessionId: event.sessionId, classId: event.classId },
    };
  }
  if (event.type === 'session_opened') {
    return {
      title: `Sesi Praktikum Dibuka: ${event.sessionTitle}`,
      body: `Sesi ${event.sessionTitle} kelas ${event.classId} telah dibuka${event.labName ? ` di ${event.labName}` : ''}. Silakan lakukan presensi di lab!`,
      data: { type: 'session_opened', sessionId: event.sessionId, classId: event.classId },
    };
  }
  if (event.type === 'schedule_changed') {
    return {
      title: 'Perubahan Jadwal Praktikum',
      body: `Terdapat perubahan pada jadwal mata praktikum ${event.course} kelas ${event.classId}.`,
      data: { type: 'schedule_changed', scheduleId: event.scheduleId, classId: event.classId },
    };
  }
  return {
    title: `Pengajuan Izin: ${event.status === 'disetujui' ? 'Disetujui' : 'Ditolak'}`,
    body: `Pengajuan izin Anda untuk sesi ${event.sessionTitle} telah ${event.status}.`,
    data: { type: 'permission_decided', permissionId: event.permissionId, status: event.status },
  };
}

module.exports = {
  claimDeliveryKey,
  sendUserPush,
  sendTargetedGroupPush,
  resolveTargetedClassRecipients,
  hasScheduleChanged,
  buildWorkflowPushMessage,
};
