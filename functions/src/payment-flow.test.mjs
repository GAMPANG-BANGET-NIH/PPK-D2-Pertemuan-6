import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import ts from 'typescript';
import * as midtrans from './midtrans.ts';

// Exercise the exported handlers with serial, atomic in-memory transactions and
// injected GET/POST transport. Neither Admin SDK nor a payment endpoint is used.
const require = createRequire(import.meta.url);
const { Timestamp, FieldValue } = require('firebase-admin/firestore');
const { HttpsError } = require('firebase-functions/v2/https');
const source = ts.transpileModule(readFileSync(new URL('./index.ts', import.meta.url), 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText;
const secret = 'SB-Mid-server-' + 'fixture';
function fixture() {
  const fineId = 'session_student', finePath = `fines/${fineId}`;
  const rows = new Map([[finePath, { uid: 'student', amount: 20000, status: 'pending', sessionTitle: 'Lab' }]]);
  const ref = (path) => ({ path, get: async () => snap(rows.get(path)) });
  const snap = (data) => ({ exists: !!data, data: () => data, get: (key) => data?.[key] });
  let queue = Promise.resolve();
  const db = { collection: (col) => ({ doc: (id) => ref(`${col}/${id}`) }), runTransaction: (fn) => {
    const task = queue.then(async () => {
      const changes = new Map(rows);
      const write = (r, v) => changes.set(r.path, v);
      const result = await fn({ get: async (r) => snap(changes.get(r.path)), set: write,
        create(r, v) { assert.ok(!changes.has(r.path)); write(r, v); },
        update(r, v) { assert.ok(changes.has(r.path)); write(r, { ...changes.get(r.path), ...v }); } });
      for (const [path, value] of changes) rows.set(path, value);
      return result;
    });
    queue = task.catch(() => {});
    return task;
  } };
  const control = { key: secret, posts: [], gets: [], pushes: [], status: 'settlement', amount: '20000.00', failPost: false, failGet: false };
  const transport = async (url, init) => {
    if (init.method === 'POST') {
      const { transaction_details } = JSON.parse(init.body);
      control.posts.push(transaction_details);
      if (control.failPost) throw Error('network unavailable');
      await control.onPost?.();
      const token = transaction_details.order_id.slice(4);
      return Response.json({ token, redirect_url: `https://app.sandbox.midtrans.com/snap/v4/redirection/${token}` }, { status: 201 });
    }
    control.gets.push(url);
    if (control.failGet) throw Error('network unavailable');
    if (control.failGetCode) return Response.json({}, { status: control.failGetCode });
    if (control.status === '404') return Response.json({ status_code: '404' }, { status: 404 });
    return Response.json({ order_id: url.split('/').at(-2), transaction_status: control.status, transaction_id: 'attempt',
      gross_amount: control.amount, payment_type: 'qris', status_code: '200', currency: 'IDR', ...control.times });
  };
  const register = (opts, handler) => Object.assign(handler ?? opts, { opts });
  const mods = {
    'firebase-admin/app': { initializeApp() {} }, 'firebase-admin/firestore': { getFirestore: () => db, Timestamp, FieldValue },
    'firebase-functions/v2': { setGlobalOptions() {} }, 'firebase-functions/v2/https': { HttpsError, onCall: register, onRequest: register },
    'firebase-functions/v2/firestore': new Proxy({}, { get: () => register }),
    'firebase-functions/params': { defineSecret: name => ({ name, value: () => control.key }) },
    './attendance': { refreshLabFineDay: async () => {} }, './helpers': { buildPushMessage: (type) => ({ type }) },
    './notifications': { sendUserPush: async (_, uid, msg, key) => { control.pushes.push({ uid, type: msg.type, key }); } },
    './registration': {}, './midtrans': midtrans, 'node:crypto': require('node:crypto'),
  };
  const handlers = {};
  new Function('exports', 'require', 'fetch', source)(handlers, (id) => { assert.ok(id in mods, id); return mods[id]; }, transport);
  const call = (name, uid, data) => handlers[name]({ auth: uid ? { uid } : null, data });
  return { ...handlers, rows, control, fine: () => rows.get(finePath),
    pay: (uid = 'student', data = { fineId }) => call('createPayment', uid, data),
    check: (uid = 'student') => call('checkPaymentStatus', uid, { fineId }),
    async notice(orderId, fields = {}, method = 'POST') {
      const gross = '20000.00';
      const body = { order_id: orderId, gross_amount: gross, status_code: '200', transaction_status: 'settlement',
        signature_key: createHash('sha512').update(`${orderId}200${gross}${secret}`).digest('hex'), ...fields };
      let code;
      await handlers.midtransPaymentWebhook({ method, body }, { status(n) { code = n; return this; }, json() {} });
      return code;
    },
  };
}

const hasCode = code => err => err.code === code;
test('payment endpoints bind only Server Key; ownership, configuration, IDs and server price gate checkout', async () => {
  const f = fixture();
  for (const name of ['createPayment', 'checkPaymentStatus', 'midtransPaymentWebhook']) {
    assert.deepEqual(f[name].opts.secrets.map(s => s.name), ['MIDTRANS_SERVER_KEY']);
  }
  await assert.rejects(f.pay(null), hasCode('unauthenticated'));
  await assert.rejects(f.pay('other'), hasCode('permission-denied'));
  await assert.rejects(f.check('other'), hasCode('permission-denied'));
  await assert.rejects(f.pay('student', { fineId: 'x/y' }), hasCode('invalid-argument'));
  f.control.key = ''; await assert.rejects(f.pay(), err => err.details.reason === 'midtrans-sandbox-not-configured');
  assert.equal(f.rows.size, 1); f.control.key = secret;
  f.fine().amount = 12.5; await assert.rejects(f.pay(), hasCode('failed-precondition')); f.fine().amount = 20000;
  for (const status of ['paid', 'dibatalkan']) { f.fine().status = status; await assert.rejects(f.pay(), hasCode('failed-precondition')); }
  f.fine().status = 'pending';
  assert.equal(f.control.posts.length, 0);
  const [first, second] = await Promise.all([f.pay('student', { fineId: 'session_student', amount: 1, uid: 'other' }), f.pay()]);
  assert.deepEqual(first, second); assert.equal(f.control.posts.length, 1); assert.equal(f.control.posts[0].gross_amount, 20000);
  assert.equal(f.rows.get(`payments/${f.fine().activeOrderId}`).status, 'pending');
});

test('signed notification uses GET status, not return/body; duplicate and stale callbacks notify owner once', async () => {
  const f = fixture(); await f.pay(); const id = f.fine().activeOrderId;
  assert.equal(await f.notice(id, {}, 'GET'), 405);
  assert.equal(await f.notice(id, { signature_key: '' }), 403);
  assert.equal(f.control.gets.length, 0);
  f.control.status = 'pending'; assert.equal(await f.notice(id), 200); assert.equal(f.fine().status, 'pending');
  f.control.status = 'settlement'; f.control.amount = '19999.99'; assert.notEqual(await f.notice(id), 200);
  assert.equal(f.fine().status, 'pending');
  f.control.amount = '20000.00'; await Promise.all([f.notice(id), f.check()]);
  assert.equal(f.fine().status, 'paid'); assert.equal(f.rows.get(`payments/${id}`).status, 'success');
  for (const status of ['settlement', 'expire', 'pending']) { f.control.status = status; assert.equal(await f.notice(id), 200); }
  assert.deepEqual(f.control.pushes.map(p => [p.uid, p.type]), [['student', 'payment.success']]);
});

test('local expiry never finalizes an order; only the verified provider answer does', async () => {
  const f = fixture();
  await f.pay();
  const id = f.fine().activeOrderId;
  const order = f.rows.get(`payments/${id}`);
  f.control.status = 'pending';
  assert.deepEqual(await f.check(), { status: 'pending' });
  order.expiresAt = Timestamp.fromMillis(1);
  for (const providerStatus of ['pending', '404']) {
    f.control.status = providerStatus;
    await assert.rejects(f.pay(), hasCode('failed-precondition'));
    assert.deepEqual(await f.check(), { status: 'pending' });
    assert.equal(f.rows.get(`payments/${id}`).status, 'pending');
    assert.equal(f.fine().activeOrderId, id);
  }
  assert.equal(f.control.posts.length, 1);
  assert.deepEqual(f.control.pushes, []);
  // A verified terminal answer is the only thing that finalizes an expired order.
  f.control.status = 'expire';
  assert.deepEqual(await f.check(), { status: 'failed' });
  assert.equal(f.rows.get(`payments/${id}`).status, 'failed');
  assert.equal(f.fine().activeOrderId, null);
  assert.deepEqual(f.control.pushes.map(p => p.type), ['payment.failed']);
});

test('checkPaymentStatus recovers a lost webhook from GET status and notifies the owner exactly once', async () => {
  const f = fixture(); await f.pay(); const id = f.fine().activeOrderId;
  f.control.status = 'pending';
  assert.deepEqual(await f.check(), { status: 'pending' });
  assert.equal(f.control.gets.at(-1), `https://api.sandbox.midtrans.com/v2/${id}/status`);
  // Local expiry never overrides a verified settlement.
  f.rows.get(`payments/${id}`).expiresAt = Timestamp.fromMillis(1);
  f.control.status = 'settlement';
  assert.deepEqual(await f.check(), { status: 'paid' });
  assert.equal(f.rows.get(`payments/${id}`).status, 'success');
  // A webhook that arrives afterwards is a no-op: one transaction, one deliveryKey.
  assert.equal(await f.notice(id), 200);
  assert.deepEqual(await f.check(), { status: 'paid' });
  assert.deepEqual(f.control.pushes.map(p => [p.uid, p.type, p.key]), [['student', 'payment.success', `payment_payment.success_${id}`]]);
});

test('a fine marked failed still settles once Midtrans verifies settlement', async () => {
  const f = fixture(); await f.pay(); const id = f.fine().activeOrderId;
  Object.assign(f.fine(), { status: 'failed' }); // Local attempt bookkeeping, provider later confirms payment.
  f.control.status = 'settlement';
  assert.deepEqual(await f.check(), { status: 'paid' });
  assert.equal(f.rows.get(`payments/${id}`).status, 'success');
  assert.equal(f.fine().activeOrderId, null);
});

test('offline or mismatched provider answers fall back to the stored status without failing the client', async () => {
  const f = fixture(); await f.pay(); const id = f.fine().activeOrderId;
  const stored = { status: 'pending' };
  f.control.status = 'settlement';
  f.control.failGet = true; assert.deepEqual(await f.check(), stored);
  f.control.failGet = false; f.control.amount = '19999.00'; assert.deepEqual(await f.check(), stored);
  f.control.amount = '20000.00';
  for (const code of [500, 503]) {
    f.control.failGetCode = code;
    assert.deepEqual(await f.check(), stored);
  }
  f.control.failGetCode = 0;
  assert.equal(f.rows.get(`payments/${id}`).status, 'pending');
  assert.equal(f.fine().activeOrderId, id);
  assert.deepEqual(f.control.pushes, []);
  // Unconfigured secret means no network call at all.
  const calls = f.control.gets.length; f.control.key = '';
  assert.deepEqual(await f.check(), stored); assert.equal(f.control.gets.length, calls);
  f.control.key = secret;
});

test('webhook alone settles the order and notifies only its owner once', async () => {
  const f = fixture();
  await f.pay();
  const id = f.fine().activeOrderId;
  assert.deepEqual(await Promise.all([f.notice(id), f.notice(id)]), [200, 200]);
  assert.equal(f.fine().status, 'paid');
  assert.equal(f.rows.get(`payments/${id}`).status, 'success');
  assert.deepEqual(f.control.pushes.map(p => [p.uid, p.type]), [['student', 'payment.success']]);
});

test('verified settlement date is distinct from order initiation and ignores the notice timestamp', async () => {
  const f = fixture(); await f.pay(); const id = f.fine().activeOrderId;
  f.control.times = { transaction_time: '2026-10-14 23:58:00', settlement_time: '2026-10-15 00:01:00' };
  assert.equal(await f.notice(id, { settlement_time: '2026-10-13 00:00:00' }), 200);
  const payment = f.rows.get(`payments/${id}`);
  assert.equal(payment.status, 'success');
  assert.equal(payment.paidAt?.toDate().toISOString(), '2026-10-14T17:01:00.000Z');
  assert.equal(payment.transactionTime?.toDate().toISOString(), '2026-10-14T16:58:00.000Z');
});

test('verified success without a valid settlement date does not invent a payment time', async () => {
  const f = fixture(); await f.pay(); const id = f.fine().activeOrderId;
  f.control.times = { transaction_time: '2026-02-30 12:00:00', settlement_time: '0001-01-01 00:00:00' };
  assert.equal(await f.notice(id), 200);
  const payment = f.rows.get(`payments/${id}`);
  assert.equal(payment.status, 'success');
  assert.equal(payment.transactionTime, null);
  assert.equal(payment.paidAt, null);
});

test('verified card capture publishes its transaction date without waiting for settlement', async () => {
  const f = fixture(); await f.pay(); const id = f.fine().activeOrderId;
  f.control.status = 'capture';
  f.control.times = { payment_type: 'credit_card', fraud_status: 'accept', transaction_time: '2026-10-14 23:58:00' };
  assert.equal(await f.notice(id), 200);
  assert.equal(f.rows.get(`payments/${id}`).status, 'success');
  const capturedAt = '2026-10-14T16:58:00.000Z';
  assert.equal(f.rows.get(`payments/${id}`).paidAt?.toDate().toISOString(), capturedAt);
  f.control.status = 'settlement';
  f.control.times.settlement_time = '2026-10-15 00:01:00';
  f.control.times.transaction_id = 'different-attempt';
  assert.equal(await f.notice(id), 200);
  assert.equal(f.rows.get(`payments/${id}`).paidAt?.toDate().toISOString(), capturedAt);
  delete f.control.times.transaction_id;
  assert.equal(await f.notice(id), 200);
  assert.equal(f.rows.get(`payments/${id}`).paidAt?.toDate().toISOString(), capturedAt);
  assert.equal(f.fine().status, 'paid');
  assert.equal(f.control.pushes.length, 1);
});

test('reusable page, early decline and pre-charge 404 stay pending; expired failed order can be retried once', async () => {
  const f = fixture(); const open = await f.pay(); const id = f.fine().activeOrderId;
  for (const status of ['404', 'deny', 'pending']) { f.control.status = status; assert.deepEqual(await f.check(), { status: 'pending' }); }
  assert.deepEqual(await f.pay(), open);
  f.rows.get(`payments/${id}`).expiresAt = Timestamp.fromMillis(1);
  f.control.failGet = true; assert.equal(await f.notice(id), 503); assert.equal(f.fine().activeOrderId, id);
  assert.deepEqual(await f.check(), { status: 'pending' });
  f.control.failGet = false; f.control.status = 'pending'; assert.equal(await f.notice(id), 200); assert.equal(f.fine().activeOrderId, id);
  f.control.status = 'expire'; assert.equal(await f.notice(id), 200); assert.equal(f.fine().status, 'failed');
  assert.deepEqual(await f.check(), { status: 'failed' });
  assert.notDeepEqual(await f.pay(), open); assert.notEqual(f.fine().activeOrderId, id);
  f.control.status = 'settlement'; await f.notice(id); assert.equal(f.fine().status, 'pending');
  assert.deepEqual(f.control.pushes.map(p => p.type), ['payment.failed']);
});

test('uncertain checkout POST retries same order; lost claim cannot publish a checkout', async () => {
  const f = fixture(); f.control.failPost = true; await assert.rejects(f.pay());
  const id = f.fine().activeOrderId; assert.ok(id); assert.equal(f.fine().paymentLock, null);
  f.control.failPost = false; await f.pay(); assert.deepEqual(f.control.posts.map(p => p.order_id), [id, id]);
  const g = fixture(); g.control.onPost = () => { g.fine().paymentLock.claimId = 'other-claim'; };
  await assert.rejects(g.pay()); assert.equal(g.fine().paymentLock.claimId, 'other-claim');
  assert.ok(!g.rows.get(`payments/${g.fine().activeOrderId}`).redirectUrl);
});

test('no legacy checkout or history rewrite; canceled, stale or mismatched fines never paid or notified', async () => {
  const legacy = fixture(); legacy.fine().activeOrderId = 'historical';
  const old = { provider: 'archived', status: 'pending' }; legacy.rows.set('payments/historical', old);
  await assert.rejects(legacy.pay(), hasCode('failed-precondition')); assert.deepEqual(legacy.rows.get('payments/historical'), old);
  for (const change of [{ status: 'dibatalkan', activeOrderId: null }, { activeOrderId: 'different' }, { uid: 'other' }, { amount: 20100 }]) {
    const f = fixture(); await f.pay(); const id = f.fine().activeOrderId; Object.assign(f.fine(), change);
    await f.notice(id); assert.notEqual(f.fine().status, 'paid'); assert.equal(f.control.pushes.length, 0);
  }
});
