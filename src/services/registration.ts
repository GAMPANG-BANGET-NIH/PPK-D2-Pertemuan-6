import AsyncStorage from '@react-native-async-storage/async-storage';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';

import { readRegistration, type RegistrationDecision, type RegistrationRequest, type RegistrationState, type RequestedRole } from '../features/auth/registration-model';
import { auth, db, functions } from '../lib/firebase';

// Navigation hint only, never an authorization source. Write before Auth can notify listeners.
const draftKey = (email: string) => `@prak06/registration-draft/${email.trim().toLowerCase()}`;
export function prepareRegistration(email: string) { return AsyncStorage.setItem(draftKey(email), '1'); }

export async function createRegistrationAccount(email: string, password: string) {
  await prepareRegistration(email);
  try {
    if (auth.currentUser) throw new Error('Keluar dari akun aktif sebelum mendaftar.');
    await createUserWithEmailAndPassword(auth, email.trim(), password);
  }
  catch (error) {
    // A network interruption may have created the account. Normal login can resume it.
    if ((error as { code?: string })?.code !== 'auth/network-request-failed') {
      await AsyncStorage.removeItem(draftKey(email)).catch(() => {});
    }
    throw error;
  }
}

export function observeRegistration(uid: string, next: (state: RegistrationState | null) => void, onError: (message: string) => void) {
  let revision = 0;
  const current = (version: number) => version === revision && auth.currentUser?.uid === uid;
  const stop = onSnapshot(doc(db, 'registrationRequests', uid), { includeMetadataChanges: true }, async snapshot => {
    if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
    const version = ++revision;
    if (!current(version)) return;
    const email = auth.currentUser?.email ?? '';
    try {
      if (snapshot.exists()) {
        const request = readRegistration(uid, snapshot.data());
        next(request);
        void AsyncStorage.removeItem(draftKey(email)).catch(() => {});
      } else {
        const intent = email && await AsyncStorage.getItem(draftKey(email));
        if (current(version)) next(intent ? { uid, email, status: 'draft' } : null);
      }
    } catch { if (current(version)) onError('Status pendaftaran tidak dapat dibaca. Silakan masuk kembali.'); }
  }, () => onError('Status pendaftaran tidak dapat dimuat. Periksa koneksi atau hubungi Aslab.'));
  return () => { revision++; stop(); };
}

function sameAccount(uid: string) {
  if (!uid || auth.currentUser?.uid !== uid) throw new Error('Sesi akun berubah. Silakan masuk kembali.');
}

export async function sendRegistration(uid: string, name: string, requestedRole: RequestedRole) {
  sameAccount(uid);
  await httpsCallable(functions, 'submitRegistration')({ name: name.trim(), requestedRole });
}

export async function decideRegistration(actorUid: string, uid: string, decision: RegistrationDecision, classId?: string) {
  sameAccount(actorUid);
  if (actorUid === uid) throw new Error('Tidak dapat memverifikasi akun sendiri.');
  await httpsCallable(functions, 'reviewRegistration')({ uid, decision, ...(classId ? { classId } : {}) });
}

export function observeQueue(next: (rows: RegistrationRequest[]) => void, fail: () => void) {
  return onSnapshot(query(collection(db, 'registrationRequests'), where('status', '==', 'pending')),
    { includeMetadataChanges: true }, snapshot => {
      // Never show a previous reviewer's cached applicant list on a shared device.
      if (snapshot.metadata.fromCache) return;
      try { next(snapshot.docs.map(row => readRegistration(row.id, row.data())).sort((a, b) => a.name.localeCompare(b.name))); }
      catch { fail(); }
    }, fail);
}
