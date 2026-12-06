import { collection, doc, documentId, onSnapshot, query, where } from 'firebase/firestore';

import type { AslabLaboratoriesSubscription } from '../hooks/use-aslab';
import { createDashboardSubscription, getDashboardDateRange, type DashboardSubscription } from '../hooks/use-dashboard';
import { db } from '../lib/firebase';
import { subscribeLabMembers } from './aslab';
import { subscribeCourseLaboratories, subscribeScopedLabSchedules, subscribeScopedLabSessions, type AslabLaboratorium } from './laboratorium';

export function aslabLaboratories(uid: string, onInvalidate?: () => void): AslabLaboratoriesSubscription {
  return (onData, onError) => {
    let stops: (() => void)[] = [];
    let active = true;
    let scope: string | undefined;
    const stop = onSnapshot(doc(db, 'users', uid), { includeMetadataChanges: true }, (snap) => {
      if (!active || snap.metadata.fromCache) return;
      const data = snap.data();
      const courses = data?.role === 'aslab' && Array.isArray(data.aslabCourses)
        ? [...new Set(data.aslabCourses.filter((value): value is string => typeof value === 'string' && value.length > 0))].sort()
        : [];
      const nextScope = JSON.stringify(courses);
      if (scope === nextScope) return;
      scope = nextScope;
      stops.forEach((unsubscribe) => unsubscribe());
      onInvalidate?.();
      onData([]);
      if (!active) return;
      const results = new Map<string, AslabLaboratorium[]>();
      stops = courses.map((course) => subscribeCourseLaboratories(course, (labs) => {
        if (!active || scope !== nextScope) return;
        results.set(course, labs);
        if (results.size === courses.length) onData([...results.values()].flat());
      }, (error) => { if (active && scope === nextScope) onError(error); }));
    }, onError);
    return () => {
      active = false;
      stop();
      stops.forEach((unsubscribe) => unsubscribe());
    };
  };
}

export function aslabDashboard(uid: string): DashboardSubscription {
  return (filter, onData, onError, onInvalidate) =>
    createDashboardSubscription({
      laboratories: aslabLaboratories(uid, onInvalidate),
      sessions: subscribeScopedLabSessions,
      schedules: subscribeScopedLabSchedules,
      members: (labId, onMembers, onFailure) => subscribeLabMembers(labId, 'praktikan', (members) => onMembers(members.map(({ uid }) => uid)), onFailure, true),
      fines: (labId, period, onSummary, onFailure) => {
        const { startDate, endDate } = getDashboardDateRange(period);
        const days = query(collection(db, 'laboratories', labId, 'fineDaily'),
          where(documentId(), '>=', startDate), where(documentId(), '<=', endDate));
        return onSnapshot(days, { includeMetadataChanges: true }, (snapshot) => {
          if (snapshot.metadata.fromCache) return;
          const summary = { totalAmount: 0, paidAmount: 0, pendingAmount: 0, totalCount: 0 };
          for (const item of snapshot.docs) {
            const data = item.data();
            for (const key of ['totalAmount', 'paidAmount', 'pendingAmount', 'totalCount'] as const) {
              if (!Number.isSafeInteger(data[key]) || data[key] < 0) {
                onFailure(new Error('Agregat denda tidak valid.'));
                return;
              }
              summary[key] += data[key];
            }
          }
          onSummary(summary);
        }, onFailure);
      },
    })(filter, onData, onError, onInvalidate);
}
