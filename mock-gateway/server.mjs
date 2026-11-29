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
    body { margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: #f1f5f9; color: #0f172a; padding: 16px; }
    .wrap { max-width: 460px; margin: 24px auto; background: #fff; border: 1px solid #cbd5e1; border-radius: 14px; overflow: hidden; }
    .banner { background: #fef3c7; color: #92400e; padding: 10px 16px; font-size: 12px; font-weight: 700; border-bottom: 1px solid #fcd34d; text-align: center; }
    .body { padding: 20px; }
    h1 { margin: 0 0 8px; font-size: 18px; color: #991b1b; }
    p { margin: 0 0 16px; font-size: 14px; line-height: 1.5; color: #334155; }
    .meta { font-size: 12px; color: #64748b; margin-bottom: 16px; }
    button { width: 100%; padding: 12px; border-radius: 10px; border: 1px solid #cbd5e1; background: #fff; color: #0f172a; font-weight: 600; cursor: pointer; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="banner">SIMULASI — Tidak menggunakan uang asli</div>
    <div class="body">
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(message)}</p>
      <div class="meta">Kode status: HTTP ${escapeHtml(statusCode)}</div>
      <button type="button" onclick="if (window.history.length > 1) window.history.back(); else window.close();">Kembali ke Aplikasi</button>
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
        : 'Menunggu Pembayaran';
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
    body { margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: #f1f5f9; color: #0f172a; padding: 12px; }
    .container { max-width: 480px; margin: 0 auto; display: flex; flex-direction: column; gap: 12px; }
    .sim-banner { background: #fef3c7; border: 1px solid #f59e0b; color: #92400e; padding: 10px 14px; border-radius: 10px; font-size: 13px; font-weight: 700; text-align: center; }
    .card { background: #ffffff; border: 1px solid #cbd5e1; border-radius: 12px; padding: 16px; display: flex; flex-direction: column; gap: 10px; }
    .brand { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .brand-title { font-size: 16px; font-weight: 700; color: #1e3a8a; }
    .badge { padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; }
    .st-wait { background: #eff6ff; color: #1d4ed8; }
    .st-ok { background: #dcfce7; color: #166534; }
    .st-fail { background: #fee2e2; color: #991b1b; }
    .row { display: flex; justify-content: space-between; gap: 12px; font-size: 13px; }
    .row .k { color: #64748b; }
    .row .v { color: #0f172a; font-weight: 600; text-align: right; word-break: break-word; }
    .amount-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; display: flex; justify-content: space-between; align-items: center; }
    .amount-val { font-size: 20px; font-weight: 800; color: #0f172a; }
    .section-title { font-size: 14px; font-weight: 700; margin: 0; color: #0f172a; }
    .methods { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .method-btn { padding: 10px 6px; border: 1px solid #cbd5e1; border-radius: 8px; background: #fff; font-size: 12px; font-weight: 600; cursor: pointer; color: #334155; }
    .method-btn.active { border-color: #1d4ed8; background: #eff6ff; color: #1d4ed8; }
    .instr { background: #f8fafc; border: 1px dashed #94a3b8; border-radius: 10px; padding: 12px; font-size: 13px; line-height: 1.5; color: #334155; }
    .qris-dummy { margin: 8px auto; width: 160px; height: 110px; border: 2px dashed #64748b; border-radius: 8px; display: flex; align-items: center; justify-content: center; text-align: center; font-size: 11px; font-weight: 700; color: #475569; padding: 8px; background: #fff; }
    .sim-panel { border-color: #93c5fd; background: #f8fbff; }
    .sim-actions { display: flex; flex-direction: column; gap: 8px; }
    .btn { padding: 12px 14px; border-radius: 10px; border: none; font-size: 14px; font-weight: 700; cursor: pointer; }
    .btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .btn-success { background: #15803d; color: #fff; }
    .btn-pending { background: #d97706; color: #fff; }
    .btn-failed { background: #b91c1c; color: #fff; }
    .btn-back { background: #fff; border: 1px solid #cbd5e1; color: #0f172a; font-weight: 600; }
    .feedback { font-size: 13px; padding: 10px 12px; border-radius: 8px; display: none; }
    .feedback.show { display: block; }
    .fb-ok { background: #dcfce7; color: #166534; }
    .fb-err { background: #fee2e2; color: #991b1b; }
    .fb-info { background: #eff6ff; color: #1e40af; }
  </style>
</head>
<body>
  <div class="container">
    <div class="sim-banner">SIMULASI — Tidak menggunakan uang asli</div>

    <div class="card">
      <div class="brand">
        <span class="brand-title">PrakPay Hosted Checkout</span>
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
        Simulator mengirim callback HTTP bertanda tangan HMAC-SHA256 ke webhook backend. Aplikasi praktikan diperbarui otomatis melalui backend.
      </div>
      <div class="sim-actions">
        <button type="button" class="btn btn-pending" onclick="triggerSim('pending')">Simulasi Pending</button>
        <button type="button" class="btn btn-success" onclick="triggerSim('success')">Simulasi Success (Lunas)</button>
        <button type="button" class="btn btn-failed" onclick="triggerSim('failed')">Simulasi Failed (Gagal)</button>
      </div>
      <div id="simFeedback" class="feedback"></div>
    </div>

    <button type="button" class="btn btn-back" onclick="handleBack()">Batal / Kembali ke Aplikasi</button>
  </div>

  <script>
    let selectedMethod = 'qris';
    const token = ${JSON.stringify(tx.token)};
    const vaCode = ${JSON.stringify(vaCode)};
    const walletRef = ${JSON.stringify(walletRef)};
    const amountText = ${JSON.stringify(formatRupiah(tx.amount))};

    function renderInstructions() {
      const box = document.getElementById('methodInstructions');
      if (selectedMethod === 'qris') {
        box.innerHTML = '<div><strong>Instruksi QRIS Simulasi:</strong></div>' +
          '<div class="qris-dummy">KODE QR SIMULASI<br/>TIDAK UNTUK PEMBAYARAN ASLI</div>' +
          '<div>Gunakan tombol simulator di bawah untuk menguji status Pending, Success, atau Failed sebesar <strong>' + amountText + '</strong>.</div>';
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

    async function triggerSim(status) {
      const fb = document.getElementById('simFeedback');
      const badge = document.getElementById('statusBadge');
      const buttons = document.querySelectorAll('.sim-actions button');
      buttons.forEach(b => b.disabled = true);
      fb.className = 'feedback show fb-info';
      fb.textContent = 'Mengirim webhook simulasi ' + status + ' ke backend...';

      try {
        const res = await fetch('/checkout/' + encodeURIComponent(token) + '/simulate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status, paymentType: selectedMethod })
        });
        const data = await res.json();
        if (!res.ok) {
          fb.className = 'feedback show fb-err';
          fb.textContent = data.message || 'Simulasi gagal diproses.';
          return;
        }

        if (status === 'success') {
          badge.className = 'badge st-ok';
          badge.textContent = 'Berhasil (Terverifikasi)';
          fb.className = 'feedback show fb-ok';
          fb.textContent = 'Webhook success diterima backend (HTTP ' + data.webhookHttpStatus + '). Silakan kembali ke aplikasi.';
        } else if (status === 'failed') {
          badge.className = 'badge st-fail';
          badge.textContent = 'Gagal / Kedaluwarsa';
          fb.className = 'feedback show fb-err';
          fb.textContent = 'Webhook failed diterima backend (HTTP ' + data.webhookHttpStatus + '). Anda dapat melakukan bayar ulang di aplikasi.';
        } else {
          badge.className = 'badge st-wait';
          badge.textContent = 'Menunggu Pembayaran';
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
      if (webhookRes.ok && tx.status === 'pending') {
        tx.status = status;
        tx.paymentType = paymentType;
        saveState();
      }

      sendJson(res, webhookRes.ok ? 200 : 502, {
        ok: webhookRes.ok,
        status,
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
