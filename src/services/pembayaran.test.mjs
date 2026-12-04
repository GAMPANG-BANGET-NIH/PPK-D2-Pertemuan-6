import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { setImmediate as flush } from 'node:timers/promises';
import ts from 'typescript';

function loadPembayaranService(invoke = () => assert.fail('unexpected callable'), firestore = {}) {
  const source = readFileSync(new URL('./pembayaran.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  const mod = { exports: {} };
  const fn = new Function('exports', 'require', 'module', outputText);
  fn(mod.exports, (id) => {
    if (id === 'firebase/firestore') {
      return {
        Timestamp: class MockTimestamp {
          constructor(date) { this.date = date; }
          toDate() { return this.date; }
        },
        collection: () => ({}),
        onSnapshot: () => () => {},
        query: () => ({}),
        where: () => ({}),
        ...firestore,
      };
    }
    if (id === 'firebase/functions') {
      return {
        httpsCallable: (_, name) => data => invoke(name, data),
      };
    }
    if (id === '../lib/firebase') return { db: {}, functions: {} };
    throw new Error(`Unexpected require: ${id}`);
  }, mod);
  return mod.exports;
}

const { mapFineDoc, mapPaymentDoc } = loadPembayaranService();

test('mapFineDoc normalizes fine fields safely', () => {
  const fine = mapFineDoc('f1', {
    uid: 'u1',
    name: 'Andi',
    sessionId: 's1',
    sessionTitle: 'Basis Data',
    amount: 15000,
    status: 'pending',
    canceledReason: null,
  });
  assert.equal(fine.id, 'f1');
  assert.equal(fine.amount, 15000);
  assert.equal(fine.status, 'pending');
});

test('mapPaymentDoc normalizes payment fields safely', () => {
  const payment = mapPaymentDoc('MOCK-1', {
    fineId: 'f1',
    uid: 'u1',
    orderId: 'MOCK-1',
    amount: 15000,
    status: 'success',
    paymentType: 'qris',
  });
  assert.equal(payment.orderId, 'MOCK-1');
  assert.equal(payment.status, 'success');
  assert.equal(payment.paymentType, 'qris');
});

function fineFeed(lookup, withLab = true) {
  const reads = [], updates = [];
  let emit;
  const service = loadPembayaranService(undefined, {
    collection: (_, name) => name,
    doc: (_, ...segments) => segments.join('/'),
    query: (name, predicate) => {
      assert.equal(name, 'fines');
      assert.deepEqual(predicate, ['uid', '==', 'student']);
      return name;
    },
    where: (...predicate) => predicate,
    onSnapshot: (_, ...args) => { emit = args.at(-2); return () => {}; },
    getDoc: async path => { reads.push(path); const data = await lookup(path); return { data: () => data }; },
  });
  const stop = service.subscribeMyFines('student', rows => updates.push(rows), assert.fail, withLab);
  const snapshot = rows => emit({ docs: rows.map(([id, data]) => ({ id, data: () => data })) });
  return { snapshot, stop, reads, updates, latest: () => updates.at(-1) };
}

test('fine history prefers a lab snapshot and reads each linked lab once', async () => {
  const f = fineFeed(path => {
    assert.equal(path, 'laboratories/lab-bd');
    return { name: 'Lab Basis Data' };
  });
  const rows = [
    ['saved', { labId: 'lab-renamed', labName: 'Lab Lama' }],
    ['old1', { labId: 'lab-bd' }],
    ['old2', { labId: 'lab-bd' }],
  ];
  f.snapshot(rows);
  assert.equal(f.latest().length, 3, 'lab reads must not block the initial snapshot');
  await flush();
  assert.deepEqual(f.latest().map(row => row.labName), ['Lab Lama', 'Lab Basis Data', 'Lab Basis Data']);
  f.snapshot(rows); await flush();
  assert.deepEqual(f.reads, ['laboratories/lab-bd']);
});

test('old fine without a lab uses its owner attendance only; unresolved labs leave history intact', async () => {
  const f = fineFeed(path => {
    if (path === 'sessions/old-session/attendance/student') return { labId: 'lab-bd' };
    if (path === 'laboratories/lab-bd') return { name: 'Lab Basis Data' };
    if (path === 'laboratories/denied') throw Error('permission-denied');
  });
  f.snapshot([
    ['old', { sessionId: 'old-session', attendancePath: 'sessions/other/attendance/other-user' }],
    ['missing', { sessionId: 'missing-session', attendancePath: 'sessions/fake/attendance/other-user' }],
    ['malformed', { labId: 'lab/asprak', sessionId: '../lab' }],
    ['denied', { labId: 'denied' }],
  ]);
  await flush();
  assert.deepEqual(f.latest().map(({ labId, labName }) => [labId, labName]), [
    ['lab-bd', 'Lab Basis Data'], [null, null], [null, null], ['denied', null],
  ]);
  assert.deepEqual(f.reads.sort(), [
    'laboratories/denied', 'laboratories/lab-bd', 'sessions/missing-session/attendance/student', 'sessions/old-session/attendance/student',
  ]);
});

test('a new fine snapshot uses known lab names while other lookups are still pending', async () => {
  let finish;
  const f = fineFeed(path => path === 'laboratories/known'
    ? { name: 'Lab Known' } : new Promise(resolve => { finish = resolve; }));
  f.snapshot([['f1', { labId: 'known' }]]); await flush();
  assert.equal(f.latest()[0].labName, 'Lab Known');
  f.snapshot([['f1', { labId: 'known', status: 'paid' }], ['f2', { labId: 'slow' }]]); await flush();
  assert.equal(f.latest()[0].status, 'paid');
  assert.equal(f.latest()[0].labName, 'Lab Known');
  assert.equal(f.latest()[1].labName, null);
  finish({ name: 'Lab Slow' }); await flush();
  assert.equal(f.latest()[1].labName, 'Lab Slow');
});

test('tagihan skips lab reads and stopped history ignores unfinished lab lookups', async () => {
  const rows = [['f1', { labId: 'lab1' }]];
  const bill = fineFeed(() => assert.fail('bill should not read a lab'), false);
  bill.snapshot(rows); await flush();
  assert.deepEqual(bill.reads, []);
  const history = fineFeed(() => ({ name: 'Lab 1' }));
  history.snapshot(rows); history.stop(); await flush();
  assert.equal(history.updates.length, 1);
  assert.equal(history.latest()[0].labName, null);
});

test('createPayment sends only fineId, exposes only Sandbox hosted checkout', async () => {
  const calls = [];
  const token = 'fixture-token';
  for (const path of ['v2/vtweb', 'v4/redirection']) {
    const redirectUrl = `https://app.sandbox.midtrans.com/snap/${path}/${token}`;
    const service = loadPembayaranService(async (name, data) => {
      calls.push([name, data]); return { data: { token, redirectUrl, extra: 'not shipped' } };
    });
    await assert.rejects(() => service.createPayment('   '));
    assert.deepEqual(await service.createPayment('s1_u1'), { token, redirectUrl });
    assert.deepEqual(calls.at(-1), ['createPayment', { fineId: 's1_u1' }]);
  }
  for (const redirectUrl of ['http://localhost/checkout', `https://app.midtrans.com/snap/v2/vtweb/${token}`,
    `https://app.sandbox.midtrans.com/snap/v2/vtweb/different`, null]) {
    const service = loadPembayaranService(async () => ({ data: { token, redirectUrl } }));
    await assert.rejects(() => service.createPayment('s1_u1'));
  }
});

test('checkPaymentStatus requests backend verification by fineId and rejects unknown responses', async () => {
  let status = 'pending';
  const service = loadPembayaranService(async (name, data) => {
    assert.equal(name, 'checkPaymentStatus'); assert.deepEqual(data, { fineId: 'f1' }); return { data: { status } };
  });
  assert.equal(await service.checkPaymentStatus('f1'), 'pending');
  status = 'something-else'; await assert.rejects(service.checkPaymentStatus('f1'));
});
