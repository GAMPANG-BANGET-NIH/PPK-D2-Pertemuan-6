import { timingSafeEqual } from 'node:crypto';

const apiOrigin = 'https://api.xendit.co';

export function verifyXenditCallbackToken(expected: string, actual: string): boolean {
  const left = Buffer.from(expected);
  const right = Buffer.from(actual);
  return left.length > 0 && left.length === right.length && timingSafeEqual(left, right);
}

export function parseXenditSessionEvent(body: unknown) {
  if (!body || typeof body !== 'object') return null;
  const { event, data, created } = body as Record<string, unknown>;
  if (!data || typeof data !== 'object') return null;
  const session = data as Record<string, unknown>;
  const success = event === 'payment_session.completed' && session.status === 'COMPLETED' &&
    typeof session.payment_id === 'string' && session.payment_id.startsWith('py-');
  const expired = event === 'payment_session.expired' && session.status === 'EXPIRED';
  if ((!success && !expired) || session.mode !== 'PAYMENT_LINK' || session.session_type !== 'PAY' ||
      session.currency !== 'IDR' || session.country !== 'ID' ||
      typeof session.reference_id !== 'string' || !/^XDT-[a-f0-9-]{36}$/.test(session.reference_id) ||
      typeof session.payment_session_id !== 'string' || !session.payment_session_id.startsWith('ps-') ||
      typeof session.amount !== 'number' || !Number.isSafeInteger(session.amount) || session.amount <= 0) return null;
  return {
    orderId: session.reference_id,
    sessionId: session.payment_session_id,
    amount: session.amount,
    success,
    created: typeof created === 'string' ? created : null,
  };
}

export function isXenditTestCheckout(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      ((url.hostname === 'checkout-staging.xendit.co' && /^\/sessions?\/[^/]+\/?$/.test(url.pathname)) ||
        (url.hostname === 'dev.xen.to' && url.pathname.length > 1));
  } catch {
    return false;
  }
}

export async function readXenditTestSession(key: string, sessionId: string, orderId: string, amount: number, request: typeof fetch = fetch) {
  if (!/^xnd_development_\S+$/.test(key) || !/^ps-[a-zA-Z0-9-]+$/.test(sessionId)) throw new Error('Invalid Test Mode session');
  const response = await request(`${apiOrigin}/sessions/${sessionId}`, {
    redirect: 'error',
    headers: { Authorization: `Basic ${Buffer.from(`${key}:`).toString('base64')}` },
    signal: AbortSignal.timeout(8_000),
  });
  if (response.status !== 200) throw new Error('Xendit session lookup failed');
  const data = await response.json();
  if (data.payment_session_id !== sessionId || data.reference_id !== orderId || data.amount !== amount ||
      data.currency !== 'IDR' || data.country !== 'ID' || data.mode !== 'PAYMENT_LINK' || data.session_type !== 'PAY') {
    throw new Error('Xendit session does not match order');
  }
  switch (data.status) {
    case 'ACTIVE': return null;
    case 'COMPLETED':
    case 'EXPIRED':
    case 'CANCELED':
      return { orderId, sessionId, amount, success: data.status === 'COMPLETED', created: typeof data.updated === 'string' ? data.updated : null };
    default: throw new Error('Unknown Xendit session status');
  }
}

export async function requestXenditTestSession(
  key: string,
  orderId: string,
  amount: number,
  request: typeof fetch = fetch,
) {
  if (!/^xnd_development_\S+$/.test(key)) throw new Error('Xendit Test Mode key required');
  if (!orderId || !Number.isSafeInteger(amount) || amount <= 0) throw new Error('Invalid order');
  const response = await request(`${apiOrigin}/sessions`, {
    method: 'POST',
    redirect: 'error',
    headers: {
      Authorization: `Basic ${Buffer.from(`${key}:`).toString('base64')}`,
      'Content-Type': 'application/json',
    },
    signal: AbortSignal.timeout(8_000),
    body: JSON.stringify({
      reference_id: orderId,
      session_type: 'PAY',
      mode: 'PAYMENT_LINK',
      amount,
      currency: 'IDR',
      country: 'ID',
      allow_save_payment_method: 'DISABLED',
      customer: {
        reference_id: orderId,
        type: 'INDIVIDUAL',
        individual_detail: { given_names: 'Praktikan Demo' },
      },
    }),
  });
  if (response.status !== 201) throw new Error(`Xendit rejected session (HTTP ${response.status})`);
  const data = await response.json();
  const { payment_session_id: token, payment_link_url: checkoutUrl } = data;
  const expiresAt = Date.parse(data.expires_at);
  if (typeof token !== 'string' || !token.startsWith('ps-') ||
      typeof checkoutUrl !== 'string' || !isXenditTestCheckout(checkoutUrl) ||
      data.reference_id !== orderId || data.amount !== amount || data.currency !== 'IDR' ||
      data.status !== 'ACTIVE' || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    throw new Error('Invalid Xendit Test Mode session response');
  }
  return { token, checkoutUrl, expiresAt };
}
