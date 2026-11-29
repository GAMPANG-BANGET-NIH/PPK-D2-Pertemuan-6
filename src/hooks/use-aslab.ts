
import {
    useCallback,
    useEffect,
    useRef,
    useState,
} from 'react';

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
): QueryState<AslabLaboratorium | null> {
  const [snapshot, setSnapshot] = useState<
    QuerySnapshot<AslabLaboratorium | null> | null
  >(null);

  useEffect(() => {
    if (!labId) return;

    let active = true;

    const unsubscribe = subscribeAslabLaboratorium(
      labId,
      (lab) => {
        if (!active) return;

        setSnapshot({
          key: labId,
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
          key: labId,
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
  }, [labId]);

  if (!labId) {
    return {
      data: null,
      loading: false,
      error: null,
    };
  }

  if (snapshot?.key === labId) {
    return snapshot.state;
  }

  return {
    data: null,
    loading: true,
    error: null,
  };
}

/**
 * Mengambil daftar praktikan atau asprak
 * pada laboratorium secara realtime.
 */
export function useLabMembers(
  labId: string | null,
  role: LabMemberRole,
): QueryState<LabMember[]> {
  const queryKey = labId
    ? `${labId}:${role}`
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

  if (!queryKey) {
    return {
      data: [],
      loading: false,
      error: null,
    };
  }

  if (snapshot?.key === queryKey) {
    return snapshot.state;
  }

  return {
    data: [],
    loading: true,
    error: null,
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

        setError(message);
        throw new Error(message);
      }

      busyRef.current = true;
      setSaving(true);
      setError(null);

      try {
        return await operation();
      } catch (err) {
        setError(resolveError(err));
        throw err;
      } finally {
        busyRef.current = false;
        setSaving(false);
      }
    },
    [isOnline],
  );

  const clearError = useCallback(() => {
    setError(null);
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