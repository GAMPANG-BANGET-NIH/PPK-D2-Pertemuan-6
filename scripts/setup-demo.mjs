import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');

export const DEFAULT_DEMO_ROLE_PASSWORDS = {
  praktikan: 'kampuspraktikan1',
  asprak: 'kampusasprak1',
  aslab: 'kampusaslab1',
};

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
  const demoEnvPath = resolve(rootDir, '.env.demo');
  const clientEnvPath = resolve(rootDir, '.env.local');

  const createdDemo = upsertEnvKeys(
    demoEnvPath,
    [
      ['DEMO_FIREBASE_PROJECT_ID', 'demo-praktikum'],
      ['DEMO_PASSWORD_PRAKTIKAN', DEFAULT_DEMO_ROLE_PASSWORDS.praktikan],
      ['DEMO_PASSWORD_ASPRAK', DEFAULT_DEMO_ROLE_PASSWORDS.asprak],
      ['DEMO_PASSWORD_ASLAB', DEFAULT_DEMO_ROLE_PASSWORDS.aslab],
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

  return { createdDemo, createdClient };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  ensureDemoLocalEnv(REPO_ROOT);
  console.log('Konfigurasi demo lokal siap (.env.local, .env.demo); konfigurasi pembayaran terpisah (scripts/README.md).');
}
