import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  evaluateAttendanceLateness,
  isAllowedCorsOrigin,
  isLocalSimulatorUrl,
  buildPushMessage,
} from './helpers.js';

test('isLocalSimulatorUrl permits only loopback/emulator hosts for the push collector', () => {
  assert.equal(isLocalSimulatorUrl('http://127.0.0.1:5050/push'), true);
  assert.equal(isLocalSimulatorUrl('http://localhost:5050/push'), true);
  assert.equal(isLocalSimulatorUrl('https://example.com'), false);
});

test('isAllowedCorsOrigin permits local browser origins and rejects public origins', () => {
  assert.equal(isAllowedCorsOrigin('http://localhost:8081'), true);
  assert.equal(isAllowedCorsOrigin('http://127.0.0.1:8081'), true);
  assert.equal(isAllowedCorsOrigin('http://192.168.1.10:8081'), true);
  assert.equal(isAllowedCorsOrigin('https://example.com'), false);
  assert.equal(isAllowedCorsOrigin('http://localhost.evil.com:8081'), false);
  assert.equal(isAllowedCorsOrigin('http://localhost:8081/tagihan'), false);
});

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

test('buildPushMessage formats fine and payment notifications', () => {
  const created = buildPushMessage('fine.created', 'Sesi 1', 10000, 'f1');
  assert.equal(created.data.type, 'fine.created');
  assert.equal(created.data.fineId, 'f1');

  const ok = buildPushMessage('payment.success', 'Sesi 1', 10000, 'ORD-1');
  assert.equal(ok.data.type, 'payment.success');
  assert.equal(ok.data.orderId, 'ORD-1');
});
