import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { createWebhookProxy } from './xendit-webhook-proxy.mjs';

const source = await readFile(new URL('../functions/src/xendit.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const xendit = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);

const orderId = 'XDT-12345678-1234-1234-1234-123456789abc';
const response = {
  payment_session_id: 'ps-fixture', payment_link_url: 'https://checkout-staging.xendit.co/session/ps-fixture',
  expires_at: '2099-01-01T00:00:00Z', reference_id: orderId, amount: 20000, currency: 'IDR', status: 'ACTIVE',
};

test('creates only a Test Mode payment session and rejects a live redirect', async () => {
  const result = await xendit.requestXenditTestSession('xnd_development_fixture', orderId, 20000, async (url, options) => {
    assert.equal(url, 'https://api.xendit.co/sessions');
    assert.equal(options.method, 'POST');
    assert.equal(options.redirect, 'error');
    const body = JSON.parse(options.body);
    assert.equal(body.reference_id, orderId);
    assert.equal(body.mode, 'PAYMENT_LINK');
    assert.equal(body.amount, 20000);
    return Response.json(response, { status: 201 });
  });
  assert.equal(result.checkoutUrl, response.payment_link_url);
  await assert.rejects(xendit.requestXenditTestSession('xnd_development_fixture', orderId, 20000,
    async () => Response.json({ ...response, payment_link_url: 'https://checkout.xendit.co/sessions/fixture' }, { status: 201 })));
  await assert.rejects(xendit.requestXenditTestSession('live-fixture', orderId, 20000, () => assert.fail('never made request')));
});

test('reads the Test Mode session and rejects mismatched provider data', async () => {
  const data = { ...response, mode: 'PAYMENT_LINK', session_type: 'PAY', country: 'ID' };
  const check = (overrides) => xendit.readXenditTestSession('xnd_development_fixture', 'ps-fixture', orderId, 20000, async (url) => {
    assert.equal(url, 'https://api.xendit.co/sessions/ps-fixture');
    return Response.json({ ...data, ...overrides });
  });
  assert.equal(await check({}), null);
  assert.equal((await check({ status: 'COMPLETED' })).success, true);
  assert.equal((await check({ status: 'EXPIRED' })).success, false);
  await assert.rejects(check({ status: 'COMPLETED', amount: 1 }), /does not match/);
  await assert.rejects(check({ status: 'COMPLETED', reference_id: 'different-order' }), /does not match/);
});

test('checks callback token and distinguishes completed from expired sessions', () => {
  const data = { ...response, mode: 'PAYMENT_LINK', session_type: 'PAY', country: 'ID' };
  const completed = { event: 'payment_session.completed', data: { ...data, status: 'COMPLETED', payment_id: 'py-fixture' } };
  assert.equal(xendit.verifyXenditCallbackToken('fixture', 'fixture'), true);
  assert.equal(xendit.verifyXenditCallbackToken('fixture', 'invalid'), false);
  assert.equal(xendit.verifyXenditCallbackToken('', ''), false);
  assert.equal(xendit.parseXenditSessionEvent(completed)?.success, true);
  assert.equal(xendit.parseXenditSessionEvent({ event: 'payment_session.expired', data: { ...data, status: 'EXPIRED' } })?.success, false);
  assert.equal(xendit.parseXenditSessionEvent({ ...completed, data: { ...completed.data, currency: 'USD' } }), null);
  assert.equal(xendit.parseXenditSessionEvent({ ...completed, data: { ...completed.data, payment_id: null } }), null);
});

test('loopback proxy only forwards the webhook path and preserves status', async (t) => {
  let calls = 0;
  const server = createWebhookProxy(async (url, options) => {
    calls++;
    assert.equal(url, 'http://127.0.0.1:5001/demo-praktikum/asia-southeast2/xenditPaymentWebhook');
    assert.equal(options.headers['x-callback-token'], 'fixture');
    assert.equal(options.body.toString(), '{}');
    return new Response(null, { status: 403 });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(`${base}/createPayment`, { method: 'POST' })).status, 404);
  assert.equal((await fetch(`${base}/xendit/webhook`, { method: 'POST' })).status, 403);
  assert.equal((await fetch(`${base}/xendit/webhook`, { method: 'POST', headers: { 'x-callback-token': 'fixture' }, body: '{}' })).status, 403);
  assert.equal(calls, 1);
});
