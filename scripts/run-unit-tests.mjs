import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

function collectTests(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const full = join(dir, entry.name);
    if (full === resolve('functions', 'lib')) continue;
    if (entry.isDirectory()) collectTests(full, out);
    else if (entry.isFile() && entry.name.endsWith('.test.mjs') && !full.endsWith('emulator-integration.test.mjs')) {
      out.push(full);
    }
  }
  return out;
}

const files = [
  ...collectTests(resolve('scripts')),
  ...collectTests(resolve('functions/src')),
  ...collectTests(resolve('mock-gateway')),
  ...collectTests(resolve('src')),
].sort();

const res = spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit' });
process.exit(res.status ?? 1);
