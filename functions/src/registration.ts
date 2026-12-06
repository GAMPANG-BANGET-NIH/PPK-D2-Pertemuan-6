
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

function fields(
  value: unknown,
  allowed: string[],
): Record<string, unknown> {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).some(key => !allowed.includes(key))
  ) {
    throw new HttpsError(
      'invalid-argument',
      'Data pengajuan tidak valid.',
    );
  }

  return value as Record<string, unknown>;
}

function publicRole(
  value: unknown,
): value is 'praktikan' | 'asprak' {
  return value === 'praktikan' || value === 'asprak';
}

function validName(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    value.length <= 80 &&
    !/[\r\n\t]/.test(value)
  );
}

function docId(value: unknown): value is string {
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

export const submitRegistration = onCall(
  async ({ auth, data }) => {
    if (!auth) {
      throw new HttpsError(
        'unauthenticated',
        'Masuk untuk mengajukan akses.',
      );
    }

    const { name, requestedRole } = fields(
      data,
      ['name', 'requestedRole'],
    );

    const {
      uid,
      token: { email },
    } = auth;

    if (
      !docId(uid) ||
      !validName(name) ||
      !publicRole(requestedRole) ||
      typeof email !== 'string' ||
      !email.trim()
    ) {
      throw new HttpsError(
        'invalid-argument',
        'Periksa nama, email akun, dan peran yang diajukan.',
      );
    }

    const db = getFirestore();
    const ref = db.doc(`registrationRequests/${uid}`);

    return db.runTransaction(async tx => {
      const [profile, previous] = await Promise.all([
        tx.get(db.doc(`users/${uid}`)),
        tx.get(ref),
      ]);

      if (profile.exists) {
        throw new HttpsError(
          'already-exists',
          'Akun sudah memiliki akses.',
        );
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

        throw new HttpsError(
          'already-exists',
          'Pengajuan sudah tercatat. Lihat status pendaftaran.',
        );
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
  },
);

// ==================================================
// REVIEW REGISTRATION
// ==================================================

export const reviewRegistration = onCall(
  async ({ auth, data }) => {
    if (!auth) {
      throw new HttpsError(
        'unauthenticated',
        'Masuk sebagai Aslab untuk memverifikasi.',
      );
    }

    const { uid, decision, finalRole, classId } = fields(
      data,
      ['uid', 'decision', 'finalRole', 'classId'],
    );

    // Validasi parameter dasar.
    if (
      !docId(uid) ||
      (decision !== 'approved' &&
        decision !== 'rejected') ||
      (classId !== undefined && !docId(classId))
    ) {
      throw new HttpsError(
        'invalid-argument',
        'Keputusan atau kelas tidak valid.',
      );
    }

    // Role akhir wajib valid apabila pengajuan disetujui.
    if (
      decision === 'approved' &&
      !publicRole(finalRole)
    ) {
      throw new HttpsError(
        'invalid-argument',
        'Pilih peran akhir Praktikan atau Asprak.',
      );
    }

    // Penolakan tidak boleh menyertakan role atau kelas.
    if (
      decision === 'rejected' &&
      (finalRole !== undefined || classId !== undefined)
    ) {
      throw new HttpsError(
        'invalid-argument',
        'Penolakan tidak memerlukan peran atau kelas.',
      );
    }

    // Aslab tidak dapat memverifikasi dirinya sendiri.
    if (uid === auth.uid) {
      throw new HttpsError(
        'permission-denied',
        'Tidak dapat memverifikasi akun sendiri.',
      );
    }

    const db = getFirestore();

    return db.runTransaction(async tx => {
      // Verifikasi otorisasi Aslab.
      const actor = await tx.get(
        db.doc(`users/${auth.uid}`),
      );

      if (actor.data()?.role !== 'aslab') {
        throw new HttpsError(
          'permission-denied',
          'Verifikasi hanya untuk Aslab.',
        );
      }

      const ref = db.doc(
        `registrationRequests/${uid}`,
      );

      const profileRef = db.doc(`users/${uid}`);

      const [request, profile] = await Promise.all([
        tx.get(ref),
        tx.get(profileRef),
      ]);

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
        throw new HttpsError(
          'failed-precondition',
          'Pengajuan tidak tersedia untuk diverifikasi.',
        );
      }

      // Jangan menimpa profil yang sudah ada.
      if (profile.exists) {
        throw new HttpsError(
          'already-exists',
          'Profil akun sudah ada dan tidak diubah.',
        );
      }

      // Kebutuhan kelas berdasarkan ROLE AKHIR.
      const needsClass =
        decision === 'approved' &&
        finalRole === 'praktikan';

      if (needsClass !== (classId !== undefined)) {
        throw new HttpsError(
          'invalid-argument',
          needsClass
            ? 'Praktikan wajib memiliki kelas.'
            : 'Peran ini tidak memerlukan kelas.',
        );
      }

      // Pastikan kelas benar-benar tersedia.
      if (
        needsClass &&
        !(await tx.get(
          db.doc(`classes/${classId}`),
        )).exists
      ) {
        throw new HttpsError(
          'failed-precondition',
          'Kelas sudah tidak tersedia.',
        );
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
        finalRole:
          decision === 'approved'
            ? finalRole
            : null,
        decidedBy: auth.uid,
        decidedAt: now,
        classId: classId ?? null,
      });

      return {
        status: decision,
        finalRole:
          decision === 'approved'
            ? finalRole
            : null,
      };
    });
  },
);
