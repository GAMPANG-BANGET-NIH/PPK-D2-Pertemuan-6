import assert from 'node:assert/strict';
import http from 'node:http';
import { test } from 'node:test';
import { createMockGatewayApp, isLocalLoopbackUrl, signWebhookPayload } from './server.mjs';

test('isLocalLoopbackUrl rejects non-local hosts', () => {
  assert.equal(isLocalLoopbackUrl('http://127.0.0.1:5001/demo/fn'), true);
  assert.equal(isLocalLoopbackUrl('http://localhost:5001/demo/fn'), true);
  assert.equal(isLocalLoopbackUrl('https://evil.example.com/hook'), false);
});

test('mock gateway enforces auth, renders hosted checkout without secrets, rejects invalid/expired tokens, and sends HMAC webhook', async () => {
  const gatewaySecret = 'gw-secret-test';
  const webhookSecret = 'wh-secret-test';
  const receivedWebhooks = [];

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
      res.end(JSON.stringify({ ok: true }));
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
    assert.ok(html.includes('Basis Data'));
    assert.ok(html.includes('MOCK-F1-1'));
    assert.ok(html.includes('15.000'));
    assert.ok(html.includes('QRIS'));
    assert.ok(html.includes('Virtual Account'));
    assert.ok(html.includes('E-Wallet'));
    assert.ok(!html.includes(gatewaySecret));
    assert.ok(!html.includes(webhookSecret));

    // Invalid token rejected
    const badPage = await fetch(`${baseUrl}/checkout/invalid-token-000`);
    assert.equal(badPage.status, 404);

    // Simulate success sends signed HMAC-SHA256 webhook
    const simRes = await fetch(`${baseUrl}/checkout/${created.token}/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'success', paymentType: 'qris' }),
    });
    assert.equal(simRes.status, 200);

    // Transaction lookup endpoint requires secret and reflects live status
    const unauthLookup = await fetch(`${baseUrl}/api/transactions/${created.token}`);
    assert.equal(unauthLookup.status, 403);
    const okLookup = await fetch(`${baseUrl}/api/transactions/${created.token}`, {
      headers: { 'X-Gateway-Secret': gatewaySecret },
    });
    assert.equal(okLookup.status, 200);
    const okLookupJson = await okLookup.json();
    assert.equal(okLookupJson.exists, true);
    assert.equal(okLookupJson.status, 'success');
    assert.equal(okLookupJson.expired, false);
    assert.equal(receivedWebhooks.length, 1);
    assert.equal(receivedWebhooks[0].body.orderId, 'MOCK-F1-1');
    assert.equal(receivedWebhooks[0].body.grossAmount, 15000);
    assert.equal(receivedWebhooks[0].body.transactionStatus, 'success');
    assert.equal(
      receivedWebhooks[0].signature,
      signWebhookPayload(receivedWebhooks[0].raw, webhookSecret),
    );

    // Expired token rejected
    await fetch(`${baseUrl}/api/simulator/expire`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Gateway-Secret': gatewaySecret },
      body: JSON.stringify({ token: created.token }),
    });
    const expPage = await fetch(created.checkoutUrl);
    assert.equal(expPage.status, 410);
    const expSim = await fetch(`${baseUrl}/checkout/${created.token}/simulate`, {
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
