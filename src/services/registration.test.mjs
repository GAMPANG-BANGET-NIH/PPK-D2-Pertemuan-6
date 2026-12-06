import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as model from '../features/auth/registration-model.ts';

function setup() {
  const storage = new Map(), calls = [], watches = [];
  const identity = { uid: 'a', email: 'a@example.test' }, auth = { currentUser: null };
  let failCreate, failSubmit;
  const imports = {
    '@react-native-async-storage/async-storage': { getItem: async k => storage.get(k) ?? null, setItem: async (k,v) => storage.set(k,v), removeItem: async k => storage.delete(k) },
    'firebase/auth': { createUserWithEmailAndPassword: async (instance, email, password) => {
      assert.equal(instance, auth); calls.push({ email, password }); if (failCreate) throw failCreate;
      auth.currentUser = identity; return { user: identity };
    } },
    'firebase/firestore': { doc: (_db, ...path) => path.join('/'), collection: (_db, name) => name,
      query: (...args) => args, where: (...args) => args,
      onSnapshot: (ref, ...args) => { const sub = { ref, next: args.at(-2), stop: false }; watches.push(sub); return () => { sub.stop = true; }; } },
    'firebase/functions': { httpsCallable: (_functions, name) => async data => {
      calls.push({ name, data: { ...data } }); if (failSubmit) throw { code: 'functions/unavailable' }; return { data: {} };
    } },
    '../lib/firebase': { auth, db: {}, functions: {} }, '../features/auth/registration-model': model,
  };
  const exports = {};
  const { outputText } = ts.transpileModule(readFileSync(new URL('./registration.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  runInNewContext(outputText, { exports, require: id => { assert.ok(id in imports, id); return imports[id]; } });
  const emit = async (data, fromCache = false) => {
    await watches.at(-1).next({ exists: () => !!data, data: () => data, metadata: { fromCache, hasPendingWrites: false } });
    await new Promise(resolve => setImmediate(resolve));
  };
  return { api: exports, auth, storage, calls, watches, emit, identity, failCreate: v => { failCreate = v; }, failSubmit: v => { failSubmit = v; } };
}
const pending = { uid: 'a', email: 'a@example.test', name: 'Alya', requestedRole: 'asprak', status: 'pending' };

test('Auth creation is separate from retryable request; no password in draft storage or callable payload', async () => {
  const h = setup(); await h.api.createRegistrationAccount(' a@example.test ', ' password ');
  const states = [], stop = h.api.observeRegistration('a', state => states.push(state), assert.fail);
  await h.emit(null, true); assert.equal(states.length, 0);
  await h.emit(null); assert.equal(states.at(-1).status, 'draft'); assert.ok(h.storage.size > 0);
  assert.ok(!JSON.stringify([...h.storage]).includes('password'));
  h.failSubmit(true); await assert.rejects(h.api.sendRegistration('a', 'Alya', 'asprak')); h.failSubmit(false);
  await h.api.sendRegistration('a', 'Alya', 'asprak');
  assert.equal(h.calls.filter(c => 'password' in c).length, 1);
  assert.deepEqual(h.calls.at(-1), { name: 'submitRegistration', data: { name: 'Alya', requestedRole: 'asprak' } });
  await h.emit(pending); assert.equal(states.at(-1).status, 'pending');
  assert.equal(h.storage.size, 0); stop(); assert.equal(h.watches[0].stop, true);
});

test('failed signup never signs into an existing account; recovery is explicit and email-bound', async () => {
  const h = setup(); h.failCreate({ code: 'auth/email-already-in-use' });
  await assert.rejects(h.api.createRegistrationAccount('a@example.test', 'secret-input')); assert.equal(h.auth.currentUser, null);
  h.auth.currentUser = h.identity; const states = [];
  const stop = h.api.observeRegistration('a', s => states.push(s), assert.fail);
  await h.emit(null); assert.equal(states.at(-1), null);
  await h.api.prepareRegistration('other@example.test'); await h.emit(null); assert.equal(states.at(-1), null);
  await h.api.prepareRegistration('a@example.test'); await h.emit(null); assert.equal(states.at(-1).status, 'draft'); stop();
});

test('stale client session cannot submit or review; review sends only target, decision, final role and optional class', async () => {
  const h = setup(); h.auth.currentUser = { uid: 'reviewer' };
  await assert.rejects(h.api.sendRegistration('a', 'Alya', 'praktikan'));
  await assert.rejects(h.api.decideRegistration('old-reviewer', 'a', 'approved', '5B', 'praktikan'));
  await assert.rejects(h.api.decideRegistration('reviewer', 'reviewer', 'approved', '5B', 'praktikan'));
  await assert.rejects(h.api.createRegistrationAccount('a@example.test', 'unused'));
  assert.deepEqual(h.calls, []); await h.api.decideRegistration('reviewer', 'a', 'approved', '5B', 'praktikan');
  assert.deepEqual(h.calls.at(-1), { name: 'reviewRegistration', data: { uid: 'a', decision: 'approved', classId: '5B', finalRole: 'praktikan' } });
});
