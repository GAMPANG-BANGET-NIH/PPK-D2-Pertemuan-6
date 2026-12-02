// Run against the local demo with: node --env-file=functions/.env scripts/xendit-emulator-smoke.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const projectId = 'demo-praktikum';
const callbackToken = process.env.XENDIT_WEBHOOK_TOKEN?.trim();
assert.ok(callbackToken, 'Missing XENDIT_WEBHOOK_TOKEN');
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
const app = initializeApp({ projectId });
const auth = getAuth(app);
const db = getFirestore(app);
const uid = `smoke-${randomUUID()}`;
const base = `http://127.0.0.1:5001/${projectId}/asia-southeast2`;
const fine = db.doc(`fines/${uid}`);
const lab = db.doc(`laboratories/${uid}`);
const createdAt = new Date();
const day = new Date(createdAt.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
const aggregate = lab.collection('fineDaily').doc(day);
let payment;
try {
  await auth.createUser({ uid });
  const authResponse = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=demo', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: await auth.createCustomToken(uid), returnSecureToken: true }),
  });
  assert.equal(authResponse.status, 200, 'Auth emulator sign-in');
  const { idToken } = await authResponse.json();
  await lab.set({ mataKuliah: 'Smoke', name: 'Smoke', active: true });
  await fine.set({ uid, labId: lab.id, amount: 10000, status: 'pending', createdAt });
  const checkout = await fetch(`${base}/createPayment`, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ data: { fineId: fine.id } }),
  });
  assert.equal(checkout.status, 200, 'createPayment');
  const { result } = await checkout.json();
  assert.ok(['checkout-staging.xendit.co', 'dev.xen.to'].includes(new URL(result.redirectUrl).hostname));
  payment = db.doc(`payments/${(await fine.get()).data().activeOrderId}`);
  assert.equal((await payment.get()).data().checkoutToken, result.token);
  const checkStatus = async () => {
    const response = await fetch(`${base}/checkPaymentStatus`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ data: { fineId: fine.id } }),
    });
    assert.equal(response.status, 200, 'checkPaymentStatus');
    return (await response.json()).result.status;
  };
  assert.equal(await checkStatus(), 'pending');
  assert.equal((await fine.get()).data().status, 'pending');
  const event = { event: 'payment_session.completed', data: {
    payment_session_id: result.token, reference_id: payment.id, mode: 'PAYMENT_LINK', session_type: 'PAY',
    status: 'COMPLETED', country: 'ID', currency: 'IDR', amount: 10000, payment_id: 'py-smoke',
  } };
  const webhook = await fetch(`${base}/xenditPaymentWebhook`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-callback-token': callbackToken },
    body: JSON.stringify(event),
  });
  assert.equal(webhook.status, 200, 'local test callback');
  assert.equal((await fine.get()).data().status, 'paid');
  assert.equal((await payment.get()).data().status, 'success');
  let totals;
  for (let attempt = 0; attempt < 30; attempt++) {
    totals = (await aggregate.get()).data();
    if (totals?.paidAmount === 10000) break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  assert.deepEqual(totals, { totalAmount: 10000, paidAmount: 10000, pendingAmount: 0, totalCount: 1 });
  console.log('Real Xendit Test Mode checkout; local callback, paid fine, daily aggregate verified.');
} finally {
  await fine.delete();
  if (payment) await payment.delete();
  await lab.delete();
  await auth.deleteUser(uid).catch(() => {});
  await deleteApp(app);
}
