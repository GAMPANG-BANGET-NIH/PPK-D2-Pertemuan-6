
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import { doc, onSnapshot } from 'firebase/firestore';

import { db } from '../lib/firebase';
import { getErrorMessage } from '../utils/errors';
import { useNetwork } from './use-network';

import {
  subscribeLabMembers,
  type LabMember,
  type LabMemberRole,
} from '../services/aslab';

import {
  subscribeAslabLaboratorium,
  type AslabLaboratorium,
} from '../services/laboratorium';

type QueryState<T> = {
  data: T;
  loading: boolean;
  error: string | null;
};

type QuerySnapshot<T> = {
  key: string;
  state: QueryState<T>;
};

function resolveError(error: unknown): string {
  if (
    error &&
    typeof error === 'object' &&
    'code' in error
  ) {
    return getErrorMessage(error);
  }

  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }

  return getErrorMessage(error);
}

/**
 * Mengambil detail laboratorium secara realtime.
 */
export function useAslabLaboratorium(
  labId: string | null,
): QueryState<AslabLaboratorium | null> & { retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const queryKey = labId ? `${labId}:${attempt}` : null;
  const [snapshot, setSnapshot] = useState<
    QuerySnapshot<AslabLaboratorium | null> | null
  >(null);

  useEffect(() => {
    if (!labId || !queryKey) return;

    let active = true;

    const unsubscribe = subscribeAslabLaboratorium(
      labId,
      (lab) => {
        if (!active) return;

        setSnapshot({
          key: queryKey,
          state: {
            data: lab,
            loading: false,
            error: null,
          },
        });
      },
      (error) => {
        if (!active) return;

        setSnapshot({
          key: queryKey,
          state: {
            data: null,
            loading: false,
            error: resolveError(error),
          },
        });
      },
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [labId, queryKey]);

  const retry = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  if (!queryKey) {
    return {
      data: null,
      loading: false,
      error: null,
      retry,
    };
  }

  if (snapshot?.key === queryKey) {
    return { ...snapshot.state, retry };
  }

  return {
    data: null,
    loading: true,
    error: null,
    retry,
  };
}

/**
 * Mengambil daftar praktikan atau asprak
 * pada laboratorium secara realtime.
 */
export function useLabMembers(
  labId: string | null,
  role: LabMemberRole,
): QueryState<LabMember[]> & { retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const queryKey = labId
    ? `${labId}:${role}:${attempt}`
    : null;

  const [snapshot, setSnapshot] = useState<
    QuerySnapshot<LabMember[]> | null
  >(null);

  useEffect(() => {
    if (!labId || !queryKey) return;

    let active = true;

    const unsubscribe = subscribeLabMembers(
      labId,
      role,
      (members) => {
        if (!active) return;

        setSnapshot({
          key: queryKey,
          state: {
            data: members,
            loading: false,
            error: null,
          },
        });
      },
      (error) => {
        if (!active) return;

        setSnapshot({
          key: queryKey,
          state: {
            data: [],
            loading: false,
            error: resolveError(error),
          },
        });
      },
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [labId, role, queryKey]);

  const retry = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  if (!queryKey) {
    return {
      data: [],
      loading: false,
      error: null,
      retry,
    };
  }

  if (snapshot?.key === queryKey) {
    return { ...snapshot.state, retry };
  }

  return {
    data: [],
    loading: true,
    error: null,
    retry,
  };
}

/**
 * Menangani operasi penyimpanan Aslab
 * dengan pemeriksaan koneksi internet.
 */
export function useAslabMutation() {
  const { isOnline } = useNetwork();

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const busyRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const execute = useCallback(
    async <T,>(
      operation: () => Promise<T>,
    ): Promise<T> => {
      if (busyRef.current) {
        throw new Error(
          'Operasi sebelumnya masih berlangsung.',
        );
      }

      if (!isOnline) {
        const message =
          'Tidak ada koneksi internet. Periksa jaringan Anda.';

        if (mountedRef.current) setError(message);
        throw new Error(message);
      }

      busyRef.current = true;
      if (mountedRef.current) {
        setSaving(true);
        setError(null);
      }

      try {
        return await operation();
      } catch (err) {
        if (mountedRef.current) setError(resolveError(err));
        throw err;
      } finally {
        busyRef.current = false;
        if (mountedRef.current) setSaving(false);
      }
    },
    [isOnline],
  );

  const clearError = useCallback(() => {
    if (mountedRef.current) setError(null);
  }, []);

  return {
    isOnline,
    saving,
    error,
    execute,
    clearError,
  };
}

export type AslabLaboratoriesSubscription = (
  onData: (laboratories: AslabLaboratorium[]) => void,
  onError: (error: unknown) => void,
) => () => void;

type LaboratoriesSnapshot = {
  source: AslabLaboratoriesSubscription;
  scopeKey: string;
  state: QueryState<AslabLaboratorium[]>;
};

/**
 * Mengambil daftar laboratorium dari sumber
 * data yang telah dibatasi sesuai akses Aslab.
 */
export function useAslabLaboratories(
  subscribe: AslabLaboratoriesSubscription | null,
  scopeKey: string | null,
) {
  const [snapshot, setSnapshot] =
    useState<LaboratoriesSnapshot | null>(null);

  const [subscriptionIdentity, setSubscriptionIdentity] =
    useState({
      subscribe,
      scopeKey,
    });

  if (
    subscriptionIdentity.subscribe !== subscribe ||
    subscriptionIdentity.scopeKey !== scopeKey
  ) {
    setSubscriptionIdentity({
      subscribe,
      scopeKey,
    });

    setSnapshot(null);
  }

  useEffect(() => {
    if (!subscribe || !scopeKey) return;

    let active = true;
    let unsubscribe: (() => void) | undefined;

    function publish(
      state: QueryState<AslabLaboratorium[]>,
    ) {
      if (!active || !subscribe || !scopeKey) return;

      setSnapshot({
        source: subscribe,
        scopeKey,
        state,
      });
    }

    try {
      unsubscribe = subscribe(
        (laboratories) => {
          const unique = Array.from(
            new Map(
              laboratories.map((lab) => [lab.id, lab]),
            ).values(),
          );

          unique.sort((a, b) =>
            a.name.localeCompare(b.name, 'id'),
          );

          publish({
            data: unique,
            loading: false,
            error: null,
          });
        },
        (error) => {
          publish({
            data: [],
            loading: false,
            error: resolveError(error),
          });
        },
      );
    } catch (error) {
      publish({
        data: [],
        loading: false,
        error: resolveError(error),
      });
    }

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [subscribe, scopeKey]);

  const available =
    subscribe !== null && Boolean(scopeKey);

  const state: QueryState<AslabLaboratorium[]> =
    available &&
    snapshot?.source === subscribe &&
    snapshot.scopeKey === scopeKey
      ? snapshot.state
      : {
          data: [],
          loading: available,
          error: null,
        };

  return {
    ...state,
    available,
    isEmpty:
      available &&
      !state.loading &&
      !state.error &&
      state.data.length === 0,
  };
}

/**
 * Mengambil assignment mata kuliah Aslab secara realtime.
 *
 * Sumber data:
 * users/{uid}.aslabCourses
 *
 * Assignment tidak diturunkan dari daftar laboratorium,
 * karena mata kuliah yang ditugaskan kepada Aslab
 * belum tentu memiliki laboratorium.
 *
 * Data cache tidak digunakan untuk menentukan scope.
 */
export function useAslabCourses(
  uid: string | null,
): QueryState<string[]> {
  const [snapshot, setSnapshot] = useState<
    QuerySnapshot<string[]> | null
  >(null);

  const [currentUid, setCurrentUid] = useState(uid);

  // Mencegah penggunaan assignment akun sebelumnya.
  if (currentUid !== uid) {
    setCurrentUid(uid);
    setSnapshot(null);
  }

  useEffect(() => {
    if (!uid) return;

    let active = true;
    let unsubscribe: (() => void) | undefined;

    function publish(state: QueryState<string[]>) {
      if (!active || !uid) return;

      setSnapshot({
        key: uid,
        state,
      });
    }

    function publishError(error: unknown) {
      publish({
        data: [],
        loading: false,
        error: resolveError(error),
      });
    }

    try {
      unsubscribe = onSnapshot(
        doc(db, 'users', uid),
        { includeMetadataChanges: true },

        (snap) => {
          if (!active) return;

          // Tunggu assignment yang dikonfirmasi server.
          if (
            snap.metadata.fromCache ||
            snap.metadata.hasPendingWrites
          ) {
            publish({
              data: [],
              loading: true,
              error: null,
            });

            return;
          }

          const data = snap.data();

          // Pastikan profil tersedia dan role masih Aslab.
          if (!snap.exists() || data?.role !== 'aslab') {
            publish({
              data: [],
              loading: false,
              error: 'Akses Aslab tidak tersedia.',
            });

            return;
          }

          // Pertahankan string assignment persis seperti
          // yang digunakan oleh Firestore Security Rules.
          const courses = Array.isArray(data.aslabCourses)
            ? [
                ...new Set(
                  data.aslabCourses.filter(
                    (value): value is string =>
                      typeof value === 'string' &&
                      value.length > 0,
                  ),
                ),
              ].sort()
            : [];

          publish({
            data: courses,
            loading: false,
            error: null,
          });
        },

        publishError,
      );
    } catch (error) {
      publishError(error);
    }

    // Hentikan listener saat akun berubah
    // atau halaman tidak lagi digunakan.
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [uid]);

  if (!uid) {
    return {
      data: [],
      loading: false,
      error: null,
    };
  }

  if (snapshot?.key === uid) {
    return snapshot.state;
  }

  return {
    data: [],
    loading: true,
    error: null,
  };
}
