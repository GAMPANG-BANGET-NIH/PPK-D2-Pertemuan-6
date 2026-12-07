
/**
 * Service Aslab — Sprint 4, SRS-08.
 *
 * Pengelolaan anggota laboratorium:
 * - Distribusi praktikan dan asprak.
 * - Listener anggota secara realtime.
 * - Perpindahan praktikan antar laboratorium.
 * - Konfigurasi presensi laboratorium.
 */

import {
    collection,
    doc,
    getDocFromServer,
    getDocsFromServer,
    limit,
    onSnapshot,
    query,
    runTransaction,
    serverTimestamp,
    Timestamp,
    where,
    type Unsubscribe,
} from 'firebase/firestore';

import { auth, db } from '@/lib/firebase';

export type LabMemberRole = 'praktikan' | 'asprak';

export type LabMember = {
  uid: string;
  name: string;
  classId?: string;
  addedBy: string;
  addedAt: Date | null;
};

export type LabMemberInput = {
  uid: string;
  name: string;
  classId?: string;
  email?: string;
};

export type ResolvedLabMemberCandidate = {
  uid: string;
  email: string;
  name: string;
  role: LabMemberRole;
  classId?: string;
  className?: string;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email.trim().toLowerCase());
}

export function validateLabMemberInput(
  input: LabMemberInput,
  role: LabMemberRole,
): string | null {
  const email = input.email?.trim().toLowerCase() ?? '';
  const uid = input.uid.trim();

  if (email && !uid) {
    if (!isValidEmail(email)) {
      return 'Format email tidak valid.';
    }
    return null;
  }

  if (!uid) {
    return 'UID anggota tidak boleh kosong.';
  }

  if (uid.includes('/')) {
    return 'UID anggota tidak valid.';
  }

  if (!input.name.trim()) {
    return 'Nama anggota tidak boleh kosong.';
  }

  if (role === 'praktikan' && !input.classId?.trim()) {
    return 'Kelas praktikan wajib diisi.';
  }

  return null;
}

/**
 * Mencari akun pengguna berdasarkan email untuk konfirmasi sebelum ditambahkan
 * ke laboratorium (Single Insert maupun Bulk Insert CSV).
 */
export async function lookupUserByEmail(
  rawEmail: string,
  expectedRole: LabMemberRole,
): Promise<ResolvedLabMemberCandidate> {
  const normalizedEmail = rawEmail.trim().toLowerCase();

  if (!normalizedEmail) {
    throw new Error('Email pengguna wajib diisi.');
  }

  if (!isValidEmail(normalizedEmail)) {
    throw new Error('Format email tidak valid.');
  }

  const snapshot = await getDocsFromServer(
    query(
      collection(db, 'users'),
      where('email', '==', normalizedEmail),
      limit(2),
    ),
  );

  if (snapshot.empty) {
    throw new Error('Pengguna dengan email tersebut tidak ditemukan.');
  }

  if (snapshot.size > 1) {
    throw new Error('Email terdaftar pada lebih dari satu profil.');
  }

  const userDoc = snapshot.docs[0];
  const profile = userDoc.data();

  if (profile.role !== expectedRole) {
    throw new Error(
      `Role pengguna tidak sesuai. Pilih email ${
        expectedRole === 'praktikan' ? 'Praktikan' : 'Asprak'
      }.`,
    );
  }

  const name = typeof profile.name === 'string' ? profile.name.trim() : '';
  if (!name) {
    throw new Error('Nama pengguna belum lengkap pada profil akun.');
  }

  if (expectedRole === 'praktikan') {
    const classId =
      typeof profile.classId === 'string' ? profile.classId.trim() : '';

    if (!classId) {
      throw new Error('Akun praktikan ini belum memiliki kelas terdaftar.');
    }

    let className = classId;
    try {
      const classSnap = await getDocFromServer(doc(db, 'classes', classId));
      const fetchedName = classSnap.exists() ? classSnap.data().name : null;
      if (typeof fetchedName === 'string' && fetchedName.trim()) {
        className = fetchedName.trim();
      }
    } catch {
      // Gunakan classId sebagai fallback nama kelas.
    }

    return {
      uid: userDoc.id,
      email: normalizedEmail,
      name,
      role: expectedRole,
      classId,
      className,
    };
  }

  return {
    uid: userDoc.id,
    email: normalizedEmail,
    name,
    role: expectedRole,
  };
}

export type PresensiConfig = {
  latitude: number;
  longitude: number;
  radiusMeters: number;
  gracePeriodMinutes: number;
  lateFineAmount: number;
};

/**
 * Membaca anggota laboratorium secara realtime.
 */
export function subscribeLabMembers(
  labId: string,
  role: LabMemberRole,
  onData: (members: LabMember[]) => void,
  onError: (error: unknown) => void,
  serverOnly = false,
): Unsubscribe {
  return onSnapshot(
    collection(db, 'laboratories', labId, role),
    { includeMetadataChanges: serverOnly },
    (snapshot) => {
      if (serverOnly && snapshot.metadata.fromCache) return;
      const members: LabMember[] = snapshot.docs.map((item) => {
        const data = item.data();

        return {
          uid: item.id,
          name: typeof data.name === 'string' ? data.name : '',
          classId:
            typeof data.classId === 'string'
              ? data.classId
              : undefined,
          addedBy:
            typeof data.addedBy === 'string'
              ? data.addedBy
              : '',
          addedAt:
            data.addedAt instanceof Timestamp
              ? data.addedAt.toDate()
              : null,
        };
      });

      members.sort((a, b) => a.name.localeCompare(b.name, 'id'));

      onData(members);
    },
    onError,
  );
}

/**
 * Memastikan pengguna yang sedang login adalah Aslab.
 * Otorisasi final tetap melalui Firestore Security Rules.
 */
async function requireAslab(): Promise<string> {
  const uid = auth.currentUser?.uid;

  if (!uid) {
    throw new Error('Silakan login terlebih dahulu.');
  }

  const profile = await getDocFromServer(
    doc(db, 'users', uid),
  );

  if (!profile.exists() || profile.data().role !== 'aslab') {
    throw new Error('Akses hanya diperbolehkan untuk Aslab.');
  }

  return uid;
}

/**
 * Menambahkan satu praktikan atau asprak ke laboratorium.
 */
export async function addLabMember(
  labId: string,
  role: LabMemberRole,
  input: LabMemberInput,
): Promise<void> {
  if (!input.uid.trim()) {
    throw new Error('UID anggota tidak boleh kosong.');
  }

  const error = validateLabMemberInput(input, role);

  if (error) {
    throw new Error(error);
  }

  if (!labId.trim() || labId.includes('/')) {
    throw new Error('ID laboratorium tidak valid.');
  }

  const addedBy = await requireAslab();
  const uid = input.uid.trim();

  const labRef = doc(db, 'laboratories', labId);
  const userRef = doc(db, 'users', uid);

  const memberRef = doc(
    db,
    'laboratories',
    labId,
    role,
    uid,
  );

  await runTransaction(db, async (transaction) => {
    const lab = await transaction.get(labRef);
    const user = await transaction.get(userRef);
    const member = await transaction.get(memberRef);

    if (!lab.exists()) {
      throw new Error('Laboratorium tidak ditemukan.');
    }

    if (lab.data().active !== true) {
      throw new Error('Laboratorium sedang nonaktif.');
    }

    if (!user.exists()) {
      throw new Error('Pengguna tidak ditemukan.');
    }

    const profile = user.data();

    if (profile.role !== role) {
      throw new Error('Role pengguna tidak sesuai.');
    }

    if (member.exists()) {
      throw new Error(
        'Pengguna sudah terdaftar di laboratorium ini.',
      );
    }

    if (
      typeof profile.name !== 'string' ||
      !profile.name.trim()
    ) {
      throw new Error('Nama pengguna tidak valid.');
    }

    const memberData = {
      uid,
      name: profile.name.trim(),
      addedBy,
      addedAt: serverTimestamp(),
    };

    if (role === 'praktikan') {
      if (
        typeof profile.classId !== 'string' ||
        !profile.classId.trim()
      ) {
        throw new Error('Kelas praktikan tidak valid.');
      }

      if (profile.classId !== input.classId?.trim()) {
        throw new Error('Kelas praktikan tidak sesuai.');
      }

      transaction.set(memberRef, {
        ...memberData,
        classId: profile.classId,
      });
    } else {
      transaction.set(memberRef, memberData);
    }
  });
}

/**
 * Memindahkan praktikan dari satu lab ke lab lain.
 * Tidak mengubah jadwal, sesi, atau kelas praktikan.
 */
export async function movePraktikanToLab(
  uid: string,
  fromLabId: string,
  toLabId: string,
): Promise<void> {
  const ids = [uid, fromLabId, toLabId];

  if (ids.some((id) => !id.trim() || id.includes('/'))) {
    throw new Error('ID pengguna atau laboratorium tidak valid.');
  }

  if (fromLabId === toLabId) {
    throw new Error('Laboratorium tujuan harus berbeda.');
  }

  const addedBy = await requireAslab();

  const fromLabRef = doc(db, 'laboratories', fromLabId);
  const toLabRef = doc(db, 'laboratories', toLabId);

  const fromMemberRef = doc(
    db, 'laboratories', fromLabId, 'praktikan', uid,
  );

  const toMemberRef = doc(
    db, 'laboratories', toLabId, 'praktikan', uid,
  );

  await runTransaction(db, async (transaction) => {
    const fromLab = await transaction.get(fromLabRef);
    const toLab = await transaction.get(toLabRef);
    const fromMember = await transaction.get(fromMemberRef);
    const toMember = await transaction.get(toMemberRef);

    if (!fromLab.exists()) {
      throw new Error('Laboratorium asal tidak ditemukan.');
    }

    if (!toLab.exists()) {
      throw new Error('Laboratorium tujuan tidak ditemukan.');
    }

    if (toLab.data().active !== true) {
      throw new Error('Laboratorium tujuan sedang nonaktif.');
    }

    if (!fromMember.exists()) {
      throw new Error('Praktikan tidak ditemukan di lab asal.');
    }

    if (toMember.exists()) {
      throw new Error('Praktikan sudah terdaftar di lab tujuan.');
    }

    const member = fromMember.data();

    if (
      typeof member.name !== 'string' ||
      !member.name.trim() ||
      typeof member.classId !== 'string' ||
      !member.classId.trim()
    ) {
      throw new Error('Data praktikan tidak valid.');
    }

    transaction.set(toMemberRef, {
      uid,
      name: member.name,
      classId: member.classId,
      addedBy,
      addedAt: serverTimestamp(),
    });

    transaction.delete(fromMemberRef);
  });
}

/**
 * Validasi konfigurasi presensi laboratorium.
 */
export function validatePresensiConfig(
  input: PresensiConfig,
): string | null {
  if (
    !Number.isFinite(input.latitude) ||
    input.latitude < -90 ||
    input.latitude > 90
  ) {
    return 'Latitude harus berada di antara -90 dan 90.';
  }

  if (
    !Number.isFinite(input.longitude) ||
    input.longitude < -180 ||
    input.longitude > 180
  ) {
    return 'Longitude harus berada di antara -180 dan 180.';
  }

  if (
    !Number.isFinite(input.radiusMeters) ||
    input.radiusMeters <= 0
  ) {
    return 'Radius harus lebih besar dari 0 meter.';
  }

  if (
    !Number.isSafeInteger(input.gracePeriodMinutes) ||
    input.gracePeriodMinutes < 0
  ) {
    return 'Toleransi harus berupa menit bulat nonnegatif.';
  }

  if (
    !Number.isSafeInteger(input.lateFineAmount) ||
    input.lateFineAmount < 0
  ) {
    return 'Nominal denda harus berupa rupiah bulat nonnegatif.';
  }

  return null;
}

/**
 * Memperbarui konfigurasi presensi dan keterlambatan.
 */
export async function setPresensiConfig(
  labId: string,
  input: PresensiConfig,
): Promise<void> {
  if (!labId.trim() || labId.includes('/')) {
    throw new Error('ID laboratorium tidak valid.');
  }

  const error = validatePresensiConfig(input);

  if (error) {
    throw new Error(error);
  }

  await requireAslab();

  const labRef = doc(db, 'laboratories', labId);

  await runTransaction(db, async (transaction) => {
    const lab = await transaction.get(labRef);

    if (!lab.exists()) {
      throw new Error('Laboratorium tidak ditemukan.');
    }

    transaction.update(labRef, {
      latitude: input.latitude,
      longitude: input.longitude,
      radiusMeters: input.radiusMeters,
      gracePeriodMinutes: input.gracePeriodMinutes,
      lateFineAmount: input.lateFineAmount,
      updatedAt: serverTimestamp(),
    });
  });
}

export type MemberReviewRow = {
  rowNumber: number;
  accepted: boolean;
  input: LabMemberInput;
};

export type BulkMemberRowResult = {
  rowNumber: number;
  uid: string;
  status: 'success' | 'failed' | 'skipped';
  message: string;
};

export type BulkResult = {
  total: number;
  success: number;
  failed: number;
  skipped: number;
  results: BulkMemberRowResult[];
};

/**
 * Menyimpan anggota yang telah diterima
 * pada tahap review bulk insert.
 */
export async function bulkAddMembers(
  labId: string,
  role: LabMemberRole,
  rows: MemberReviewRow[],
): Promise<BulkResult> {
  await requireAslab();

  const result: BulkResult = {
    total: rows.length,
    success: 0,
    failed: 0,
    skipped: 0,
    results: [],
  };

  for (const row of rows) {
    const rawUid = row.input.uid.trim();
    const rawEmail = row.input.email?.trim().toLowerCase() ?? '';
    const identifier = rawUid || rawEmail;

    if (!row.accepted) {
      result.skipped++;

      result.results.push({
        rowNumber: row.rowNumber,
        uid: identifier,
        status: 'skipped',
        message: 'Baris tidak diterima.',
      });

      continue;
    }

    try {
      let resolvedInput: LabMemberInput = row.input;

      if (!rawUid && rawEmail) {
        const candidate = await lookupUserByEmail(rawEmail, role);
        const csvClassId = row.input.classId?.trim();
        if (
          role === 'praktikan' &&
          csvClassId &&
          candidate.classId &&
          csvClassId !== candidate.classId
        ) {
          throw new Error(
            `Kelas CSV (${csvClassId}) tidak cocok dengan kelas akun (${candidate.classId}).`,
          );
        }

        resolvedInput = {
          uid: candidate.uid,
          email: candidate.email,
          name: row.input.name.trim() || candidate.name,
          ...(role === 'praktikan' ? { classId: candidate.classId } : {}),
        };
      }

      await addLabMember(labId, role, resolvedInput);

      result.success++;

      result.results.push({
        rowNumber: row.rowNumber,
        uid: resolvedInput.uid.trim(),
        status: 'success',
        message: `Anggota (${resolvedInput.name || resolvedInput.email || resolvedInput.uid}) berhasil ditambahkan.`,
      });
    } catch (error) {
      result.failed++;

      result.results.push({
        rowNumber: row.rowNumber,
        uid: identifier,
        status: 'failed',
        message:
          error instanceof Error
            ? error.message
            : 'Gagal menambahkan anggota.',
      });
    }
  }

  return result;
}
