import { doc, onSnapshot, type Unsubscribe } from 'firebase/firestore';

import { db } from '../lib/firebase';

export type FineAggregateSummary = {
  totalAmount: number;
  paidAmount: number;
  pendingAmount: number;
  failedAmount: number;
  canceledAmount: number;
  totalCount: number;
  paidCount: number;
  pendingCount: number;
  failedCount: number;
  canceledCount: number;
};

const EMPTY_SUMMARY: FineAggregateSummary = {
  totalAmount: 0,
  paidAmount: 0,
  pendingAmount: 0,
  failedAmount: 0,
  canceledAmount: 0,
  totalCount: 0,
  paidCount: 0,
  pendingCount: 0,
  failedCount: 0,
  canceledCount: 0,
};

function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

/**
 * Sumber agregat denda tanpa UID, nama mahasiswa, atau detail transaksi personal
 * untuk peran Aslab (`aggregates/fines`).
 */
export function subscribeFineAggregate(
  cb: (summary: FineAggregateSummary) => void,
  onError: (error: unknown) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, 'aggregates', 'fines'),
    (snap) => {
      if (!snap.exists()) {
        cb(EMPTY_SUMMARY);
        return;
      }
      const d = snap.data();
      cb({
        totalAmount: num(d.totalAmount),
        paidAmount: num(d.paidAmount),
        pendingAmount: num(d.pendingAmount),
        failedAmount: num(d.failedAmount),
        canceledAmount: num(d.canceledAmount),
        totalCount: num(d.totalCount),
        paidCount: num(d.paidCount),
        pendingCount: num(d.pendingCount),
        failedCount: num(d.failedCount),
        canceledCount: num(d.canceledCount),
      });
    },
    onError,
  );
}
