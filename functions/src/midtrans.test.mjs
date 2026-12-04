import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseEnv } from 'node:util';
import { createSnap, isSandboxKey, verifyNotice, getStatus } from './midtrans.ts';

// Transport fixtures only. No environment access or network.
const key = 'SB-Mid-server-' + 'fixture';
const order = 'MID-00000000-0000-4000-8000-000000000001';
const token = '00000000-0000-4000-8000-000000000002';
const url = `https://app.sandbox.midtrans.com/snap/v2/vtweb/${token}`;
const gross = '20000.00';
const sample = { order_id: order, gross_amount: gross, status_code: '200', currency: 'IDR',
  transaction_id: 'attempt-1', transaction_status: 'settlement', payment_type: 'qris', transaction_time: '2026-11-29 08:30:00' };
const json = (value, status = 200) => Response.json(value, { status });

test('public emulator template disables checkout without requesting a cloud secret', () => {
  const example = readFileSync(new URL('../.secret.local.example', import.meta.url), 'utf8');
  const { MIDTRANS_SERVER_KEY: localOverride } = parseEnv(example);
  assert.equal(localOverride, 'DISABLED_NO_CHECKOUT'); // Firebase CLI treats an empty override as missing.
  assert.equal(isSandboxKey(localOverride), false);
});

test('Snap POST sends only server pricing, fixed Sandbox auth and a bounded checkout lifetime', async () => {
  const result = await createSnap(key, order, 20000, Date.UTC(2026, 10, 29, 1), async (target, init) => {
    assert.equal(target, 'https://app.sandbox.midtrans.com/snap/v1/transactions');
    assert.equal(init.method, 'POST');
    assert.equal(init.redirect, 'error');
    assert.equal(init.headers.Authorization, `Basic ${Buffer.from(`${key}:`).toString('base64')}`);
    const body = JSON.parse(init.body);
    assert.deepEqual(body.transaction_details, { order_id: order, gross_amount: 20000 });
    assert.deepEqual(body.expiry, { start_time: '2026-11-29 08:00:00 +0700', unit: 'minutes', duration: 30 });
    return json({ token, redirect_url: url }, 201);
  });
  assert.deepEqual(result, { token, redirectUrl: url });
  for (const bad of ['', 'Mid-server-fixture', 'SB-Mid-client-fixture']) assert.equal(isSandboxKey(bad), false);
  for (const bad of [url.replace('.sandbox', ''), url.replace(token, 'other-token')]) {
    await assert.rejects(createSnap(key, order, 20000, 0, async () => json({ token, redirect_url: bad }, 201)));
  }
});

test('notice authenticates the original decimal string, never the unsigned status', () => {
  const signature_key = createHash('sha512').update(order + '200' + gross + key).digest('hex');
  const body = { ...sample, signature_key };
  assert.deepEqual(verifyNotice(body, key), { orderId: order, amount: 20000 });
  for (const invalid of [{ ...body, gross_amount: '20000' }, { ...body, gross_amount: 20000 }, { ...body, signature_key: '' }]) {
    assert.equal(verifyNotice(invalid, key), null);
  }
});

test('authenticated status GET requires matching order, whole IDR, and approved success', async () => {
  const inspect = (data, code = 200) => getStatus(key, order, 20000, async (target, init) => {
    assert.equal(target, `https://api.sandbox.midtrans.com/v2/${order}/status`);
    assert.equal(init.method, 'GET');
    assert.equal(init.redirect, 'error');
    return json(data, code);
  });
  assert.equal((await inspect(sample)).state, 'success');
  assert.equal((await inspect(sample)).timeMs, Date.parse('2026-11-29T08:30:00+07:00'));
  const value = async (overrides) => (await inspect({ ...sample, ...overrides })).state;
  assert.equal(await value({ transaction_status: 'capture', payment_type: 'credit_card', fraud_status: 'accept' }), 'success');
  for (const overrides of [{ transaction_status: 'pending' }, { transaction_status: 'authorize' },
    { transaction_status: 'capture', fraud_status: 'challenge' }, { fraud_status: 'deny' }, { status_code: '201' },
    { transaction_status: 'refund' }, { transaction_status: 'new_status' }]) assert.equal(await value(overrides), 'pending');
  for (const s of ['deny', 'failure', 'cancel', 'expire']) assert.equal(await value({ transaction_status: s }), 'unsuccessful');
  for (const overrides of [{ order_id: 'other' }, { currency: 'USD' }, { gross_amount: '20000.01' }, { gross_amount: '20001.00' }]) {
    await assert.rejects(inspect({ ...sample, ...overrides }));
  }
  assert.equal(await inspect({ status_code: '404' }, 404), null);
  assert.equal(await inspect({ status_code: '404' }), null);
  await assert.rejects(inspect({}, 503));
});
