import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';

import { evaluateAttendanceLateness } from './helpers';

export const MAX_GPS_ACCURACY_METERS = 500;

export function calculateHaversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const EARTH_RADIUS_METERS = 6371000;
  const toRadians = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c * 10) / 10;
}

/**
 * Validasi presensi berbasis lokasi oleh backend tepercaya.
 * Batasan: server memvalidasi koordinat dan akurasi yang dikirim perangkat terhadap
 * radius lab, keanggotaan, dan status sesi — ini bukan bukti anti-spoof perangkat keras GPS.
 */
export async function recordTrustedAttendance(
  db: Firestore,
  uid: string,
  payload: unknown,
): Promise<{
  success: boolean;
  distanceMeters: number;
  message: string;
  onTime: boolean;
  lateMinutes: number;
}> {
  const raw = (payload ?? {}) as Record<string, unknown>;
  const sessionId = typeof raw.sessionId === 'string' ? raw.sessionId.trim() : '';
  const latitude = typeof raw.latitude === 'number' ? raw.latitude : NaN;
  const longitude = typeof raw.longitude === 'number' ? raw.longitude : NaN;
  const accuracy = typeof raw.accuracy === 'number' ? raw.accuracy : NaN;

  if (!sessionId || sessionId.includes('/')) {
    throw new HttpsError('invalid-argument', 'Sesi praktikum tidak valid.');
  }
  if (
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180
  ) {
    throw new HttpsError('invalid-argument', 'Koordinat lokasi GPS tidak valid.');
  }
  if (!Number.isFinite(accuracy) || accuracy < 0) {
    throw new HttpsError('invalid-argument', 'Akurasi lokasi GPS tidak valid.');
  }
  if (accuracy > MAX_GPS_ACCURACY_METERS) {
    throw new HttpsError(
      'failed-precondition',
      `Akurasi sinyal GPS perangkat Anda (${Math.round(accuracy)}m) terlalu rendah. Diperlukan akurasi ≤ ${MAX_GPS_ACCURACY_METERS}m.`,
    );
  }

  return await db.runTransaction(async (tx) => {
    const userRef = db.collection('users').doc(uid);
    const userSnap = await tx.get(userRef);
    if (!userSnap.exists) {
      throw new HttpsError('permission-denied', 'Profil pengguna tidak ditemukan.');
    }
    const userData = userSnap.data() ?? {};
    if (userData.role !== 'praktikan') {
      throw new HttpsError('permission-denied', 'Hanya praktikan yang dapat melakukan presensi.');
    }
    const userClassId = typeof userData.classId === 'string' ? userData.classId.trim() : '';
    const userName = typeof userData.name === 'string' ? userData.name.trim() : '';
    if (!userClassId || !userName) {
      throw new HttpsError('failed-precondition', 'Profil kelas atau nama praktikan belum lengkap.');
    }

    const sessionRef = db.collection('sessions').doc(sessionId);
    const sessionSnap = await tx.get(sessionRef);
    if (!sessionSnap.exists) {
      throw new HttpsError('not-found', 'Sesi praktikum tidak ditemukan.');
    }
    const sessionData = sessionSnap.data() ?? {};
    if (sessionData.status !== 'dibuka') {
      throw new HttpsError('failed-precondition', 'Sesi praktikum belum dibuka atau sudah ditutup.');
    }
    if (sessionData.classId !== userClassId) {
      throw new HttpsError('permission-denied', 'Sesi ini bukan untuk kelas praktikum Anda.');
    }
    const labId = typeof sessionData.labId === 'string' ? sessionData.labId.trim() : '';
    if (!labId) {
      throw new HttpsError('failed-precondition', 'Sesi praktikum belum memiliki data laboratorium yang valid.');
    }

    const labRef = db.collection('laboratories').doc(labId);
    const memberRef = labRef.collection('praktikan').doc(uid);
    const attendanceRef = sessionRef.collection('attendance').doc(uid);

    const [labSnap, memberSnap, attendanceSnap] = await Promise.all([
      tx.get(labRef),
      tx.get(memberRef),
      tx.get(attendanceRef),
    ]);

    if (!labSnap.exists) {
      throw new HttpsError('not-found', 'Data laboratorium tidak ditemukan di sistem.');
    }
    const labData = labSnap.data() ?? {};
    if (labData.active !== true) {
      throw new HttpsError('failed-precondition', 'Laboratorium saat ini sedang nonaktif.');
    }

    if (!memberSnap.exists) {
      throw new HttpsError(
        'permission-denied',
        'Anda belum terdaftar sebagai anggota pada laboratorium sesi ini.',
      );
    }

    const labLat = typeof labData.latitude === 'number' ? labData.latitude : NaN;
    const labLon = typeof labData.longitude === 'number' ? labData.longitude : NaN;
    const labRadius = typeof labData.radiusMeters === 'number' ? labData.radiusMeters : NaN;
    if (!Number.isFinite(labLat) || !Number.isFinite(labLon) || !Number.isFinite(labRadius) || labRadius <= 0) {
      throw new HttpsError('failed-precondition', 'Konfigurasi koordinat/radius laboratorium belum lengkap.');
    }

    const distanceMeters = calculateHaversineMeters(latitude, longitude, labLat, labLon);
    if (distanceMeters > labRadius) {
      throw new HttpsError(
        'failed-precondition',
        `Anda berada di luar area laboratorium (${Math.round(distanceMeters)}m dari lab, batas maksimal ${labRadius}m).`,
      );
    }

    if (attendanceSnap.exists) {
      throw new HttpsError('already-exists', 'Anda sudah melakukan presensi pada sesi ini.');
    }

    const gracePeriodMinutes =
      typeof labData.gracePeriodMinutes === 'number' && Number.isFinite(labData.gracePeriodMinutes)
        ? labData.gracePeriodMinutes
        : 0;
    const lateness = evaluateAttendanceLateness({
      attendedAtMs: Date.now(),
      sessionDate: typeof sessionData.date === 'string' ? sessionData.date : null,
      sessionStartTime: typeof sessionData.startTime === 'string' ? sessionData.startTime : null,
      gracePeriodMinutes,
    });

    tx.set(attendanceRef, {
      uid,
      name: userName,
      classId: userClassId,
      labId,
      attendedAt: FieldValue.serverTimestamp(),
      verificationMethod: 'geolocation',
      distanceMeters: Math.round(distanceMeters),
      validatedAt: FieldValue.serverTimestamp(),
      onTime: lateness.onTime,
      lateMinutes: lateness.lateMinutes,
    });

    return {
      success: true,
      distanceMeters,
      message: 'Presensi berbasis lokasi berhasil dicatat.',
      onTime: lateness.onTime,
      lateMinutes: lateness.lateMinutes,
    };
  });
}

export async function refreshLabFineDay(db: Firestore, labId: string, date: Date): Promise<void> {
  // Jakarta is UTC+7 year-round. Bucket fines by creation time, not webhook time.
  const day = new Date(date.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
  const start = new Date(`${day}T00:00:00+07:00`);
  const end = new Date(start.getTime() + 24 * 3600_000);
  const fines = db.collection('fines').where('labId', '==', labId)
    .where('createdAt', '>=', start).where('createdAt', '<', end);
  const ref = db.collection('laboratories').doc(labId).collection('fineDaily').doc(day);
  await db.runTransaction(async (tx) => {
    await tx.get(ref);
    const snapshot = await tx.get(fines);
    if (snapshot.empty) {
      tx.delete(ref);
      return;
    }
    const summary = { totalAmount: 0, paidAmount: 0, pendingAmount: 0, totalCount: 0 };
    for (const fine of snapshot.docs) {
      const { amount, status } = fine.data();
      if (!Number.isSafeInteger(amount) || amount < 0 || !['paid', 'pending', 'failed'].includes(status)) continue;
      summary.totalAmount += amount;
      summary.totalCount++;
      if (status === 'paid') summary.paidAmount += amount;
      else summary.pendingAmount += amount;
    }
    tx.set(ref, summary);
  });
}

export async function recomputeFinesAggregate(db: Firestore): Promise<void> {
  const finesSnap = await db.collection('fines').get();
  let totalAmount = 0;
  let paidAmount = 0;
  let pendingAmount = 0;
  let failedAmount = 0;
  let canceledAmount = 0;
  let paidCount = 0;
  let pendingCount = 0;
  let failedCount = 0;
  let canceledCount = 0;

  for (const docSnap of finesSnap.docs) {
    const data = docSnap.data();
    const amount = typeof data.amount === 'number' && Number.isFinite(data.amount) ? Math.round(data.amount) : 0;
    const status = typeof data.status === 'string' ? data.status : 'pending';
    if (status !== 'dibatalkan') {
      totalAmount += amount;
    }
    if (status === 'paid') {
      paidAmount += amount;
      paidCount += 1;
    } else if (status === 'failed') {
      failedAmount += amount;
      failedCount += 1;
      pendingAmount += amount;
    } else if (status === 'dibatalkan') {
      canceledAmount += amount;
      canceledCount += 1;
    } else {
      pendingAmount += amount;
      pendingCount += 1;
    }
  }

  await db.collection('aggregates').doc('fines').set({
    totalAmount,
    paidAmount,
    pendingAmount,
    failedAmount,
    canceledAmount,
    totalCount: finesSnap.size,
    paidCount,
    pendingCount,
    failedCount,
    canceledCount,
    updatedAt: FieldValue.serverTimestamp(),
  });
}
