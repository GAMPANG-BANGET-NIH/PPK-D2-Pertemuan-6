const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const JAKARTA_UTC_OFFSET = '+07:00';

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function parseSessionStartMs(sessionDate, sessionStartTime) {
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

function evaluateAttendanceLateness(params) {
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

function isLocalSimulatorUrl(rawUrl) {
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

function buildPushMessage(type, sessionTitle, amount, refId) {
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

async function refreshLabFineDay(db, labId, date) {
  // Jakarta is UTC+7 year-round. Bucket fines by creation time, not webhook time.
  const day = new Date(date.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
  const start = new Date(`${day}T00:00:00+07:00`);
  const end = new Date(start.getTime() + 24 * 3600_000);
  const fines = db.collection('fines').where('labId', '==', labId)
    .where('createdAt', '>=', start).where('createdAt', '<', end);
  const ref = db.collection('laboratories').doc(labId).collection('fineDaily').doc(day);
  await db.runTransaction(async (tx) => {
    await tx.get(ref);
    const snapshot = await tx.get(fines);
    if (snapshot.empty) {
      tx.delete(ref);
      return;
    }
    const summary = { totalAmount: 0, paidAmount: 0, pendingAmount: 0, totalCount: 0 };
    for (const fine of snapshot.docs) {
      const { amount, status } = fine.data();
      if (!Number.isSafeInteger(amount) || amount < 0 || !['paid', 'pending', 'failed'].includes(status)) continue;
      summary.totalAmount += amount;
      summary.totalCount++;
      if (status === 'paid') summary.paidAmount += amount;
      else summary.pendingAmount += amount;
    }
    tx.set(ref, summary);
  });
}

function isPrivateIpv4(hostname) {
  const parts = hostname.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  return (
    parts[0] === 10 ||
    (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
    (parts[0] === 192 && parts[1] === 168)
  );
}

function isAllowedCorsOrigin(origin) {
  if (typeof origin !== 'string') return false;
  try {
    const parsed = new URL(origin);
    if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || parsed.origin !== origin) {
      return false;
    }
    return (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '[::1]' ||
      parsed.hostname === '::1' ||
      isPrivateIpv4(parsed.hostname)
    );
  } catch {
    return false;
  }
}

module.exports = { HttpError, parseSessionStartMs, evaluateAttendanceLateness, isLocalSimulatorUrl, isAllowedCorsOrigin, buildPushMessage, refreshLabFineDay };
