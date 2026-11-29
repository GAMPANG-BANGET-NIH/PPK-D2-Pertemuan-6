import { useCallback, useEffect, useRef, useState } from 'react';

import { useNetwork } from './use-network';
import {
  createPayment,
  subscribeMyFines,
  subscribeMyPayments,
  type CreatePaymentResult,
} from '../services/pembayaran';
import type { Fine, Payment } from '../types';
import { getErrorMessage } from '../utils/errors';

export function usePembayaran(uid: string | null) {
  const { isOnline } = useNetwork();
  const [fines, setFines] = useState<Fine[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loadedFinesFor, setLoadedFinesFor] = useState<string | null>(null);
  const [loadedPaymentsFor, setLoadedPaymentsFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submittingFineId, setSubmittingFineId] = useState<string | null>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    if (!uid) return;

    const unsubFines = subscribeMyFines(
      uid,
      (items) => {
        setFines(items);
        setLoadedFinesFor(uid);
        setError(null);
      },
      (err) => {
        setError(getErrorMessage(err));
        setLoadedFinesFor(uid);
      },
    );

    const unsubPayments = subscribeMyPayments(
      uid,
      (items) => {
        setPayments(items);
        setLoadedPaymentsFor(uid);
        setError(null);
      },
      (err) => {
        setError(getErrorMessage(err));
        setLoadedPaymentsFor(uid);
      },
    );

    return () => {
      unsubFines();
      unsubPayments();
    };
  }, [uid]);

  const payFine = useCallback(
    async (fineId: string): Promise<CreatePaymentResult> => {
      if (!isOnline) {
        throw new Error('Perangkat sedang offline. Sambungkan internet untuk membayar denda.');
      }
      if (busyRef.current) {
        throw new Error('Permintaan pembayaran sedang diproses.');
      }
      busyRef.current = true;
      setSubmittingFineId(fineId);
      setError(null);
      try {
        return await createPayment(fineId);
      } catch (err) {
        const message = err instanceof Error && !('code' in err) ? err.message : getErrorMessage(err);
        setError(message);
        throw new Error(message);
      } finally {
        busyRef.current = false;
        setSubmittingFineId(null);
      }
    },
    [isOnline],
  );

  const loadingFines = Boolean(uid) && loadedFinesFor !== uid;
  const loadingPayments = Boolean(uid) && loadedPaymentsFor !== uid;

  return {
    fines: uid ? fines : [],
    payments: uid ? payments : [],
    loading: loadingFines || loadingPayments,
    loadingFines,
    loadingPayments,
    error: uid ? error : null,
    isOnline,
    submittingFineId,
    payFine,
  };
}
