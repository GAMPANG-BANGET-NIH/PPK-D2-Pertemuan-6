import assert from 'node:assert/strict';
import http from 'node:http';
import { test } from 'node:test';
import {
  createMockGatewayApp,
  isLocalLoopbackUrl,
  resolveWebhookDecision,
  signWebhookPayload,
} from './server.mjs';

test('isLocalLoopbackUrl rejects non-local hosts', () => {
  assert.equal(isLocalLoopbackUrl('http://127.0.0.1:5001/demo/fn'), true);
  assert.equal(isLocalLoopbackUrl('http://localhost:5001/demo/fn'), true);
  assert.equal(isLocalLoopbackUrl('https://evil.example.com/hook'), false);
});

test('resolveWebhookDecision never treats HTTP 200 ignored/deduplicated response as requested status acceptance', () => {
  const ignored = resolveWebhookDecision({
    requestedStatus: 'success',
    currentStatus: 'pending',
    webhookOk: true,
    webhookBody: { ok: true, ignored: true, status: 'failed' },
  });
  assert.equal(ignored.accepted, false);
  assert.equal(ignored.ignored, true);
  assert.equal(ignored.actualStatus, 'failed');

  const dedup = resolveWebhookDecision({
    requestedStatus: 'success',
    currentStatus: 'pending',
    webhookOk: true,
    webhookBody: { ok: true, deduplicated: true, status: 'pending' },
  });
  assert.equal(dedup.accepted, false);
  assert.equal(dedup.deduplicated, true);
  assert.equal(dedup.actualStatus, 'pending');
});

test('mock gateway enforces auth, renders hosted checkout without secrets, rejects invalid/expired tokens, and sends HMAC webhook', async () => {
  const gatewaySecret = 'gw-secret-test';
  const webhookSecret = 'wh-secret-test';
  const receivedWebhooks = [];
  let nextWebhookResponse = { ok: true };

  const webhookServer = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      receivedWebhooks.push({
        signature: req.headers['x-mock-signature'],
        raw,
        body: JSON.parse(raw),
      });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(nextWebhookResponse));
    });
  });

  await new Promise((r) => webhookServer.listen(0, '127.0.0.1', r));
  const whPort = webhookServer.address().port;

  const { server } = createMockGatewayApp({
    gatewaySecret,
    webhookSecret,
    simulatorEnabled: true,
    stateFile: null,
  });

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const gwPort = server.address().port;
  const baseUrl = `http://127.0.0.1:${gwPort}`;

  try {
    // Reject unauthorized transaction creation
    const unauthRes = await fetch(`${baseUrl}/api/transactions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Gateway-Secret': 'wrong' },
      body: JSON.stringify({ orderId: 'O1', fineId: 'F1', amount: 15000, webhookUrl: `http://127.0.0.1:${whPort}/hook` }),
    });
    assert.equal(unauthRes.status, 403);

    // Create valid checkout transaction
    const createRes = await fetch(`${baseUrl}/api/transactions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Gateway-Secret': gatewaySecret },
      body: JSON.stringify({
        orderId: 'MOCK-F1-1',
        fineId: 'F1',
        amount: 15000,
        sessionTitle: 'Basis Data',
        classId: 'SI-5B',
        sessionDate: '2026-11-29',
        sessionTime: '10:00–11:40',
        studentName: 'Andi',
        ttlSeconds: 60,
        publicBaseUrl: baseUrl,
        webhookUrl: `http://127.0.0.1:${whPort}/hook`,
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.ok(created.token.length >= 32);

    // Checkout HTML renders required fields and permanent label, never leaks secrets
    const pageRes = await fetch(created.checkoutUrl);
    assert.equal(pageRes.status, 200);
    const html = await pageRes.text();
    assert.ok(html.includes('SIMULASI — Tidak menggunakan uang asli'));
    assert.ok(html.includes('Simulasi — tidak ada uang nyata'));
    assert.ok(html.includes('Basis Data'));
    assert.ok(html.includes('MOCK-F1-1'));
    assert.ok(html.includes('15.000'));
    assert.ok(html.includes('QRIS'));
    assert.ok(html.includes('Virtual Account'));
    assert.ok(html.includes('E-Wallet'));
    assert.ok(html.includes('data.ignored'));
    assert.ok(!html.includes(gatewaySecret));
    assert.ok(!html.includes(webhookSecret));

    // Invalid token rejected
    const badPage = await fetch(`${baseUrl}/checkout/invalid-token-000`);
    assert.equal(badPage.status, 404);

    // Regression: HTTP 200 ignored response must not report requested status as actual outcome
    nextWebhookResponse = { ok: true, ignored: true, status: 'failed' };
    const ignoredRes = await fetch(`${baseUrl}/checkout/${created.token}/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'success', paymentType: 'qris' }),
    });
    assert.equal(ignoredRes.status, 200);
    const ignoredJson = await ignoredRes.json();
    assert.equal(ignoredJson.ignored, true);
    assert.equal(ignoredJson.accepted, false);
    assert.equal(ignoredJson.status, 'failed');
    assert.equal(ignoredJson.requestedStatus, 'success');

    // Create second transaction for accepted success webhook flow
    const createOkRes = await fetch(`${baseUrl}/api/transactions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Gateway-Secret': gatewaySecret },
      body: JSON.stringify({
        orderId: 'MOCK-F1-2',
        fineId: 'F1',
        amount: 15000,
        sessionTitle: 'Basis Data',
        classId: 'SI-5B',
        sessionDate: '2026-11-29',
        sessionTime: '10:00–11:40',
        studentName: 'Andi',
        ttlSeconds: 60,
        publicBaseUrl: baseUrl,
        webhookUrl: `http://127.0.0.1:${whPort}/hook`,
      }),
    });
    const createdOk = await createOkRes.json();
    nextWebhookResponse = { ok: true, status: 'success' };

    // Simulate success sends signed HMAC-SHA256 webhook
    const simRes = await fetch(`${baseUrl}/checkout/${createdOk.token}/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'success', paymentType: 'qris' }),
    });
    assert.equal(simRes.status, 200);
    const simJson = await simRes.json();
    assert.equal(simJson.accepted, true);
    assert.equal(simJson.status, 'success');

    // Transaction lookup endpoint requires secret and reflects live status
    const unauthLookup = await fetch(`${baseUrl}/api/transactions/${createdOk.token}`);
    assert.equal(unauthLookup.status, 403);
    const okLookup = await fetch(`${baseUrl}/api/transactions/${createdOk.token}`, {
      headers: { 'X-Gateway-Secret': gatewaySecret },
    });
    assert.equal(okLookup.status, 200);
    const okLookupJson = await okLookup.json();
    assert.equal(okLookupJson.exists, true);
    assert.equal(okLookupJson.status, 'success');
    assert.equal(okLookupJson.expired, false);
    assert.equal(receivedWebhooks.length, 2);
    assert.equal(receivedWebhooks[1].body.orderId, 'MOCK-F1-2');
    assert.equal(receivedWebhooks[1].body.grossAmount, 15000);
    assert.equal(receivedWebhooks[1].body.transactionStatus, 'success');
    assert.equal(
      receivedWebhooks[1].signature,
      signWebhookPayload(receivedWebhooks[1].raw, webhookSecret),
    );

    // Expired token rejected
    await fetch(`${baseUrl}/api/simulator/expire`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Gateway-Secret': gatewaySecret },
      body: JSON.stringify({ token: createdOk.token }),
    });
    const expPage = await fetch(createdOk.checkoutUrl);
    assert.equal(expPage.status, 410);
    const expSim = await fetch(`${baseUrl}/checkout/${createdOk.token}/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'success', paymentType: 'qris' }),
    });
    assert.equal(expSim.status, 410);
  } finally {
    server.close();
    webhookServer.close();
  }
});
