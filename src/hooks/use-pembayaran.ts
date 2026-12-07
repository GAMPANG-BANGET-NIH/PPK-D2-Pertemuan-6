import { useCallback, useEffect, useRef, useState } from 'react';

import { useNetwork } from './use-network';
import {
  createPayment,
  subscribeMyFines,
  subscribeMyPayments,
  type CreatePaymentResult,
} from '../services/pembayaran';
import { getErrorMessage } from '../utils/errors';

type Subscribe<T> = (uid: string, next: (items: T[]) => void, fail: (err: unknown) => void) => () => void;
const subscribeFineHistory: typeof subscribeMyFines = (uid, next, fail) => subscribeMyFines(uid, next, fail, true);

function useOwnerFeed<T>(uid: string | null, version: number, subscribe: Subscribe<T>) {
  const [snapshot, setSnapshot] = useState<{ uid: string; version: number; items: T[]; error: string | null } | null>(null);
  useEffect(() => {
    if (!uid) return;
    let live = true;
    const unsubscribe = subscribe(uid,
      items => { if (live) setSnapshot({ uid, version, items, error: null }); },
      err => { if (live) setSnapshot({ uid, version, items: [], error: getErrorMessage(err) }); },
    );
    return () => { live = false; unsubscribe(); };
  }, [uid, version, subscribe]);
  return snapshot?.uid === uid && snapshot?.version === version ? snapshot : null;
}

export function usePembayaran(uid: string | null, withLab = false) {
  const { isOnline } = useNetwork();
  const [version, setVersion] = useState(0);
  const fines = useOwnerFeed(uid, version, withLab ? subscribeFineHistory : subscribeMyFines);
  const payments = useOwnerFeed(uid, version, subscribeMyPayments);
  const [submittingFineId, setSubmittingFineId] = useState<string | null>(null);
  const busyRef = useRef(false);

  const payFine = useCallback(
    async (fineId: string): Promise<CreatePaymentResult> => {
      if (!uid) throw new Error('Sesi pembayaran tidak aktif.');
      if (!isOnline) {
        throw new Error('Perangkat sedang offline. Sambungkan internet untuk membayar denda.');
      }
      if (busyRef.current) {
        throw new Error('Permintaan pembayaran sedang diproses.');
      }
      busyRef.current = true;
      setSubmittingFineId(fineId);
      try {
        return await createPayment(fineId);
      } catch (err) {
        const message = err instanceof Error && !('code' in err) ? err.message : getErrorMessage(err);
        throw new Error(message);
      } finally {
        busyRef.current = false;
        setSubmittingFineId(null);
      }
    },
    [isOnline, uid],
  );

  const loadingFines = !!uid && !fines;
  const loadingPayments = !!uid && !payments;

  return {
    fines: fines?.items ?? [],
    payments: payments?.items ?? [],
    finesError: fines?.error ?? null,
    paymentsError: payments?.error ?? null,
    retry: () => setVersion(v => v + 1),
    loading: loadingFines || loadingPayments,
    loadingFines,
    loadingPayments,
    isOnline,
    submittingFineId,
    payFine,
  };
}
