import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

function loadPembayaranService(emulatorHost = '127.0.0.1', emulatorEnabled = true) {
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
      };
    }
    if (id === 'firebase/functions') {
      return {
        httpsCallable: () => async ({ fineId }) => ({
          data: {
            token: `mock-token-${fineId}`,
            redirectUrl: `http://127.0.0.1:4100/checkout/mock-token-${fineId}`,
          },
        }),
      };
    }
    if (id === '../lib/firebase') {
      return {
        db: {},
        functions: {},
        getFirebaseEmulatorHost: () => emulatorHost,
        isFirebaseEmulatorEnabled: () => emulatorEnabled,
      };
    }
    throw new Error(`Unexpected require: ${id}`);
  }, mod);
  return mod.exports;
}

const { mapFineDoc, mapPaymentDoc, createPayment, resolveCheckoutUrl } = loadPembayaranService();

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

test('createPayment rejects empty fineId and returns mock checkout token/redirectUrl', async () => {
  await assert.rejects(() => createPayment('   '), /ID tagihan tidak valid/);
  const res = await createPayment('s1_u1');
  assert.equal(res.token, 'mock-token-s1_u1');
  assert.equal(res.redirectUrl, 'http://127.0.0.1:4100/checkout/mock-token-s1_u1');
  assert.equal(resolveCheckoutUrl(res.redirectUrl), 'http://127.0.0.1:4100/checkout/mock-token-s1_u1');
});

test('resolveCheckoutUrl adapts loopback gateway URL for Android emulator and LAN host', () => {
  const androidService = loadPembayaranService('10.0.2.2', true);
  assert.equal(
    androidService.resolveCheckoutUrl('http://127.0.0.1:4100/checkout/abc'),
    'http://10.0.2.2:4100/checkout/abc',
  );
  const physicalService = loadPembayaranService('192.168.1.25', true);
  assert.equal(
    physicalService.resolveCheckoutUrl('http://127.0.0.1:4100/checkout/abc'),
    'http://192.168.1.25:4100/checkout/abc',
  );
});
