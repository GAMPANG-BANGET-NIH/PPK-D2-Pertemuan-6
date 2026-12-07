const { FieldValue } = require('firebase-admin/firestore');

const { HttpError } = require('./helpers');

function fields(value, allowed) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).some((key) => !allowed.includes(key))
  ) {
    throw new HttpError(400, 'invalid-argument', 'Data pengajuan tidak valid.');
  }
  return value;
}

function publicRole(value) {
  return value === 'praktikan' || value === 'asprak';
}

function validName(value) {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    value.length <= 80 &&
    !/[\r\n\t]/.test(value)
  );
}

function docId(value) {
  return (
    typeof value === 'string' &&
    value.trim() === value &&
    value.length > 0 &&
    value.length <= 128 &&
    !value.includes('/') &&
    value !== '.' &&
    value !== '..' &&
    !/^__.*__$/.test(value)
  );
}

// ==================================================
// SUBMIT REGISTRATION
// ==================================================

async function submitRegistration(db, uid, email, body) {
  const { name, requestedRole } = fields(body, ['name', 'requestedRole']);

  if (
    !docId(uid) ||
    !validName(name) ||
    !publicRole(requestedRole) ||
    typeof email !== 'string' ||
    !email.trim()
  ) {
    throw new HttpError(400, 'invalid-argument', 'Periksa nama, email akun, dan peran yang diajukan.');
  }

  const ref = db.doc(`registrationRequests/${uid}`);

  return db.runTransaction(async (tx) => {
    const [profile, previous] = await Promise.all([
      tx.get(db.doc(`users/${uid}`)),
      tx.get(ref),
    ]);

    if (profile.exists) {
      throw new HttpError(409, 'already-exists', 'Akun sudah memiliki akses.');
    }

    if (previous.exists) {
      const saved = previous.data();
      if (
        saved?.status === 'pending' &&
        saved.name === name.trim() &&
        saved.requestedRole === requestedRole
      ) {
        return { status: 'pending' };
      }
      throw new HttpError(409, 'already-exists', 'Pengajuan sudah tercatat. Lihat status pendaftaran.');
    }

    tx.create(ref, {
      uid,
      name: name.trim(),
      email,
      requestedRole,
      status: 'pending',
      createdAt: FieldValue.serverTimestamp(),
    });

    return { status: 'pending' };
  });
}

// ==================================================
// REVIEW REGISTRATION
// ==================================================

async function reviewRegistration(db, actorUid, body) {
  const { uid, decision, finalRole, classId } = fields(
    body,
    ['uid', 'decision', 'finalRole', 'classId'],
  );

  // Validasi parameter dasar.
  if (
    !docId(uid) ||
    (decision !== 'approved' && decision !== 'rejected') ||
    (classId !== undefined && !docId(classId))
  ) {
    throw new HttpError(400, 'invalid-argument', 'Keputusan atau kelas tidak valid.');
  }

  // Role akhir wajib valid apabila pengajuan disetujui.
  if (decision === 'approved' && !publicRole(finalRole)) {
    throw new HttpError(400, 'invalid-argument', 'Pilih peran akhir Praktikan atau Asprak.');
  }

  // Penolakan tidak boleh menyertakan role atau kelas.
  if (decision === 'rejected' && (finalRole !== undefined || classId !== undefined)) {
    throw new HttpError(400, 'invalid-argument', 'Penolakan tidak memerlukan peran atau kelas.');
  }

  // Aslab tidak dapat memverifikasi dirinya sendiri.
  if (uid === actorUid) {
    throw new HttpError(403, 'permission-denied', 'Tidak dapat memverifikasi akun sendiri.');
  }

  return db.runTransaction(async (tx) => {
    // Verifikasi otorisasi Aslab.
    const actor = await tx.get(db.doc(`users/${actorUid}`));
    if (actor.data()?.role !== 'aslab') {
      throw new HttpError(403, 'permission-denied', 'Verifikasi hanya untuk Aslab.');
    }

    const ref = db.doc(`registrationRequests/${uid}`);
    const profileRef = db.doc(`users/${uid}`);
    const [request, profile] = await Promise.all([tx.get(ref), tx.get(profileRef)]);
    const saved = request.data();

    // Pastikan pengajuan masih valid dan pending.
    if (
      !saved ||
      saved.uid !== uid ||
      saved.status !== 'pending' ||
      !publicRole(saved.requestedRole) ||
      !validName(saved.name) ||
      typeof saved.email !== 'string' ||
      !saved.email.trim()
    ) {
      throw new HttpError(412, 'failed-precondition', 'Pengajuan tidak tersedia untuk diverifikasi.');
    }

    // Jangan menimpa profil yang sudah ada.
    if (profile.exists) {
      throw new HttpError(409, 'already-exists', 'Profil akun sudah ada dan tidak diubah.');
    }

    // Kebutuhan kelas berdasarkan ROLE AKHIR.
    const needsClass = decision === 'approved' && finalRole === 'praktikan';
    if (needsClass !== (classId !== undefined)) {
      throw new HttpError(
        400,
        'invalid-argument',
        needsClass ? 'Praktikan wajib memiliki kelas.' : 'Peran ini tidak memerlukan kelas.',
      );
    }

    // Pastikan kelas benar-benar tersedia.
    if (needsClass && !(await tx.get(db.doc(`classes/${classId}`))).exists) {
      throw new HttpError(412, 'failed-precondition', 'Kelas sudah tidak tersedia.');
    }

    const now = FieldValue.serverTimestamp();

    // Profil hanya dibuat jika pengajuan disetujui.
    if (decision === 'approved') {
      tx.create(profileRef, {
        name: saved.name,
        email: saved.email,
        role: finalRole,
        classId: classId ?? null,
        createdAt: now,
      });
    }

    // Simpan hasil keputusan tanpa mengubah requestedRole.
    tx.update(ref, {
      status: decision,
      finalRole: decision === 'approved' ? finalRole : null,
      decidedBy: actorUid,
      decidedAt: now,
      classId: classId ?? null,
    });

    return {
      status: decision,
      finalRole: decision === 'approved' ? finalRole : null,
    };
  });
}

module.exports = { submitRegistration, reviewRegistration };
