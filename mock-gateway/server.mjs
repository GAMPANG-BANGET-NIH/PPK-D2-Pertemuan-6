import crypto from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');

export function loadEnvFileIfPresent(filePath) {
  if (!existsSync(filePath)) return;
  const content = readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim();
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

export function isLocalLoopbackUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === 'localhost' ||
      parsed.hostname === '::1'
    );
  } catch {
    return false;
  }
}

export function signWebhookPayload(rawPayload, secret) {
  const digest = crypto.createHmac('sha256', secret).update(rawPayload, 'utf8').digest('hex');
  return `sha256=${digest}`;
}

export function resolveWebhookDecision({ requestedStatus, currentStatus, webhookOk, webhookBody }) {
  const body = webhookBody && typeof webhookBody === 'object' ? webhookBody : {};
  const ignored = Boolean(body.ignored);
  const deduplicated = Boolean(body.deduplicated);
  const backendStatus = typeof body.status === 'string' && body.status ? body.status : null;

  if (!webhookOk || body.ok === false) {
    return {
      accepted: false,
      ignored,
      deduplicated,
      actualStatus: currentStatus,
    };
  }
  if (ignored || deduplicated) {
    return {
      accepted: false,
      ignored,
      deduplicated,
      actualStatus: backendStatus ?? currentStatus,
    };
  }
  return {
    accepted: true,
    ignored: false,
    deduplicated: false,
    actualStatus: backendStatus ?? requestedStatus,
  };
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatRupiah(amount) {
  const rounded = Math.round(Number(amount) || 0);
  return `Rp${rounded.toLocaleString('id-ID')}`;
}

function timingSafeMatch(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function renderErrorPage(title, message, statusCode) {
  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)} — PrakPay Simulasi</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: #f3f6fa; color: #0f172a; padding: 0; }
    .hero { background: linear-gradient(180deg, #1852a6 0%, #0e326b 100%); color: #fff; padding: 22px 16px 28px; }
    .kicker { font-size: 11px; font-weight: 700; letter-spacing: 0.8px; opacity: 0.85; margin-bottom: 4px; }
    .hero-title { margin: 0; font-size: 20px; font-weight: 700; }
    .wrap { max-width: 460px; margin: -14px auto 24px; padding: 0 16px; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; }
    .banner { background: #fef3c7; color: #92400e; padding: 10px 16px; font-size: 12px; font-weight: 700; border-bottom: 1px solid #fcd34d; text-align: center; }
    .body { padding: 20px; }
    h1 { margin: 0 0 8px; font-size: 17px; color: #991b1b; }
    p { margin: 0 0 14px; font-size: 14px; line-height: 1.5; color: #334155; }
    .meta { font-size: 12px; color: #64748b; margin-bottom: 16px; }
    button { width: 100%; min-height: 48px; padding: 12px; border-radius: 12px; border: 1px solid #d2e3fc; background: #e8f0fe; color: #1852a6; font-weight: 700; cursor: pointer; }
  </style>
</head>
<body>
  <div class="hero">
    <div class="kicker">PRESENSI KAMPUS</div>
    <p class="hero-title">Checkout Simulasi</p>
  </div>
  <div class="wrap">
    <div class="card">
      <div class="banner">SIMULASI — Tidak menggunakan uang asli · Simulasi — tidak ada uang nyata</div>
      <div class="body">
        <h1>${escapeHtml(title)}</h1>
        <p>${escapeHtml(message)}</p>
        <div class="meta">Kode status: HTTP ${escapeHtml(statusCode)}</div>
        <button type="button" onclick="if (window.history.length > 1) window.history.back(); else window.close();">Kembali ke Aplikasi</button>
      </div>
    </div>
  </div>
</body>
</html>`;
}

export function renderCheckoutHtml(tx) {
  const statusLabel =
    tx.status === 'success'
      ? 'Berhasil (Terverifikasi)'
      : tx.status === 'failed'
        ? 'Gagal / Kedaluwarsa'
        : 'Menunggu Verifikasi';
  const statusClass =
    tx.status === 'success' ? 'st-ok' : tx.status === 'failed' ? 'st-fail' : 'st-wait';
  const sessionSchedule = [tx.classId, tx.sessionDate, tx.sessionTime].filter(Boolean).join(' · ') || 'Sesi Praktikum';
  const vaCode = `8808-0000-${String(tx.orderId).slice(-6).toUpperCase()}`;
  const walletRef = `SIM-WALLET-${String(tx.orderId).slice(-8).toUpperCase()}`;

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Checkout Simulasi — ${escapeHtml(tx.orderId)}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: #f3f6fa; color: #0f172a; padding-bottom: 24px; }
    .hero { background: linear-gradient(180deg, #1852a6 0%, #0e326b 100%); color: #fff; padding: 20px 16px 28px; }
    .hero-inner { max-width: 480px; margin: 0 auto; }
    .kicker { font-size: 11px; font-weight: 700; letter-spacing: 0.8px; color: #bfdbfe; margin-bottom: 4px; }
    .hero-title { margin: 0 0 4px; font-size: 21px; font-weight: 700; }
    .hero-sub { margin: 0; font-size: 13px; color: #dbeafe; }
    .container { max-width: 480px; margin: -14px auto 0; padding: 0 12px; display: flex; flex-direction: column; gap: 12px; }
    .sim-banner { background: #fef3c7; border: 1px solid #f59e0b; color: #92400e; padding: 10px 14px; border-radius: 12px; font-size: 12px; font-weight: 700; text-align: center; }
    .card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 16px; display: flex; flex-direction: column; gap: 10px; }
    .brand { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
    .brand-title { font-size: 15px; font-weight: 700; color: #102347; }
    .badge { padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; }
    .st-wait { background: #fef3c7; color: #92400e; }
    .st-ok { background: #dcfce7; color: #166534; }
    .st-fail { background: #fee2e2; color: #991b1b; }
    .row { display: flex; justify-content: space-between; gap: 12px; font-size: 13px; }
    .row .k { color: #64748b; }
    .row .v { color: #0f172a; font-weight: 600; text-align: right; word-break: break-word; }
    .amount-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; display: flex; justify-content: space-between; align-items: center; }
    .amount-val { font-size: 20px; font-weight: 800; color: #102347; }
    .section-title { font-size: 14px; font-weight: 700; margin: 0; color: #102347; }
    .methods { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .method-btn { min-height: 44px; padding: 10px 6px; border: 1px solid #cbd5e1; border-radius: 10px; background: #fff; font-size: 12px; font-weight: 600; cursor: pointer; color: #334155; }
    .method-btn.active { border-color: #1852a6; background: #e8f0fe; color: #1852a6; }
    .instr { background: #f8fafc; border: 1px dashed #94a3b8; border-radius: 12px; padding: 12px; font-size: 13px; line-height: 1.5; color: #334155; }
    .qris-dummy { margin: 8px auto; width: 160px; height: 110px; border: 2px dashed #64748b; border-radius: 8px; display: flex; align-items: center; justify-content: center; text-align: center; font-size: 11px; font-weight: 700; color: #475569; padding: 8px; background: #fff; }
    .sim-panel { border-color: #bfdbfe; background: #ffffff; }
    .sim-actions { display: flex; flex-direction: column; gap: 8px; }
    .btn { min-height: 48px; padding: 12px 14px; border-radius: 12px; border: none; font-size: 14px; font-weight: 700; cursor: pointer; }
    .btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .btn-success { background: #1852a6; color: #fff; }
    .btn-pending { background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; }
    .btn-failed { background: #e8f0fe; color: #1852a6; border: 1px solid #d2e3fc; }
    .btn-back { background: #fff; border: 1px solid #cbd5e1; color: #0f172a; font-weight: 600; }
    .feedback { font-size: 13px; padding: 10px 12px; border-radius: 10px; display: none; line-height: 1.45; }
    .feedback.show { display: block; }
    .fb-ok { background: #dcfce7; color: #166534; }
    .fb-err { background: #fee2e2; color: #991b1b; }
    .fb-warn { background: #fef3c7; color: #92400e; }
    .fb-info { background: #eff6ff; color: #1e40af; }
  </style>
</head>
<body>
  <div class="hero">
    <div class="hero-inner">
      <div class="kicker">PRESENSI KAMPUS</div>
      <h1 class="hero-title">Checkout Simulasi</h1>
      <p class="hero-sub">Simulasi — tidak ada uang nyata</p>
    </div>
  </div>
  <div class="container">
    <div class="sim-banner">SIMULASI — Tidak menggunakan uang asli · Simulasi — tidak ada uang nyata</div>

    <div class="card">
      <div class="brand">
        <span class="brand-title">Ringkasan Tagihan</span>
        <span id="statusBadge" class="badge ${statusClass}">${escapeHtml(statusLabel)}</span>
      </div>
      <div class="row"><span class="k">Nama Tagihan</span><span class="v">Denda Keterlambatan — ${escapeHtml(tx.sessionTitle)}</span></div>
      <div class="row"><span class="k">Sesi Praktikum</span><span class="v">${escapeHtml(sessionSchedule)}</span></div>
      <div class="row"><span class="k">Praktikan</span><span class="v">${escapeHtml(tx.studentName)}</span></div>
      <div class="row"><span class="k">Order ID</span><span class="v">${escapeHtml(tx.orderId)}</span></div>
      <div class="amount-box">
        <span style="font-size:13px;color:#475569;font-weight:600;">Total Pembayaran</span>
        <span class="amount-val">${escapeHtml(formatRupiah(tx.amount))}</span>
      </div>
    </div>

    <div class="card">
      <p class="section-title">Pilih Metode Pembayaran Simulasi</p>
      <div class="methods">
        <button type="button" class="method-btn active" data-method="qris">QRIS</button>
        <button type="button" class="method-btn" data-method="virtual_account">Virtual Account</button>
        <button type="button" class="method-btn" data-method="ewallet">E-Wallet</button>
      </div>
      <div id="methodInstructions" class="instr"></div>
    </div>

    <div class="card sim-panel">
      <p class="section-title">Panel Kontrol Simulator Gateway</p>
      <div style="font-size:12px;color:#475569;line-height:1.4;">
        Status akhir pembayaran hanya ditentukan oleh verifikasi webhook di backend, bukan tombol ini.
      </div>
      <div class="sim-actions">
        <button type="button" class="btn btn-success" onclick="triggerSim('success')">Simulasikan berhasil</button>
        <button type="button" class="btn btn-failed" onclick="triggerSim('failed')">Simulasikan gagal</button>
        <button type="button" class="btn btn-pending" onclick="triggerSim('pending')">Simulasikan tetap menunggu</button>
      </div>
      <div id="simFeedback" class="feedback"></div>
    </div>

    <button type="button" class="btn btn-back" onclick="handleBack()">Kembali ke Aplikasi</button>
  </div>

  <script>
    let selectedMethod = 'qris';
    const token = ${JSON.stringify(tx.token)};
    const vaCode = ${JSON.stringify(vaCode)};
    const walletRef = ${JSON.stringify(walletRef)};
    const amountText = ${JSON.stringify(formatRupiah(tx.amount))};

    function applyBadgeForStatus(actualStatus) {
      const badge = document.getElementById('statusBadge');
      if (actualStatus === 'success') {
        badge.className = 'badge st-ok';
        badge.textContent = 'Berhasil (Terverifikasi)';
      } else if (actualStatus === 'failed') {
        badge.className = 'badge st-fail';
        badge.textContent = 'Gagal / Kedaluwarsa';
      } else {
        badge.className = 'badge st-wait';
        badge.textContent = 'Menunggu Verifikasi';
      }
    }

    function renderInstructions() {
      const box = document.getElementById('methodInstructions');
      if (selectedMethod === 'qris') {
        box.innerHTML = '<div><strong>Instruksi QRIS Simulasi:</strong></div>' +
          '<div class="qris-dummy">KODE QR SIMULASI<br/>TIDAK UNTUK PEMBAYARAN ASLI</div>' +
          '<div>Gunakan tombol simulator di bawah untuk menguji status sebesar <strong>' + amountText + '</strong>.</div>';
      } else if (selectedMethod === 'virtual_account') {
        box.innerHTML = '<div><strong>Instruksi Virtual Account Simulasi:</strong></div>' +
          '<div>Nomor VA Simulasi: <code>' + vaCode + '</code></div>' +
          '<div>Nominal: <strong>' + amountText + '</strong>. Jangan masukkan rekening asli, PIN, atau OTP.</div>';
      } else {
        box.innerHTML = '<div><strong>Instruksi E-Wallet Simulasi:</strong></div>' +
          '<div>ID Referensi Simulasi: <code>' + walletRef + '</code></div>' +
          '<div>Nominal: <strong>' + amountText + '</strong>. Tidak memerlukan login dompet digital asli atau OTP.</div>';
      }
    }

    document.querySelectorAll('.method-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedMethod = btn.getAttribute('data-method') || 'qris';
        document.querySelectorAll('.method-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        renderInstructions();
      });
    });

    async function triggerSim(requestedStatus) {
      const fb = document.getElementById('simFeedback');
      const buttons = document.querySelectorAll('.sim-actions button');
      buttons.forEach(b => b.disabled = true);
      fb.className = 'feedback show fb-info';
      fb.textContent = 'Mengirim webhook simulasi ' + requestedStatus + ' ke backend...';

      try {
        const res = await fetch('/checkout/' + encodeURIComponent(token) + '/simulate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: requestedStatus, paymentType: selectedMethod })
        });
        const data = await res.json();
        if (!res.ok || data.ok === false) {
          fb.className = 'feedback show fb-err';
          fb.textContent = data.message || 'Simulasi gagal diproses oleh backend.';
          return;
        }

        const actualStatus = data.status || 'pending';
        applyBadgeForStatus(actualStatus);

        if (data.ignored || data.deduplicated) {
          fb.className = 'feedback show fb-warn';
          fb.textContent =
            'Webhook diterima namun ' +
            (data.deduplicated ? 'duplikat (sudah diproses)' : 'diabaikan oleh backend') +
            '. Status transaksi aktual: ' + actualStatus + '.';
          return;
        }

        if (actualStatus === 'success') {
          fb.className = 'feedback show fb-ok';
          fb.textContent = 'Webhook success diterima backend (HTTP ' + data.webhookHttpStatus + '). Silakan kembali ke aplikasi.';
        } else if (actualStatus === 'failed') {
          fb.className = 'feedback show fb-err';
          fb.textContent = 'Webhook failed diterima backend (HTTP ' + data.webhookHttpStatus + '). Anda dapat melakukan bayar ulang di aplikasi.';
        } else {
          fb.className = 'feedback show fb-info';
          fb.textContent = 'Status tetap pending (HTTP ' + data.webhookHttpStatus + '). Tagihan belum lunas.';
        }
      } catch (err) {
        fb.className = 'feedback show fb-err';
        fb.textContent = 'Gagal menghubungi server simulator.';
      } finally {
        buttons.forEach(b => b.disabled = false);
      }
    }

    function handleBack() {
      if (window.history.length > 1) {
        window.history.back();
        return;
      }
      window.close();
      const fb = document.getElementById('simFeedback');
      fb.className = 'feedback show fb-info';
      fb.textContent = 'Silakan tutup tab browser ini untuk kembali ke aplikasi Expo.';
    }

    renderInstructions();
  </script>
</body>
</html>`;
}

export function createMockGatewayApp(options = {}) {
  const gatewaySecret = options.gatewaySecret ?? process.env.MOCK_GATEWAY_SECRET ?? '';
  const webhookSecret = options.webhookSecret ?? process.env.MOCK_WEBHOOK_SECRET ?? '';
  const simulatorEnabled =
    options.simulatorEnabled ?? process.env.MOCK_PAYMENT_SIMULATOR_ENABLED === 'true';
  const stateFile =
    options.stateFile ?? resolve(REPO_ROOT, '.emulator-data', 'mock-gateway-state.json');

  if (!simulatorEnabled) {
    throw new Error('Mock Payment Simulator dinonaktifkan. Hanya aktif pada lingkungan emulator lokal.');
  }
  if (!gatewaySecret || !webhookSecret) {
    throw new Error('MOCK_GATEWAY_SECRET dan MOCK_WEBHOOK_SECRET wajib dikonfigurasi di backend.');
  }

  const transactionsByToken = new Map();
  const tokenByOrderId = new Map();

  function loadState() {
    if (!stateFile || !existsSync(stateFile)) return;
    try {
      const raw = JSON.parse(readFileSync(stateFile, 'utf8'));
      if (Array.isArray(raw.transactions)) {
        for (const tx of raw.transactions) {
          if (tx && typeof tx.token === 'string' && typeof tx.orderId === 'string') {
            transactionsByToken.set(tx.token, tx);
            tokenByOrderId.set(tx.orderId, tx.token);
          }
        }
      }
    } catch {
      // Ignore corrupt local cache
    }
  }

  function saveState() {
    if (!stateFile) return;
    mkdirSync(dirname(stateFile), { recursive: true });
    writeFileSync(
      stateFile,
      JSON.stringify({ transactions: Array.from(transactionsByToken.values()) }, null, 2),
      'utf8',
    );
  }

  loadState();

  function readJsonBody(req) {
    return new Promise((resolveBody, rejectBody) => {
      const chunks = [];
      let total = 0;
      req.on('data', (chunk) => {
        total += chunk.length;
        if (total > 256 * 1024) {
          rejectBody(new Error('Payload too large'));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        try {
          const text = Buffer.concat(chunks).toString('utf8');
          resolveBody(text ? JSON.parse(text) : {});
        } catch {
          rejectBody(new Error('Invalid JSON'));
        }
      });
      req.on('error', rejectBody);
    });
  }

  function sendJson(res, statusCode, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(statusCode, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(body);
  }

  function sendHtml(res, statusCode, html) {
    res.writeHead(statusCode, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(html);
  }

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
    const pathname = reqUrl.pathname;

    if (req.method === 'GET' && pathname === '/health') {
      sendJson(res, 200, { ok: true, simulator: true, emulatorOnly: true });
      return;
    }

    const txLookupMatch = /^\/api\/transactions\/([a-f0-9]+)$/.exec(pathname);
    if (req.method === 'GET' && txLookupMatch) {
      const providedSecret = String(req.headers['x-gateway-secret'] || '');
      if (!timingSafeMatch(providedSecret, gatewaySecret)) {
        sendJson(res, 403, { ok: false, message: 'Unauthorized gateway request' });
        return;
      }
      const tx = transactionsByToken.get(txLookupMatch[1]);
      if (!tx) {
        sendJson(res, 404, { exists: false });
        return;
      }
      sendJson(res, 200, {
        exists: true,
        orderId: tx.orderId,
        status: tx.status,
        expired: Date.now() > tx.expiresAt,
        expiresAt: tx.expiresAt,
      });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/transactions') {
      const providedSecret = String(req.headers['x-gateway-secret'] || '');
      if (!timingSafeMatch(providedSecret, gatewaySecret)) {
        sendJson(res, 403, { ok: false, message: 'Unauthorized gateway request' });
        return;
      }

      let body;
      try {
        body = await readJsonBody(req);
      } catch {
        sendJson(res, 400, { ok: false, message: 'Invalid JSON body' });
        return;
      }

      const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
      const fineId = typeof body.fineId === 'string' ? body.fineId.trim() : '';
      const amount = typeof body.amount === 'number' ? Math.round(body.amount) : 0;
      const webhookUrl = typeof body.webhookUrl === 'string' ? body.webhookUrl.trim() : '';
      const publicBaseUrl =
        typeof body.publicBaseUrl === 'string' && body.publicBaseUrl.trim()
          ? body.publicBaseUrl.trim().replace(/\/+$/, '')
          : `http://${req.headers.host || '127.0.0.1:4100'}`;
      const ttlSeconds =
        typeof body.ttlSeconds === 'number' && body.ttlSeconds > 0 ? body.ttlSeconds : 900;

      if (!orderId || !fineId || amount <= 0 || !isLocalLoopbackUrl(webhookUrl)) {
        sendJson(res, 400, {
          ok: false,
          message: 'Parameter transaksi tidak valid atau webhookUrl bukan endpoint lokal.',
        });
        return;
      }

      const token = crypto.randomBytes(24).toString('hex');
      const now = Date.now();
      const expiresAt = now + ttlSeconds * 1000;
      const checkoutUrl = `${publicBaseUrl}/checkout/${token}`;

      const tx = {
        token,
        orderId,
        fineId,
        amount,
        sessionTitle: typeof body.sessionTitle === 'string' ? body.sessionTitle : 'Denda Keterlambatan',
        classId: typeof body.classId === 'string' ? body.classId : '',
        sessionDate: typeof body.sessionDate === 'string' ? body.sessionDate : '',
        sessionTime: typeof body.sessionTime === 'string' ? body.sessionTime : '',
        studentName: typeof body.studentName === 'string' ? body.studentName : 'Praktikan',
        webhookUrl,
        status: 'pending',
        paymentType: null,
        createdAt: now,
        expiresAt,
      };

      transactionsByToken.set(token, tx);
      tokenByOrderId.set(orderId, token);
      saveState();

      sendJson(res, 201, { token, checkoutUrl, expiresAt });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/simulator/expire') {
      const providedSecret = String(req.headers['x-gateway-secret'] || '');
      if (!timingSafeMatch(providedSecret, gatewaySecret)) {
        sendJson(res, 403, { ok: false, message: 'Unauthorized' });
        return;
      }
      let body;
      try {
        body = await readJsonBody(req);
      } catch {
        sendJson(res, 400, { ok: false, message: 'Invalid JSON' });
        return;
      }
      const token =
        typeof body.token === 'string'
          ? body.token
          : typeof body.orderId === 'string'
            ? tokenByOrderId.get(body.orderId)
            : null;
      const tx = token ? transactionsByToken.get(token) : null;
      if (!tx) {
        sendJson(res, 404, { ok: false, message: 'Token tidak ditemukan' });
        return;
      }
      tx.expiresAt = Date.now() - 1000;
      saveState();
      sendJson(res, 200, { ok: true, expired: true });
      return;
    }

    const checkoutMatch = /^\/checkout\/([a-f0-9]+)$/.exec(pathname);
    if (req.method === 'GET' && checkoutMatch) {
      const token = checkoutMatch[1];
      const tx = transactionsByToken.get(token);
      if (!tx) {
        sendHtml(
          res,
          404,
          renderErrorPage(
            'Token Checkout Tidak Valid',
            'Halaman pembayaran tidak ditemukan atau token checkout tidak sah.',
            404,
          ),
        );
        return;
      }
      if (Date.now() > tx.expiresAt) {
        sendHtml(
          res,
          410,
          renderErrorPage(
            'Sesi Checkout Kedaluwarsa',
            'Masa berlaku token checkout telah berakhir. Silakan kembali ke halaman Tagihan di aplikasi untuk membuat transaksi baru.',
            410,
          ),
        );
        return;
      }
      sendHtml(res, 200, renderCheckoutHtml(tx));
      return;
    }

    const simulateMatch = /^\/checkout\/([a-f0-9]+)\/simulate$/.exec(pathname);
    if (req.method === 'POST' && simulateMatch) {
      const token = simulateMatch[1];
      const tx = transactionsByToken.get(token);
      if (!tx) {
        sendJson(res, 404, { ok: false, message: 'Token checkout tidak valid.' });
        return;
      }
      if (Date.now() > tx.expiresAt) {
        sendJson(res, 410, { ok: false, message: 'Token checkout sudah kedaluwarsa.' });
        return;
      }

      let body;
      try {
        body = await readJsonBody(req);
      } catch {
        sendJson(res, 400, { ok: false, message: 'Payload simulasi tidak valid.' });
        return;
      }

      const status = typeof body.status === 'string' ? body.status.trim().toLowerCase() : '';
      const paymentType =
        body.paymentType === 'qris' ||
        body.paymentType === 'virtual_account' ||
        body.paymentType === 'ewallet'
          ? body.paymentType
          : 'qris';

      if (status !== 'pending' && status !== 'success' && status !== 'failed') {
        sendJson(res, 400, { ok: false, message: 'Status simulasi harus pending, success, atau failed.' });
        return;
      }

      const webhookPayload = {
        eventId: `evt-${crypto.randomUUID()}`,
        orderId: tx.orderId,
        fineId: tx.fineId,
        grossAmount: tx.amount,
        currency: 'IDR',
        transactionStatus: status,
        paymentType,
        transactionTime: new Date().toISOString(),
      };
      const rawWebhookBody = JSON.stringify(webhookPayload);
      const signature = signWebhookPayload(rawWebhookBody, webhookSecret);

      const webhookRes = await fetch(tx.webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Mock-Signature': signature,
        },
        body: rawWebhookBody,
      });

      const webhookBody = await webhookRes.json().catch(() => ({}));
      const decision = resolveWebhookDecision({
        requestedStatus: status,
        currentStatus: tx.status,
        webhookOk: webhookRes.ok,
        webhookBody,
      });

      if (decision.accepted && tx.status === 'pending') {
        tx.status = decision.actualStatus;
        tx.paymentType = paymentType;
        saveState();
      } else if (decision.ignored && decision.actualStatus && decision.actualStatus !== tx.status) {
        tx.status = decision.actualStatus;
        saveState();
      }

      sendJson(res, webhookRes.ok ? 200 : 502, {
        ok: webhookRes.ok,
        accepted: decision.accepted,
        ignored: decision.ignored,
        deduplicated: decision.deduplicated,
        requestedStatus: status,
        status: decision.actualStatus,
        webhookHttpStatus: webhookRes.status,
        webhookResponse: webhookBody,
      });
      return;
    }

    if (pathname.startsWith('/checkout/')) {
      sendHtml(
        res,
        404,
        renderErrorPage(
          'Token Checkout Tidak Valid',
          'Token checkout tidak dikenali atau format tautan tidak sah.',
          404,
        ),
      );
      return;
    }

    sendJson(res, 404, { ok: false, message: 'Not Found' });
  });

  return {
    server,
    transactionsByToken,
    tokenByOrderId,
  };
}

function main() {
  loadEnvFileIfPresent(resolve(REPO_ROOT, 'functions', '.env'));
  loadEnvFileIfPresent(resolve(REPO_ROOT, '.env.demo'));

  const port = Number(process.env.MOCK_GATEWAY_PORT || 4100);
  const host = process.env.MOCK_GATEWAY_HOST || '127.0.0.1';
  const { server } = createMockGatewayApp();

  server.listen(port, host, () => {
    console.log(`Mock Payment Gateway & Simulator listening on http://${host}:${port}`);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
