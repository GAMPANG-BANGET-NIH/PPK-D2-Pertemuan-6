
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';

import {
  readRegistration,
  type RegistrationDecision,
  type RegistrationRequest,
  type RegistrationState,
  type RequestedRole,
} from '../features/auth/registration-model';

import { auth, db, functions } from '../lib/firebase';

// ==================================================
// REGISTRATION DRAFT
// ==================================================

// Navigation hint only, never an authorization source.
// Write before Auth can notify listeners.

const draftKey = (email: string) =>
  `@prak06/registration-draft/${email.trim().toLowerCase()}`;

export function prepareRegistration(email: string) {
  return AsyncStorage.setItem(draftKey(email), '1');
}

// ==================================================
// CREATE REGISTRATION ACCOUNT
// ==================================================

export async function createRegistrationAccount(
  email: string,
  password: string,
) {
  await prepareRegistration(email);

  try {
    if (auth.currentUser) {
      throw new Error(
        'Keluar dari akun aktif sebelum mendaftar.',
      );
    }

    await createUserWithEmailAndPassword(
      auth,
      email.trim(),
      password,
    );
  } catch (error) {
    // A network interruption may have created the account.
    // Normal login can resume it.

    if (
      (error as { code?: string })?.code !==
      'auth/network-request-failed'
    ) {
      await AsyncStorage.removeItem(
        draftKey(email),
      ).catch(() => {});
    }

    throw error;
  }
}

// ==================================================
// OBSERVE REGISTRATION STATUS
// ==================================================

export function observeRegistration(
  uid: string,
  next: (state: RegistrationState | null) => void,
  onError: (message: string) => void,
) {
  let revision = 0;

  const current = (version: number) =>
    version === revision &&
    auth.currentUser?.uid === uid;

  const stop = onSnapshot(
    doc(db, 'registrationRequests', uid),
    { includeMetadataChanges: true },

    async snapshot => {
      if (
        snapshot.metadata.fromCache ||
        snapshot.metadata.hasPendingWrites
      ) {
        return;
      }

      const version = ++revision;

      if (!current(version)) return;

      const email = auth.currentUser?.email ?? '';

      try {
        if (snapshot.exists()) {
          const request = readRegistration(
            uid,
            snapshot.data(),
          );

          next(request);

          void AsyncStorage.removeItem(
            draftKey(email),
          ).catch(() => {});
        } else {
          const intent =
            email &&
            (await AsyncStorage.getItem(
              draftKey(email),
            ));

          if (current(version)) {
            next(
              intent
                ? {
                    uid,
                    email,
                    status: 'draft',
                  }
                : null,
            );
          }
        }
      } catch {
        if (current(version)) {
          onError(
            'Status pendaftaran tidak dapat dibaca. Silakan masuk kembali.',
          );
        }
      }
    },

    () =>
      onError(
        'Status pendaftaran tidak dapat dimuat. Periksa koneksi atau hubungi Aslab.',
      ),
  );

  return () => {
    revision++;
    stop();
  };
}

// ==================================================
// ACCOUNT VALIDATION
// ==================================================

function sameAccount(uid: string) {
  if (!uid || auth.currentUser?.uid !== uid) {
    throw new Error(
      'Sesi akun berubah. Silakan masuk kembali.',
    );
  }
}

// ==================================================
// SUBMIT REGISTRATION
// ==================================================

export async function sendRegistration(
  uid: string,
  name: string,
  requestedRole: RequestedRole,
) {
  sameAccount(uid);

  await httpsCallable(
    functions,
    'submitRegistration',
  )({
    name: name.trim(),
    requestedRole,
  });
}

// ==================================================
// REVIEW REGISTRATION — FINAL ROLE
// ==================================================

export async function decideRegistration(
  actorUid: string,
  uid: string,
  decision: RegistrationDecision,
  classId?: string,
  finalRole?: RequestedRole,
) {
  sameAccount(actorUid);

  // Aslab cannot review their own registration.
  if (actorUid === uid) {
    throw new Error(
      'Tidak dapat memverifikasi akun sendiri.',
    );
  }

  if (decision === 'approved') {
    // Final role is required for approval.
    if (
      finalRole !== 'praktikan' &&
      finalRole !== 'asprak'
    ) {
      throw new Error(
        'Pilih peran akhir Praktikan atau Asprak.',
      );
    }

    // Praktikan must have a valid class selection.
    if (
      finalRole === 'praktikan' &&
      (!classId || !classId.trim())
    ) {
      throw new Error(
        'Praktikan wajib memiliki kelas.',
      );
    }

    // Asprak must not have a class selection.
    if (
      finalRole === 'asprak' &&
      classId !== undefined
    ) {
      throw new Error(
        'Asprak tidak memerlukan kelas.',
      );
    }
  }

  // Rejection must not include a role or class.
  if (
    decision === 'rejected' &&
    (
      finalRole !== undefined ||
      classId !== undefined
    )
  ) {
    throw new Error(
      'Penolakan tidak memerlukan peran atau kelas.',
    );
  }

  // Send the final decision to Firebase Functions.
  await httpsCallable(
    functions,
    'reviewRegistration',
  )({
    uid,
    decision,

    ...(decision === 'approved'
      ? {
          finalRole,

          ...(finalRole === 'praktikan'
            ? { classId }
            : {}),
        }
      : {}),
  });
}

// ==================================================
// OBSERVE REGISTRATION QUEUE
// ==================================================

export function observeQueue(
  next: (rows: RegistrationRequest[]) => void,
  fail: () => void,
) {
  return onSnapshot(
    query(
      collection(db, 'registrationRequests'),
      where('status', '==', 'pending'),
    ),

    { includeMetadataChanges: true },

    snapshot => {
      // Never show a previous reviewer's cached
      // applicant list on a shared device.

      if (snapshot.metadata.fromCache) return;

      try {
        const rows = snapshot.docs
          .map(row =>
            readRegistration(
              row.id,
              row.data(),
            ),
          )
          .sort((a, b) =>
            a.name.localeCompare(b.name),
          );

        next(rows);
      } catch {
        fail();
      }
    },

    fail,
  );
}
