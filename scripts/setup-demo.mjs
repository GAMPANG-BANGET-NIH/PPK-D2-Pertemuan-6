import crypto from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');

function upsertEnvKeys(filePath, entries, commentHeader) {
  let current = existsSync(filePath) ? readFileSync(filePath, 'utf8') : commentHeader;
  let changed = !existsSync(filePath);
  for (const [key, val] of entries) {
    if (!new RegExp(`^${key}=`, 'm').test(current)) {
      current = `${current.trimEnd()}\n${key}=${val}\n`;
      changed = true;
    }
  }
  if (changed) {
    mkdirSync(dirname(filePath), { recursive: true });
    writeFileSync(filePath, current, 'utf8');
  }
  return changed;
}

export function ensureDemoLocalEnv(rootDir = REPO_ROOT) {
  const gwSecret = crypto.randomBytes(32).toString('hex');
  const whSecret = crypto.randomBytes(32).toString('hex');
  // Password demo TETAP untuk emulator lokal agar seluruh tim memakai kredensial yang sama.
  // Hanya berlaku saat seed membuat akun baru; bukan credential produksi.
  const demoPasswords = {
    fallback: 'kampuspraktikan1',
    aslab: 'kampusaslab1',
    asprak: 'kampusasprak1',
    praktikan: 'kampuspraktikan1',
  };

  const functionsEnvPath = resolve(rootDir, 'functions', '.env');
  const demoEnvPath = resolve(rootDir, '.env.demo');
  const clientEnvPath = resolve(rootDir, '.env.local');

  const createdFunctions = upsertEnvKeys(
    functionsEnvPath,
    [
      ['MOCK_GATEWAY_URL', 'http://127.0.0.1:4100'],
      ['MOCK_GATEWAY_PUBLIC_URL', 'http://127.0.0.1:4100'],
      ['MOCK_GATEWAY_SECRET', gwSecret],
      ['MOCK_WEBHOOK_SECRET', whSecret],
      ['MOCK_PAYMENT_SIMULATOR_ENABLED', 'true'],
      ['MOCK_CHECKOUT_TTL_SECONDS', '900'],
    ],
    '# Local emulator secrets (auto-generated, gitignored)\n',
  );

  const createdDemo = upsertEnvKeys(
    demoEnvPath,
    [
      ['DEMO_FIREBASE_PROJECT_ID', 'demo-praktikum'],
      ['DEMO_SEED_PASSWORD', demoPasswords.fallback],
      ['DEMO_SEED_PASSWORD_ASLAB', demoPasswords.aslab],
      ['DEMO_SEED_PASSWORD_ASPRAK', demoPasswords.asprak],
      ['DEMO_SEED_PASSWORD_PRAKTIKAN', demoPasswords.praktikan],
      ['MOCK_GATEWAY_PORT', '4100'],
      ['MOCK_GATEWAY_HOST', '127.0.0.1'],
    ],
    '# Local demo runner config (auto-generated, gitignored)\n',
  );

  const createdClient = upsertEnvKeys(
    clientEnvPath,
    [
      ['EXPO_PUBLIC_FIREBASE_FUNCTIONS_REGION', 'asia-southeast2'],
      ['EXPO_PUBLIC_USE_FIREBASE_EMULATOR', 'true'],
      ['EXPO_PUBLIC_FIREBASE_EMULATOR_PROJECT_ID', 'demo-praktikum'],
      ['EXPO_PUBLIC_FIREBASE_EMULATOR_HOST', ''],
    ],
    '# Local Expo Firebase Emulator config (auto-generated, gitignored)\n',
  );

  return { createdFunctions, createdDemo, createdClient };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  ensureDemoLocalEnv(REPO_ROOT);
  console.log('Konfigurasi demo lokal siap (.env.local, .env.demo, functions/.env; secret tidak dicetak).');
}
