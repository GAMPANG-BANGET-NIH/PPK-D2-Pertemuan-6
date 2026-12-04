import {
  Timestamp,
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  where,
  type DocumentData,
  type Unsubscribe,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';

import { db, functions } from '../lib/firebase';
import type { Fine, FineStatus, Payment, PaymentStatus } from '../types';

type PaymentFine = Fine & { labId: string | null; labName: string | null };
type HistoryPayment = Payment & { paidAt: Date | null };

export type CreatePaymentResult = {
  token: string;
  redirectUrl: string;
};

export async function checkPaymentStatus(fineId: string) {
  const check = httpsCallable<{ fineId: string }, { status: FineStatus | 'no-session' }>(functions, 'checkPaymentStatus');
  const status = (await check({ fineId })).data?.status;
  if (status === 'paid' || status === 'failed' || status === 'dibatalkan' || status === 'pending' || status === 'no-session') return status;
  throw new Error('Status pembayaran tidak valid.');
}

function toDateOrNull(value: unknown): Date | null {
  if (value instanceof Timestamp) return value.toDate();
  if (value && typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') {
    const date: unknown = value.toDate();
    return date instanceof Date && Number.isFinite(date.getTime()) ? date : null;
  }
  return null;
}

function asFineStatus(value: unknown): FineStatus {
  if (value === 'paid' || value === 'failed' || value === 'dibatalkan') return value;
  return 'pending';
}

function asPaymentStatus(value: unknown): PaymentStatus {
  if (value === 'success' || value === 'failed') return value;
  return 'pending';
}

function labName(value: unknown): string | null {
  return typeof value === 'string' ? value.trim() || null : null;
}

function linkedId(value: unknown): string | null {
  return typeof value === 'string' && value.trim() && !value.includes('/') && value !== '.' &&
    value !== '..' && !/^__.*__$/.test(value) && value.length <= 1500 ? value : null;
}

export function mapFineDoc(id: string, data: DocumentData): PaymentFine {
  return {
    id,
    uid: typeof data.uid === 'string' ? data.uid : '',
    name: typeof data.name === 'string' ? data.name : '',
    sessionId: typeof data.sessionId === 'string' ? data.sessionId : '',
    sessionTitle: typeof data.sessionTitle === 'string' ? data.sessionTitle : 'Sesi Praktikum',
    labId: linkedId(data.labId),
    labName: labName(data.labName),
    attendancePath: typeof data.attendancePath === 'string' ? data.attendancePath : undefined,
    amount: typeof data.amount === 'number' && Number.isFinite(data.amount) ? data.amount : 0,
    status: asFineStatus(data.status),
    canceledReason: typeof data.canceledReason === 'string' ? data.canceledReason : null,
    createdAt: toDateOrNull(data.createdAt),
    updatedAt: toDateOrNull(data.updatedAt),
  };
}

export function mapPaymentDoc(id: string, data: DocumentData): HistoryPayment {
  return {
    id,
    fineId: typeof data.fineId === 'string' ? data.fineId : '',
    uid: typeof data.uid === 'string' ? data.uid : '',
    orderId: typeof data.orderId === 'string' ? data.orderId : id,
    amount: typeof data.amount === 'number' && Number.isFinite(data.amount) ? data.amount : 0,
    status: asPaymentStatus(data.status),
    paymentType: typeof data.paymentType === 'string' ? data.paymentType : null,
    transactionTime: toDateOrNull(data.transactionTime),
    paidAt: data.status === 'success' ? toDateOrNull(data.paidAt) : null,
    redirectUrl: typeof data.redirectUrl === 'string' ? data.redirectUrl : null,
    createdAt: toDateOrNull(data.createdAt),
  };
}

export function subscribeMyFines(
  uid: string,
  cb: (fines: PaymentFine[]) => void,
  onError: (error: unknown) => void,
  withLab = false,
): Unsubscribe {
  const q = query(collection(db, 'fines'), where('uid', '==', uid));
  let revision = 0;
  const lookups = new Map<string, string | Promise<string | null>>();

  function readLinkedValue(path: string, key: string, parse: (value: unknown) => string | null) {
    const cached = lookups.get(path);
    if (cached) return cached;
    const read = Promise.resolve().then(() => getDoc(doc(db, path)))
      .then(snap => parse(snap.data()?.[key])).catch(() => null).then(value => {
        if (value === null) lookups.delete(path);
        else lookups.set(path, value);
        return value;
      });
    lookups.set(path, read);
    return read;
  }

  function withLabName(fine: PaymentFine, labId: string | null) {
    if (!labId) return fine;
    const name = readLinkedValue(`laboratories/${labId}`, 'name', labName);
    const apply = (value: string | null) => value || labId !== fine.labId ? { ...fine, labId, labName: value } : fine;
    return typeof name === 'string' ? apply(name) : name.then(apply);
  }

  const stop = onSnapshot(
    q,
    { includeMetadataChanges: withLab },
    (snap) => {
      const current = ++revision;
      const items = snap.docs
        .map((d) => mapFineDoc(d.id, d.data()))
        .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
      if (!withLab) { cb(items); return; }
      const resolved: PaymentFine[] = items.map((fine, i) => {
        if (fine.labName) return fine;
        // Legacy fines may only link to attendance. A session can have moved labs.
        const sessionId = linkedId(fine.sessionId);
        const labId = fine.labId ?? (sessionId && linkedId(uid)
          ? readLinkedValue(`sessions/${sessionId}/attendance/${uid}`, 'labId', linkedId) : null);
        const row = labId instanceof Promise
          ? labId.then(id => current === revision ? withLabName(fine, id) : fine) : withLabName(fine, labId);
        if (!(row instanceof Promise)) return row;
        void row.then(next => {
          if (current !== revision || next === fine) return;
          resolved[i] = next;
          cb([...resolved]);
        });
        return fine;
      });
      cb([...resolved]);
    },
    error => { revision++; onError(error); },
  );
  return () => { revision++; stop(); };
}

export function subscribeMyPayments(
  uid: string,
  cb: (payments: HistoryPayment[]) => void,
  onError: (error: unknown) => void,
): Unsubscribe {
  const q = query(collection(db, 'payments'), where('uid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapPaymentDoc(d.id, d.data()))
        .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
      cb(items);
    },
    onError,
  );
}

export async function createPayment(fineId: string): Promise<CreatePaymentResult> {
  if (!fineId.trim()) {
    throw new Error('ID tagihan tidak valid.');
  }
  const callable = httpsCallable<{ fineId: string }, CreatePaymentResult>(functions, 'createPayment');
  const { data } = await callable({ fineId });
  const match = typeof data?.redirectUrl === 'string' &&
    /^https:\/\/app\.sandbox\.midtrans\.com\/snap\/v[1-9]\d*\/(?:vtweb|redirection)\/([A-Za-z0-9_-]{1,128})$/.exec(data.redirectUrl);
  if (!match || match[1] !== data.token) throw new Error('Tautan checkout Midtrans Sandbox tidak valid.');
  return { token: data.token, redirectUrl: data.redirectUrl };
}
