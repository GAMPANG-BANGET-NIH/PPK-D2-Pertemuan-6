import type { AppUser } from '../types';
import type { RegistrationState } from '../features/auth/registration-model';

export type AuthState = { user: AppUser | null; loading: boolean; registration?: RegistrationState };
type Unsubscribe = () => void;
type SessionSource = {
  observeAuth(next: (user: { uid: string } | null) => void): Unsubscribe;
  observeProfile(uid: string, next: (user: AppUser | null) => void, onError: (message: string) => void): Unsubscribe;
  observeRegistration?(uid: string, next: (state: RegistrationState | null) => void, onError: (message: string) => void): Unsubscribe;
  signOut(): Promise<void>;
};

export function observeAuthSession(source: SessionSource, onState: (state: AuthState) => void, onError: (message: string) => void): Unsubscribe {
  let active = true;
  let revision = 0;
  let stopProfile: Unsubscribe | undefined;
  let stopRegistration: Unsubscribe | undefined;
  let watchingRegistration = false;
  const clearRegistration = () => { watchingRegistration = false; stopRegistration?.(); stopRegistration = undefined; };
  const clearProfile = () => { clearRegistration(); stopProfile?.(); stopProfile = undefined; };
  const stopAuth = source.observeAuth((identity) => {
    if (!active) return;
    const current = ++revision;
    clearProfile();
    onState({ user: null, loading: !!identity });
    if (!identity) return;
    const fail = (message: string) => {
      if (!active || current !== revision) return;
      revision++;
      clearProfile();
      onState({ user: null, loading: true });
      onError(message);
      void source.signOut().then(() => {
        if (active && revision === current + 1) onState({ user: null, loading: false });
      }, () => {
        if (active && revision === current + 1) {
          onState({ user: null, loading: false });
          onError(`${message}. Gagal keluar. Silakan coba lagi.`);
        }
      });
    };
    const unsubscribe = source.observeProfile(identity.uid, (profile) => {
      if (!active || current !== revision) return;
      if (!profile) {
        if (!source.observeRegistration) { fail('Akun belum terdaftar di sistem'); return; }
        if (watchingRegistration) return;
        watchingRegistration = true;
        onState({ user: null, loading: true });
        const listening = () => active && current === revision && watchingRegistration;
        const stop = source.observeRegistration(identity.uid, registration => {
          if (!listening()) return;
          if (!registration || registration.uid !== identity.uid) { fail('Akun belum terdaftar di sistem'); return; }
          onState({ user: null, loading: false, registration });
        }, message => { if (listening()) fail(message); });
        if (listening()) stopRegistration = stop; else stop();
        return;
      }
      clearRegistration();
      onState({ user: profile, loading: false });
    }, fail);
    if (active && current === revision) stopProfile = unsubscribe;
    else unsubscribe();
  });
  return () => {
    active = false;
    revision++;
    clearProfile();
    stopAuth();
  };
}
