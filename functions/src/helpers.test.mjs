import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

function loadHelpers() {
  const source = readFileSync(new URL('./helpers.ts', import.meta.url), 'utf8');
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
    if (id === 'node:crypto') return crypto;
    throw new Error(`Unexpected require: ${id}`);
  }, mod);
  return mod.exports;
}

const {
  evaluateAttendanceLateness,
  signMockWebhookPayload,
  verifyMockWebhookSignature,
  mapMockGatewayStatus,
  isAllowedPaymentTransition,
  isLocalSimulatorUrl,
  buildPushMessage,
} = loadHelpers();

test('evaluateAttendanceLateness handles on-time, exact grace boundary, and late 1 minute', () => {
  const baseDate = '2026-11-29';
  const startTime = '08:00';
  const grace = 10;
  const startMs = Date.parse('2026-11-29T08:00:00+07:00');

  assert.deepEqual(
    evaluateAttendanceLateness({
      attendedAtMs: startMs - 60_000,
      sessionDate: baseDate,
      sessionStartTime: startTime,
      gracePeriodMinutes: grace,
    }),
    { onTime: true, lateMinutes: 0 },
  );

  assert.deepEqual(
    evaluateAttendanceLateness({
      attendedAtMs: startMs + 10 * 60_000,
      sessionDate: baseDate,
      sessionStartTime: startTime,
      gracePeriodMinutes: grace,
    }),
    { onTime: true, lateMinutes: 0 },
  );

  assert.deepEqual(
    evaluateAttendanceLateness({
      attendedAtMs: startMs + 10 * 60_000 + 1,
      sessionDate: baseDate,
      sessionStartTime: startTime,
      gracePeriodMinutes: grace,
    }),
    { onTime: false, lateMinutes: 11 },
  );
});

test('verifyMockWebhookSignature accepts valid HMAC-SHA256 signature and rejects tampered or missing signature', () => {
  const secret = 'test-webhook-secret-hex';
  const rawPayload = JSON.stringify({ orderId: 'MOCK-1', grossAmount: 15000, transactionStatus: 'success' });
  const signatureHeader = signMockWebhookPayload(rawPayload, secret);

  assert.equal(verifyMockWebhookSignature({ rawPayload, signatureHeader, secret }), true);
  assert.equal(verifyMockWebhookSignature({ rawPayload: rawPayload.replace('15000', '1000'), signatureHeader, secret }), false);
  assert.equal(verifyMockWebhookSignature({ rawPayload, signatureHeader: '', secret }), false);
  assert.equal(verifyMockWebhookSignature({ rawPayload, signatureHeader: 'sha256=deadbeef', secret }), false);
});

test('mapMockGatewayStatus and isAllowedPaymentTransition protect final statuses', () => {
  assert.deepEqual(mapMockGatewayStatus('success'), { paymentStatus: 'success', fineStatus: 'paid' });
  assert.deepEqual(mapMockGatewayStatus('failed'), { paymentStatus: 'failed', fineStatus: 'failed' });
  assert.deepEqual(mapMockGatewayStatus('pending'), { paymentStatus: 'pending', fineStatus: 'pending' });
  assert.equal(mapMockGatewayStatus('unknown'), null);

  assert.equal(isAllowedPaymentTransition('pending', 'success'), true);
  assert.equal(isAllowedPaymentTransition('pending', 'failed'), true);
  assert.equal(isAllowedPaymentTransition('pending', 'pending'), false);
  assert.equal(isAllowedPaymentTransition('success', 'failed'), false);
  assert.equal(isAllowedPaymentTransition('success', 'pending'), false);
  assert.equal(isAllowedPaymentTransition('failed', 'pending'), false);
});

test('isLocalSimulatorUrl permits only loopback/emulator hosts', () => {
  assert.equal(isLocalSimulatorUrl('http://127.0.0.1:4100'), true);
  assert.equal(isLocalSimulatorUrl('http://localhost:4100'), true);
  assert.equal(isLocalSimulatorUrl('https://example.com'), false);
});

test('buildPushMessage formats fine and payment notifications', () => {
  const created = buildPushMessage('fine.created', 'Sesi 1', 10000, 'f1');
  assert.equal(created.data.type, 'fine.created');
  assert.equal(created.data.fineId, 'f1');

  const ok = buildPushMessage('payment.success', 'Sesi 1', 10000, 'ORD-1');
  assert.equal(ok.data.type, 'payment.success');
  assert.equal(ok.data.orderId, 'ORD-1');
});
