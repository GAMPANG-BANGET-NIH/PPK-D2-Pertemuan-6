import {
  Timestamp,
  collection,
  onSnapshot,
  query,
  where,
  type DocumentData,
  type Unsubscribe,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';

import {
  db,
  functions,
  getFirebaseEmulatorHost,
  isFirebaseEmulatorEnabled,
} from '../lib/firebase';
import type { Fine, FineStatus, Payment, PaymentStatus } from '../types';

export type CreatePaymentResult = {
  token: string;
  redirectUrl: string;
};

export async function checkPaymentStatus(fineId: string) {
  const check = httpsCallable<{ fineId: string }, { status: FineStatus | 'no-session' }>(functions, 'checkPaymentStatus');
  return (await check({ fineId })).data.status;
}

export function resolveCheckoutUrl(redirectUrl: string): string {
  if (!isFirebaseEmulatorEnabled()) return redirectUrl;
  try {
    const parsed = new URL(redirectUrl);
    if (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') {
      parsed.hostname = getFirebaseEmulatorHost();
      return parsed.toString();
    }
    return redirectUrl;
  } catch {
    return redirectUrl;
  }
}

function toDateOrNull(value: unknown): Date | null {
  if (value instanceof Timestamp) return value.toDate();
  if (value && typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') {
    return value.toDate() as Date;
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

export function mapFineDoc(id: string, data: DocumentData): Fine {
  return {
    id,
    uid: typeof data.uid === 'string' ? data.uid : '',
    name: typeof data.name === 'string' ? data.name : '',
    sessionId: typeof data.sessionId === 'string' ? data.sessionId : '',
    sessionTitle: typeof data.sessionTitle === 'string' ? data.sessionTitle : 'Sesi Praktikum',
    attendancePath: typeof data.attendancePath === 'string' ? data.attendancePath : undefined,
    amount: typeof data.amount === 'number' && Number.isFinite(data.amount) ? data.amount : 0,
    status: asFineStatus(data.status),
    canceledReason: typeof data.canceledReason === 'string' ? data.canceledReason : null,
    createdAt: toDateOrNull(data.createdAt),
    updatedAt: toDateOrNull(data.updatedAt),
  };
}

export function mapPaymentDoc(id: string, data: DocumentData): Payment {
  return {
    id,
    fineId: typeof data.fineId === 'string' ? data.fineId : '',
    uid: typeof data.uid === 'string' ? data.uid : '',
    orderId: typeof data.orderId === 'string' ? data.orderId : id,
    amount: typeof data.amount === 'number' && Number.isFinite(data.amount) ? data.amount : 0,
    status: asPaymentStatus(data.status),
    paymentType: typeof data.paymentType === 'string' ? data.paymentType : null,
    transactionTime: toDateOrNull(data.transactionTime),
    redirectUrl: typeof data.redirectUrl === 'string' ? data.redirectUrl : null,
    createdAt: toDateOrNull(data.createdAt),
  };
}

export function subscribeMyFines(
  uid: string,
  cb: (fines: Fine[]) => void,
  onError: (error: unknown) => void,
): Unsubscribe {
  const q = query(collection(db, 'fines'), where('uid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapFineDoc(d.id, d.data()))
        .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
      cb(items);
    },
    onError,
  );
}

export function subscribeMyPayments(
  uid: string,
  cb: (payments: Payment[]) => void,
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
  const result = await callable({ fineId });
  const data = result.data;
  if (!data?.token || !data?.redirectUrl) {
    throw new Error('Respon payment gateway tidak lengkap.');
  }
  return data;
}
