import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const { HttpsError } = require('firebase-functions/v2/https');
const candidate = { uid: 'student', token: { email: 'student@example.test' } };
const reviewer = { uid: 'reviewer', token: {} };
const details = { name: '  Alya  ', requestedRole: 'praktikan' };
const review = { uid: candidate.uid, decision: 'approved', classId: 'SI-5B', finalRole: 'praktikan' };

// Run the actual callable handlers. Only the SDK transport/transaction is in memory.
function fixture() {
  const docs = new Map([['users/reviewer', { role: 'aslab' }], ['classes/SI-5B', { name: 'Kelas B' }]]);
  let failCommit = false;
  let tail = Promise.resolve();
  const db = { doc: path => path, runTransaction: fn => {
    const task = tail.then(async () => {
      const staged = new Map(docs);
      const result = await fn({
        get: async path => ({ exists: docs.has(path), data: () => docs.get(path) }),
        create(path, value) { assert.ok(!staged.has(path), 'create cannot overwrite a document'); staged.set(path, value); },
        update(path, fields) { assert.ok(staged.has(path)); staged.set(path, { ...staged.get(path), ...fields }); },
      });
      if (failCommit) throw new Error('simulated interrupted commit');
      docs.clear(); for (const [path, value] of staged) docs.set(path, value);
      return result;
    });
    tail = task.catch(() => {});
    return task;
  } };
  const code = ts.transpileModule(readFileSync(new URL('./registration.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const imports = {
    'firebase-functions/v2/https': { HttpsError, onCall: (...args) => args.at(-1) },
    'firebase-admin/firestore': { getFirestore: () => db, FieldValue: { serverTimestamp: () => 'server-time' } },
  };
  const exports = {};
  runInNewContext(code, { exports, require: id => { assert.ok(id in imports, id); return imports[id]; } });
  return { docs, submit: (auth = candidate, data = details) => exports.submitRegistration({ auth, data }),
    decide: (auth = reviewer, data = review) => exports.reviewRegistration({ auth, data }), failCommit: value => { failCommit = value; } };
}

test('submission uses Auth identity, is retryable and never creates an app profile', async () => {
  const f = fixture();
  await f.submit();
  const saved = f.docs.get('registrationRequests/student');
  assert.equal(saved.name, 'Alya'); assert.equal(saved.email, candidate.token.email);
  assert.equal(saved.requestedRole, 'praktikan'); assert.equal(saved.status, 'pending');
  assert.equal(saved.createdAt, 'server-time'); assert.equal(f.docs.has('users/student'), false);
  await f.submit(); assert.equal(f.docs.get('registrationRequests/student'), saved);
});

const denied = (promise, code) => assert.rejects(promise, e => e.code === code);

test('public input cannot choose Aslab, set identity, decision or class; an existing account is never replaced', async () => {
  const f = fixture();
  await denied(f.submit(null), 'unauthenticated');
  await denied(f.submit({ uid: 'blank', token: {} }), 'invalid-argument');
  await denied(f.submit({ ...candidate, uid: 'invalid/path' }), 'invalid-argument');
  for (const patch of [{ requestedRole: 'aslab' }, { name: ' ' }, { uid: 'other' }, { email: 'other@example.test' }, { status: 'approved' }, { finalRole: 'aslab' }, { classId: 'SI-5B' }]) {
    await denied(f.submit(candidate, { ...details, ...patch }), 'invalid-argument');
  }
  const original = { role: 'praktikan', classId: 'old' };
  f.docs.set('users/student', original);
  await denied(f.submit(), 'already-exists'); assert.equal(f.docs.get('users/student'), original);
  assert.equal(f.docs.has('registrationRequests/student'), false);
});

test('only a different existing Aslab can approve, using a real class for Praktikan', async () => {
  const f = fixture(); await f.submit();
  await denied(f.decide(null), 'unauthenticated');
  for (const role of [undefined, 'praktikan', 'asprak']) {
    if (role) f.docs.set('users/other', { role });
    await denied(f.decide({ uid: 'other', token: { role: 'aslab' } }), 'permission-denied');
  }
  f.docs.set('users/student', { role: 'aslab' });
  await denied(f.decide(candidate), 'permission-denied'); f.docs.delete('users/student');
  for (const patch of [{ decision: 'override' }, { requestedRole: 'aslab' }, { uid: 'nested/id' }]) {
    await denied(f.decide(reviewer, { ...review, ...patch }), 'invalid-argument');
  }
  await denied(f.decide(reviewer, { ...review, classId: 'missing' }), 'failed-precondition');
  assert.equal(f.docs.has('users/student'), false);
  await f.decide();
  const profile = f.docs.get('users/student');
  assert.deepEqual({ ...profile }, { name: 'Alya', email: candidate.token.email, role: 'praktikan', classId: 'SI-5B', createdAt: 'server-time' });
  const saved = f.docs.get('registrationRequests/student');
  assert.equal(saved.status, 'approved'); assert.equal(saved.decidedBy, 'reviewer'); assert.equal(saved.decidedAt, 'server-time');
});

test('Asprak approval assigns no class/lab; neither a provisioned user nor a malformed request can be promoted', async () => {
  const f = fixture(); await f.submit(candidate, { ...details, requestedRole: 'asprak' });
  await denied(f.decide(reviewer, { ...review, finalRole: 'asprak' }), 'invalid-argument');
  const saved = f.docs.get('registrationRequests/student');
  const confirm = { uid: 'student', decision: 'approved', finalRole: 'asprak' };
  for (const patch of [{ requestedRole: 'aslab' }, { uid: 'other' }]) {
    f.docs.set('registrationRequests/student', { ...saved, ...patch });
    await denied(f.decide(reviewer, confirm), 'failed-precondition');
    assert.equal(f.docs.has('users/student'), false);
  }
  f.docs.set('registrationRequests/student', saved);
  const seeded = { role: 'praktikan', classId: 'original' };
  f.docs.set('users/student', seeded); await denied(f.decide(reviewer, confirm), 'already-exists');
  assert.equal(f.docs.get('users/student'), seeded); f.docs.delete('users/student');
  await f.decide(reviewer, confirm);
  assert.equal(f.docs.get('users/student').role, 'asprak'); assert.equal(f.docs.get('users/student').classId, null);
});

test('rejection stays final with no profile; replay cannot reopen or reverse it', async () => {
  const f = fixture(); await f.submit();
  await denied(f.submit(candidate, { ...details, requestedRole: 'asprak' }), 'already-exists');
  await f.decide(reviewer, { uid: 'student', decision: 'rejected' });
  await denied(f.submit(), 'already-exists'); await denied(f.decide(), 'failed-precondition');
  assert.equal(f.docs.get('registrationRequests/student').status, 'rejected'); assert.equal(f.docs.has('users/student'), false);
});

test('interrupted commit leaves request pending; concurrent reviews yield exactly one decision', async () => {
  const f = fixture(); await f.submit(); f.failCommit(true);
  await assert.rejects(f.decide(), /interrupted commit/);
  assert.equal(f.docs.get('registrationRequests/student').status, 'pending'); assert.equal(f.docs.has('users/student'), false);
  f.failCommit(false);
  const results = await Promise.allSettled([f.decide(), f.decide(reviewer, { uid: 'student', decision: 'rejected' })]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal(f.docs.get('registrationRequests/student').status, 'approved'); assert.equal(f.docs.get('users/student').role, 'praktikan');
});

 test('final role may differ from requested role; class follows final role', async () => {
  for (const [requestedRole, finalRole, classId] of [['praktikan', 'asprak', null], ['asprak', 'praktikan', 'SI-5B']]) {
    const f = fixture(); await f.submit(candidate, { ...details, requestedRole });
    const payload = { uid: 'student', decision: 'approved', finalRole };
    if (classId) await denied(f.decide(reviewer, payload), 'invalid-argument');
    await f.decide(reviewer, { ...payload, ...(classId ? { classId } : {}) });
    assert.equal(f.docs.get('users/student').role, finalRole);
    assert.equal(f.docs.get('users/student').classId, classId);
    const saved = f.docs.get('registrationRequests/student');
    assert.equal(saved.requestedRole, requestedRole); assert.equal(saved.finalRole, finalRole);
  }
});
 test('approval requires a valid final role; rejection cannot assign role or class', async () => {
  const f = fixture(); await f.submit();
  for (const finalRole of [undefined, 'aslab']) {
    const payload = { ...review }; delete payload.finalRole;
    if (finalRole) payload.finalRole = finalRole;
    await denied(f.decide(reviewer, payload), 'invalid-argument');
  }
  for (const patch of [{ finalRole: 'asprak' }, { classId: 'SI-5B' }]) {
    await denied(f.decide(reviewer, { uid: 'student', decision: 'rejected', ...patch }), 'invalid-argument');
  }
  assert.equal(f.docs.has('users/student'), false);
  assert.equal(f.docs.get('registrationRequests/student').status, 'pending');
});
