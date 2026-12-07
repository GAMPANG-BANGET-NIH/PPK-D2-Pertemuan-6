import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { submitPermission, subscribeMyPermissions, type PermissionRequest } from '../services/izin';
import type { AppUser, Session } from '../types';
import { getErrorMessage } from '../utils/errors';
import { useNetwork } from './use-network';

function toFriendlyError(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'code' in err && typeof err.code === 'string') {
    return getErrorMessage(err);
  }
  return err instanceof Error ? err.message : fallback;
}

export function useIzin(user: AppUser | null, session: Session | null) {
  const { isOnline } = useNetwork();
  const [attempt, setAttempt] = useState(0);
  const uid = user?.uid ?? null;
  const subKey = uid ? `${uid}:${attempt}` : null;
  const [live, setLive] = useState<{
    key: string | null;
    permissions: PermissionRequest[];
    error: string | null;
    loaded: boolean;
  }>({ key: null, permissions: [], error: null, loaded: false });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!uid || !subKey) return;
    let active = true;
    const unsubscribe = subscribeMyPermissions(
      uid,
      (data) => {
        if (active) setLive({ key: subKey, permissions: data, error: null, loaded: true });
      },
      (err) => {
        console.error('[useIzin error]', err);
        if (active) {
          setLive((prev) => ({
            key: subKey,
            permissions: prev.key === subKey ? prev.permissions : [],
            error: toFriendlyError(err, 'Gagal memuat data izin.'),
            loaded: true,
          }));
        }
      }
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, [uid, subKey]);

  const retry = useCallback(() => {
    setSubmitError(null);
    setAttempt((n) => n + 1);
  }, []);

  const isCurrent = subKey !== null && live.key === subKey;
  const permissions = useMemo(
    () => (isCurrent ? live.permissions : []),
    [isCurrent, live.permissions]
  );
  const loading = subKey !== null && (!isCurrent || !live.loaded);
  const loadError = isCurrent ? live.error : null;
  const error = submitError ?? loadError;

  const permission = useMemo(
    () => permissions.find((item) => item.sessionId === session?.id) ?? null,
    [permissions, session?.id]
  );

  async function requestPermission(reason: string): Promise<boolean> {
    if (!user || !session) {
      setSubmitError('Pilih sesi dan login terlebih dahulu.');
      return false;
    }
    if (!isOnline) {
      setSubmitError('Perangkat sedang offline. Pengajuan izin membutuhkan koneksi internet.');
      return false;
    }
    if (submittingRef.current) return false;
    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await submitPermission(user, session, reason);
      return true;
    } catch (err) {
      if (mountedRef.current) {
        setSubmitError(toFriendlyError(err, 'Gagal mengajukan izin.'));
      }
      return false;
    } finally {
      submittingRef.current = false;
      if (mountedRef.current) {
        setSubmitting(false);
      }
    }
  }

  return {
    permission,
    permissions,
    loading,
    submitting,
    isOnline,
    error,
    loadError,
    retry,
    requestPermission,
  };
}
