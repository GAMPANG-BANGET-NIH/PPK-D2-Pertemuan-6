import { FieldValue, type Firestore } from 'firebase-admin/firestore';

import { isLocalSimulatorUrl } from './helpers';

export type PushPayload = {
  title: string;
  body: string;
  data: Record<string, string>;
};

export function getPushApiEndpoint(): string {
  const custom = process.env.MOCK_PUSH_ENDPOINT?.trim();
  if (custom && process.env.FUNCTIONS_EMULATOR === 'true' && isLocalSimulatorUrl(custom)) {
    return custom;
  }
  return 'https://exp.host/--/api/v2/push/send';
}

export async function claimDeliveryKey(db: Firestore, deliveryKey: string): Promise<boolean> {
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

export async function sendUserPush(
  db: Firestore,
  uid: string,
  payload: PushPayload,
  deliveryKey?: string,
): Promise<void> {
  try {
    if (deliveryKey) {
      const claimed = await claimDeliveryKey(db, `${deliveryKey}_${uid}`);
      if (!claimed) return;
    }

    const tokenSnap = await db.collection('users').doc(uid).collection('pushTokens').get();
    if (tokenSnap.empty) return;

    const seenTokens = new Set<string>();
    const validDocs = tokenSnap.docs.filter((docSnap) => {
      const token = docSnap.data().token;
      if (typeof token !== 'string') return false;
      const trimmed = token.trim();
      if (!(trimmed.startsWith('ExponentPushToken') || trimmed.length > 20)) return false;
      if (seenTokens.has(trimmed)) return false;
      seenTokens.add(trimmed);
      return true;
    });
    if (validDocs.length === 0) return;

    const messages = validDocs.map((docSnap) => ({
      to: String(docSnap.data().token).trim(),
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
          const errCode = ticket?.details?.error;
          if (
            ticket?.status === 'error' &&
            (errCode === 'DeviceNotRegistered' || errCode === 'InvalidCredentials')
          ) {
            await validDocs[index].ref.delete().catch(() => undefined);
          }
        }),
      );
    }
  } catch {
    // Kegagalan push tidak boleh menggagalkan transaksi utama.
  }
}

export async function resolveTargetedClassRecipients(
  db: Firestore,
  classId: string,
  labId?: string | null,
): Promise<string[]> {
  const recipientUids = new Set<string>();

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

export async function sendTargetedGroupPush(
  db: Firestore,
  uids: string[],
  payload: PushPayload,
  deliveryKey?: string,
): Promise<void> {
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
] as const;

export function hasScheduleChanged(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): boolean {
  return SCHEDULE_WATCHED_FIELDS.some((field) => (before[field] ?? null) !== (after[field] ?? null));
}

export function buildWorkflowPushMessage(
  event:
    | { type: 'session_opened'; sessionId: string; sessionTitle: string; classId: string; labName?: string }
    | { type: 'session_closed'; sessionId: string; sessionTitle: string; classId: string; labName?: string }
    | { type: 'schedule_changed'; scheduleId: string; course: string; classId: string }
    | { type: 'permission_decided'; permissionId: string; sessionTitle: string; status: 'disetujui' | 'ditolak' },
): PushPayload {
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
