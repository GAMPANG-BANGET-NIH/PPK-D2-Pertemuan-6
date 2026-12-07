const { createHash, timingSafeEqual } = require('node:crypto');

const SNAP = 'https://app.sandbox.midtrans.com/snap/v1/transactions';
const CORE = 'https://api.sandbox.midtrans.com/v2';
const SNAP_MINUTES = 30;
const ORDER = /^MID-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const HOSTED = /^https:\/\/app\.sandbox\.midtrans\.com\/snap\/v[1-9]\d*\/(?:vtweb|redirection)\/([A-Za-z0-9_-]{1,128})$/;

const isOrderId = (id) => typeof id === 'string' && ORDER.test(id);
const isSandboxKey = (key) => /^SB-Mid-server-[A-Za-z0-9_-]+$/.test(key);
const isAmount = (amount) =>
  typeof amount === 'number' && Number.isSafeInteger(amount) && amount > 0;
const isSnapCheckout = (url, token) =>
  typeof url === 'string' && typeof token === 'string' && HOSTED.exec(url)?.[1] === token;

function wholeIdr(raw) {
  if (typeof raw !== 'string' || !/^\d{1,16}(?:\.0{1,2})?$/.test(raw)) return null;
  const amount = Number(raw);
  return isAmount(amount) ? amount : null;
}

function headers(key) {
  if (!isSandboxKey(key)) throw new Error('Sandbox Server Key required');
  return { Authorization: `Basic ${Buffer.from(`${key}:`).toString('base64')}`, Accept: 'application/json', 'Content-Type': 'application/json' };
}

async function createSnap(key, orderId, amount, startMs, transport = fetch) {
  if (!isOrderId(orderId) || !isAmount(amount)) throw new Error('Invalid order');
  const jakarta = new Date(startMs + 7 * 3600_000).toISOString().slice(0, 19).replace('T', ' ');
  const res = await transport(SNAP, {
    method: 'POST', headers: headers(key), redirect: 'error', signal: AbortSignal.timeout(8000),
    body: JSON.stringify({
      transaction_details: { order_id: orderId, gross_amount: amount },
      credit_card: { secure: true },
      expiry: { start_time: `${jakarta} +0700`, duration: SNAP_MINUTES, unit: 'minutes' },
    }),
  });
  if (!res.ok) throw new Error('Snap checkout unavailable');
  const body = await res.json();
  if (!body || !isSnapCheckout(body.redirect_url, body.token)) throw new Error('Invalid Sandbox checkout');
  return { token: body.token, redirectUrl: body.redirect_url };
}

// The notification signature does not cover transaction_status or fraud_status.
// Authenticate only the signed identity/amount; obtain the decision via GET Status.
function verifyNotice(body, key) {
  if (!isSandboxKey(key) || !body || typeof body !== 'object') return null;
  const { order_id, status_code, gross_amount, signature_key } = body;
  const amount = wholeIdr(gross_amount);
  if (!isOrderId(order_id) || !amount || typeof status_code !== 'string' || !/^\d{3}$/.test(status_code) ||
      typeof signature_key !== 'string' || !/^[0-9a-f]{128}$/i.test(signature_key)) return null;
  const digest = createHash('sha512').update(`${order_id}${status_code}${gross_amount}${key}`, 'utf8').digest();
  return timingSafeEqual(digest, Buffer.from(signature_key, 'hex')) ? { orderId: order_id, amount } : null;
}

async function getStatus(key, orderId, amount, transport = fetch) {
  if (!isOrderId(orderId) || !isAmount(amount)) throw new Error('Invalid order');
  const res = await transport(`${CORE}/${orderId}/status`, {
    method: 'GET', headers: headers(key), redirect: 'error', signal: AbortSignal.timeout(8000),
  });
  if (!res.ok && res.status !== 404) throw new Error('Status unavailable');
  const body = await res.json();
  // Snap has no Core transaction until a method is chosen. This is NOT a failure.
  if (body?.status_code === '404') return null;
  if (!res.ok || body?.order_id !== orderId || body.currency !== 'IDR' || wholeIdr(body.gross_amount) !== amount ||
      typeof body.transaction_id !== 'string' || !body.transaction_id || typeof body.transaction_status !== 'string') {
    throw new Error('Provider transaction does not match');
  }
  const status = body.transaction_status;
  const paid = body.status_code === '200' &&
    (status === 'settlement' || (status === 'capture' && body.payment_type === 'credit_card')) &&
    (body.fraud_status === 'accept' || (status === 'settlement' && body.fraud_status === undefined));
  const state = paid ? 'success' : ['cancel', 'expire', 'deny', 'failure'].includes(status) ? 'unsuccessful' : 'pending';
  const time = body.transaction_time;
  const timeMs = typeof time === 'string' && /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(time)
    ? Date.parse(time.replace(' ', 'T') + '+07:00') : NaN;
  return { state, transactionId: body.transaction_id, paymentType: typeof body.payment_type === 'string' ? body.payment_type : null,
    timeMs: Number.isFinite(timeMs) ? timeMs : null };
}

module.exports = { SNAP_MINUTES, isOrderId, isAmount, isSandboxKey, isSnapCheckout, createSnap, verifyNotice, getStatus };
