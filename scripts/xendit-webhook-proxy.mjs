import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const path = '/xendit/webhook';
const target = 'http://127.0.0.1:5001/demo-praktikum/asia-southeast2/xenditPaymentWebhook';

export function createWebhookProxy(forward = fetch) {
  return createServer(async (req, res) => {
    if (req.url !== path || req.method !== 'POST') {
      res.writeHead(404).end();
      return;
    }
    const token = req.headers['x-callback-token'];
    if (typeof token !== 'string' || !token || token.length > 512) {
      res.writeHead(403).end();
      return;
    }
    try {
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 64 * 1024) {
          res.writeHead(413).end();
          return;
        }
        chunks.push(chunk);
      }
      const result = await forward(target, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15_000),
        headers: { 'content-type': 'application/json', 'x-callback-token': token },
        body: Buffer.concat(chunks),
      });
      res.writeHead(result.status).end();
    } catch {
      res.writeHead(502).end();
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createWebhookProxy().listen(4177, '127.0.0.1', () => {
    console.log(`Xendit webhook proxy: http://127.0.0.1:4177${path}`);
  });
}
