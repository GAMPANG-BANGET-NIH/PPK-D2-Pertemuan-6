import assert from 'node:assert/strict';
import { test } from 'node:test';
import { observeAuthSession } from './auth-session.ts';

function session() {
  const requests = [], profiles = [], states = [], errors = [];
  let identify, logouts = 0;
  const watch = listeners => (uid, next, fail) => {
    const item = { uid, next, fail, stopped: false }; listeners.push(item); return () => { item.stopped = true; };
  };
  const stop = observeAuthSession({ observeAuth: next => { identify = next; return () => {}; },
    observeProfile: watch(profiles), observeRegistration: watch(requests), signOut: async () => { logouts++; },
  }, v => states.push(v), msg => errors.push(msg));
  return { identify, requests, profiles, states, errors, stop, get logouts() { return logouts; } };
}
const profile = { uid: 'a', name: 'Alya', email: 'a@example.test', role: 'asprak', classId: null };

test('legacy profiles never need a registration read', () => {
  const h = session(); h.identify({ uid: 'a' }); h.profiles[0].next(profile);
  assert.equal(h.requests.length, 0); assert.deepEqual(h.states.at(-1), { user: profile, loading: false }); h.stop();
});

test('draft, pending, rejected and approved request snapshots alone do not grant role access', () => {
  const h = session(); h.identify({ uid: 'a' }); h.profiles[0].next(null); h.profiles[0].next(null);
  assert.equal(h.requests.length, 1);
  for (const status of ['draft', 'pending', 'rejected', 'approved']) {
    h.requests[0].next({ uid: 'a', email: profile.email, status });
    assert.equal(h.states.at(-1).user, null); assert.equal(h.states.at(-1).registration.status, status);
    assert.equal(h.logouts, 0);
  }
  h.profiles[0].next(profile); assert.equal(h.requests[0].stopped, true);
  h.requests[0].next(null); h.requests[0].fail('stale');
  assert.deepEqual(h.states.at(-1), { user: profile, loading: false }); assert.equal(h.logouts, 0); h.stop();
});

test('account switch detaches both listeners; unrelated account without request follows original missing-profile logout', async () => {
  const h = session(); h.identify({ uid: 'a' }); h.profiles[0].next(null);
  h.identify({ uid: 'b' }); assert.equal(h.requests[0]?.stopped, true);
  h.requests[0].next({ uid: 'a', status: 'pending' }); h.profiles[0].next(profile);
  assert.deepEqual(h.states.at(-1), { user: null, loading: true }); h.profiles[1].next(null);
  h.requests[1].next(null); await Promise.resolve();
  assert.equal(h.logouts, 1); assert.equal(h.errors.at(-1), 'Akun belum terdaftar di sistem');
  assert.deepEqual(h.states.at(-1), { user: null, loading: false }); h.stop();
});
