import crypto from 'node:crypto';

export type MockMappedStatus = {
  paymentStatus: 'pending' | 'success' | 'failed';
  fineStatus: 'pending' | 'paid' | 'failed';
};

export type AttendanceLatenessResult = {
  onTime: boolean;
  lateMinutes: number;
};

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const JAKARTA_UTC_OFFSET = '+07:00';

export function parseSessionStartMs(
  sessionDate: string | null | undefined,
  sessionStartTime: string | null | undefined,
): number | null {
  if (typeof sessionDate !== 'string' || typeof sessionStartTime !== 'string') {
    return null;
  }
  const d = sessionDate.trim();
  const t = sessionStartTime.trim();
  const dMatch = DATE_RE.exec(d);
  const tMatch = TIME_RE.exec(t);
  if (!dMatch || !tMatch) return null;

  const year = Number(dMatch[1]);
  const month = Number(dMatch[2]);
  const day = Number(dMatch[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  const parsed = Date.parse(`${d}T${t}:00${JAKARTA_UTC_OFFSET}`);
  return Number.isFinite(parsed) ? parsed : null;
}

export function evaluateAttendanceLateness(params: {
  attendedAtMs: number;
  sessionDate?: string | null;
  sessionStartTime?: string | null;
  gracePeriodMinutes?: number | null;
}): AttendanceLatenessResult {
  const { attendedAtMs, sessionDate, sessionStartTime, gracePeriodMinutes } = params;
  const startMs = parseSessionStartMs(sessionDate, sessionStartTime);
  if (startMs === null || !Number.isFinite(attendedAtMs)) {
    return { onTime: true, lateMinutes: 0 };
  }

  const grace =
    typeof gracePeriodMinutes === 'number' &&
    Number.isFinite(gracePeriodMinutes) &&
    gracePeriodMinutes >= 0
      ? gracePeriodMinutes
      : 0;
  const graceDeadlineMs = startMs + grace * 60_000;

  if (attendedAtMs <= graceDeadlineMs) {
    return { onTime: true, lateMinutes: 0 };
  }

  const lateMinutes = Math.max(1, Math.ceil((attendedAtMs - startMs) / 60_000));
  return { onTime: false, lateMinutes };
}

export function signMockWebhookPayload(rawPayload: string, secret: string): string {
  const digest = crypto.createHmac('sha256', secret).update(rawPayload, 'utf8').digest('hex');
  return `sha256=${digest}`;
}

export function verifyMockWebhookSignature(params: {
  rawPayload: string;
  signatureHeader: string;
  secret: string;
}): boolean {
  const { rawPayload, signatureHeader, secret } = params;
  if (!rawPayload || !signatureHeader || !secret) {
    return false;
  }
  const normalizedProvided = signatureHeader.trim().toLowerCase();
  const expected = signMockWebhookPayload(rawPayload, secret);

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(normalizedProvided, 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export function mapMockGatewayStatus(transactionStatus: string): MockMappedStatus | null {
  const status = transactionStatus.trim().toLowerCase();
  if (status === 'success' || status === 'settlement') {
    return { paymentStatus: 'success', fineStatus: 'paid' };
  }
  if (status === 'failed' || status === 'deny' || status === 'cancel' || status === 'expire' || status === 'failure') {
    return { paymentStatus: 'failed', fineStatus: 'failed' };
  }
  if (status === 'pending') {
    return { paymentStatus: 'pending', fineStatus: 'pending' };
  }
  return null;
}

export function isAllowedPaymentTransition(
  currentStatus: unknown,
  nextStatus: 'pending' | 'success' | 'failed',
): boolean {
  if (currentStatus === 'success') {
    return false;
  }
  if (currentStatus === 'failed') {
    return false;
  }
  if (currentStatus === nextStatus) {
    return false;
  }
  return true;
}

export function isLocalSimulatorUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    return (
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === 'localhost' ||
      parsed.hostname === '::1' ||
      parsed.hostname === '10.0.2.2'
    );
  } catch {
    return false;
  }
}

export function buildPushMessage(
  type: 'fine.created' | 'payment.success' | 'payment.failed',
  sessionTitle: string,
  amount: number,
  refId: string,
): { title: string; body: string; data: Record<string, string> } {
  const formatted = `Rp${amount.toLocaleString('id-ID')}`;
  if (type === 'fine.created') {
    return {
      title: 'Tagihan Denda Keterlambatan',
      body: `Tagihan denda ${formatted} diterbitkan untuk sesi ${sessionTitle}.`,
      data: { type, fineId: refId },
    };
  }
  if (type === 'payment.success') {
    return {
      title: 'Pembayaran Denda Berhasil',
      body: `Pembayaran denda ${formatted} untuk sesi ${sessionTitle} telah diverifikasi.`,
      data: { type, orderId: refId },
    };
  }
  return {
    title: 'Pembayaran Denda Gagal',
    body: `Pembayaran denda ${formatted} untuk sesi ${sessionTitle} gagal atau kedaluwarsa.`,
    data: { type, orderId: refId },
  };
}
