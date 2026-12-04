import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

function fields(value: unknown, allowed: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(key => !allowed.includes(key))) {
    throw new HttpsError('invalid-argument', 'Data pengajuan tidak valid.');
  }
  return value as Record<string, unknown>;
}

function publicRole(value: unknown): value is 'praktikan' | 'asprak' {
  return value === 'praktikan' || value === 'asprak';
}
function validName(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 80 && !/[\r\n\t]/.test(value);
}

export const submitRegistration = onCall(async ({ auth, data }) => {
  if (!auth) throw new HttpsError('unauthenticated', 'Masuk untuk mengajukan akses.');
  const { name, requestedRole } = fields(data, ['name', 'requestedRole']);
  const { uid, token: { email } } = auth;
  if (!docId(uid) || !validName(name) || !publicRole(requestedRole) || typeof email !== 'string' || !email.trim()) {
    throw new HttpsError('invalid-argument', 'Periksa nama, email akun, dan peran yang diajukan.');
  }

  const db = getFirestore();
  const ref = db.doc(`registrationRequests/${uid}`);
  return db.runTransaction(async tx => {
    const [profile, previous] = await Promise.all([tx.get(db.doc(`users/${uid}`)), tx.get(ref)]);
    if (profile.exists) throw new HttpsError('already-exists', 'Akun sudah memiliki akses.');
    if (previous.exists) {
      const saved = previous.data();
      // A lost response can be retried, but it cannot change an identity, role or decision.
      if (saved?.status === 'pending' && saved.name === name.trim() && saved.requestedRole === requestedRole) {
        return { status: 'pending' };
      }
      throw new HttpsError('already-exists', 'Pengajuan sudah tercatat. Lihat status pendaftaran.');
    }
    tx.create(ref, { uid, name: name.trim(), email, requestedRole, status: 'pending', createdAt: FieldValue.serverTimestamp() });
    return { status: 'pending' };
  });
});

function docId(value: unknown): value is string {
  return typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 128 &&
    !value.includes('/') && value !== '.' && value !== '..' && !/^__.*__$/.test(value);
}

export const reviewRegistration = onCall(async ({ auth, data }) => {
  if (!auth) throw new HttpsError('unauthenticated', 'Masuk sebagai Aslab untuk memverifikasi.');
  const { uid, decision, classId } = fields(data, ['uid', 'decision', 'classId']);
  if (!docId(uid) || (decision !== 'approved' && decision !== 'rejected') ||
      (classId !== undefined && !docId(classId))) {
    throw new HttpsError('invalid-argument', 'Keputusan atau kelas tidak valid.');
  }
  if (uid === auth.uid) throw new HttpsError('permission-denied', 'Tidak dapat memverifikasi akun sendiri.');

  const db = getFirestore();
  return db.runTransaction(async tx => {
    const actor = await tx.get(db.doc(`users/${auth.uid}`));
    if (actor.data()?.role !== 'aslab') throw new HttpsError('permission-denied', 'Verifikasi hanya untuk Aslab.');
    const ref = db.doc(`registrationRequests/${uid}`);
    const profileRef = db.doc(`users/${uid}`);
    const [request, profile] = await Promise.all([tx.get(ref), tx.get(profileRef)]);
    const saved = request.data();
    if (!saved || saved.uid !== uid || saved.status !== 'pending' || !publicRole(saved.requestedRole) ||
        !validName(saved.name) || typeof saved.email !== 'string' || !saved.email.trim()) {
      throw new HttpsError('failed-precondition', 'Pengajuan tidak tersedia untuk diverifikasi.');
    }
    if (profile.exists) throw new HttpsError('already-exists', 'Profil akun sudah ada dan tidak diubah.');
    const needsClass = decision === 'approved' && saved.requestedRole === 'praktikan';
    if (needsClass !== (classId !== undefined)) throw new HttpsError('invalid-argument', 'Periksa pilihan kelas.');
    if (needsClass && !(await tx.get(db.doc(`classes/${classId}`))).exists) {
      throw new HttpsError('failed-precondition', 'Kelas sudah tidak tersedia.');
    }
    const now = FieldValue.serverTimestamp();
    if (decision === 'approved') {
      tx.create(profileRef, { name: saved.name, email: saved.email, role: saved.requestedRole, classId: classId ?? null, createdAt: now });
    }
    tx.update(ref, { status: decision, decidedBy: auth.uid, decidedAt: now, classId: classId ?? null });
    return { status: decision };
  });
});
