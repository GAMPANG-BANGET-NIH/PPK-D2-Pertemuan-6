
export type RequestedRole = 'praktikan' | 'asprak';

export type RegistrationDecision =
  | 'approved'
  | 'rejected';

export type RegistrationRequest = {
  uid: string;
  email: string;
  name: string;
  requestedRole: RequestedRole;
  finalRole?: RequestedRole | null;
  classId?: string | null;
  status: 'pending' | RegistrationDecision;
};

export type RegistrationState =
  | RegistrationRequest
  | {
      uid: string;
      email: string;
      status: 'draft';
    };

// ==================================================
// READ REGISTRATION DOCUMENT
// ==================================================

export function readRegistration(
  uid: string,
  data: Record<string, unknown>,
): RegistrationRequest {
  const {
    name,
    email,
    requestedRole,
    finalRole,
    classId,
    status,
  } = data;

  // Validate the original registration fields.
  if (
    data.uid !== uid ||
    typeof name !== 'string' ||
    !name.trim() ||
    typeof email !== 'string' ||
    !email.trim() ||
    (
      requestedRole !== 'praktikan' &&
      requestedRole !== 'asprak'
    ) ||
    (
      status !== 'pending' &&
      status !== 'approved' &&
      status !== 'rejected'
    )
  ) {
    throw new Error(
      'Data pengajuan tidak valid. Hubungi Aslab.',
    );
  }

  // Validate finalRole when present.
  if (
    finalRole !== undefined &&
    finalRole !== null &&
    finalRole !== 'praktikan' &&
    finalRole !== 'asprak'
  ) {
    throw new Error(
      'Data peran akhir tidak valid. Hubungi Aslab.',
    );
  }

  // Validate classId when present.
  if (
    classId !== undefined &&
    classId !== null &&
    (
      typeof classId !== 'string' ||
      !classId.trim()
    )
  ) {
    throw new Error(
      'Data kelas tidak valid. Hubungi Aslab.',
    );
  }

  // Preserve compatibility with older documents.
  const resolvedFinalRole =
    status === 'approved'
      ? finalRole ?? requestedRole
      : null;

  return {
    uid,
    name,
    email,
    requestedRole,
    finalRole: resolvedFinalRole,
    classId: classId ?? null,
    status,
  };
}

// ==================================================
// ROLE LABEL
// ==================================================

export function roleLabel(
  role: RequestedRole,
) {
  return role === 'asprak'
    ? 'Asprak'
    : 'Praktikan';
}

// ==================================================
// REGISTRATION ERROR MESSAGE
// ==================================================

export function registrationMessage(
  error: unknown,
): string {
  const code =
    error &&
    typeof error === 'object' &&
    'code' in error
      ? error.code
      : null;

  switch (code) {
    case 'auth/email-already-in-use':
      return 'Email sudah digunakan. Masuk untuk melihat status, atau pilih Lanjutkan pendaftaran.';

    case 'auth/invalid-email':
      return 'Format email tidak valid.';

    case 'auth/password-does-not-meet-requirements':
    case 'auth/weak-password':
      return 'Kata sandi belum memenuhi syarat. Gunakan kata sandi yang lebih kuat.';

    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan. Coba lagi nanti.';

    case 'auth/network-request-failed':
    case 'functions/unavailable':
      return 'Layanan belum terhubung. Periksa koneksi, lalu coba lagi.';

    case 'functions/not-found':
      return 'Layanan pendaftaran belum tersedia. Hubungi Aslab.';

    case 'functions/already-exists':
      return 'Akun atau pengajuan sudah tercatat. Periksa status terbaru.';

    case 'functions/invalid-argument':
      return 'Data keputusan tidak valid. Periksa peran akhir dan pilihan kelas.';

    case 'functions/failed-precondition':
      return 'Pengajuan atau kelas sudah berubah. Periksa kembali sebelum melanjutkan.';

    case 'functions/permission-denied':
      return 'Anda tidak berwenang memverifikasi pengajuan ini.';

    case 'functions/unauthenticated':
      return 'Sesi telah berakhir. Silakan masuk kembali.';

    default:
      return 'Tindakan belum berhasil. Coba lagi atau hubungi Aslab.';
  }
}
