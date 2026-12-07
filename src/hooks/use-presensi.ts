import { useCallback, useEffect, useState } from 'react';

import type { AttendanceWithSession } from '../services/presensi';
import {
  subscribeMyAttendance,
  subscribeMySchedules,
  subscribeMySessions,
} from '../services/presensi';
import type { AppUser, Schedule, Session } from '../types';
import { getErrorMessage } from '../utils/errors';

function toFriendlyError(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'code' in err && typeof err.code === 'string') {
    return getErrorMessage(err);
  }
  return err instanceof Error ? err.message : fallback;
}

type PresensiState = {
  key: string | null;
  sessions: Session[];
  schedules: Schedule[];
  attendance: AttendanceWithSession[];
  loadedCount: number;
  error: string | null;
};

export function usePresensi(user: AppUser | null) {
  const [attempt, setAttempt] = useState(0);
  const uid = user?.uid ?? null;
  const classId = user?.classId ?? null;
  const subscriptionKey = uid && classId ? `${uid}:${classId}:${attempt}` : null;

  const [state, setState] = useState<PresensiState>({
    key: null,
    sessions: [],
    schedules: [],
    attendance: [],
    loadedCount: 0,
    error: null,
  });

  useEffect(() => {
    if (!uid || !classId || !subscriptionKey) return;
    let active = true;
    const loaded = new Set<string>();
    const errors = new Map<string, string>();

    const currentError = () => errors.values().next().value ?? null;

    const update = (patch: (prev: PresensiState) => Partial<PresensiState>) => {
      if (!active) return;
      setState((prev) => {
        const base: PresensiState =
          prev.key === subscriptionKey
            ? prev
            : {
                key: subscriptionKey,
                sessions: [],
                schedules: [],
                attendance: [],
                loadedCount: 0,
                error: null,
              };
        return { ...base, ...patch(base) };
      });
    };

    const onError = (source: string) => (err: Error) => {
      console.error('[usePresensi error]', err);
      loaded.add(source);
      errors.set(source, toFriendlyError(err, 'Gagal memuat data praktikum.'));
      update(() => ({
        error: currentError(),
        loadedCount: loaded.size,
      }));
    };

    const unsubscribeSessions = subscribeMySessions(
      classId,
      (data) => {
        loaded.add('sessions');
        errors.delete('sessions');
        update(() => ({ sessions: data, loadedCount: loaded.size, error: currentError() }));
      },
      onError('sessions'),
    );

    const unsubscribeSchedules = subscribeMySchedules(
      classId,
      (data) => {
        loaded.add('schedules');
        errors.delete('schedules');
        update(() => ({ schedules: data, loadedCount: loaded.size, error: currentError() }));
      },
      onError('schedules'),
    );

    const unsubscribeAttendance = subscribeMyAttendance(
      uid,
      (data) => {
        loaded.add('attendance');
        errors.delete('attendance');
        update(() => ({ attendance: data, loadedCount: loaded.size, error: currentError() }));
      },
      onError('attendance'),
    );

    return () => {
      active = false;
      unsubscribeSessions();
      unsubscribeSchedules();
      unsubscribeAttendance();
    };
  }, [uid, classId, subscriptionKey]);

  const retry = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  const isCurrent = subscriptionKey !== null && state.key === subscriptionKey;
  const sessions = isCurrent ? state.sessions : [];
  const schedules = isCurrent ? state.schedules : [];
  const attendance = isCurrent ? state.attendance : [];
  const loading = subscriptionKey !== null && (!isCurrent || state.loadedCount < 3);
  const error = isCurrent ? state.error : null;

  return {
    sessions,
    schedules,
    attendance,
    loading,
    error,
    retry,
  };
}
