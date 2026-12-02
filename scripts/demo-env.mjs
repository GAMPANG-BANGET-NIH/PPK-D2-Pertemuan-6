import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import net from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveJava21Env } from './java-env.mjs';
import { ensureDemoLocalEnv } from './setup-demo.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');

function loadEnvIfPresent(filePath) {
  if (!existsSync(filePath)) return;
  const content = readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf('=');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim();
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

function waitForPort(host, port, timeoutMs = 60_000) {
  const started = Date.now();
  return new Promise((resolvePort, rejectPort) => {
    const probe = () => {
      const socket = net.connect({ host, port });
      socket.once('connect', () => {
        socket.destroy();
        resolvePort();
      });
      socket.once('error', () => {
        socket.destroy();
        if (Date.now() - started > timeoutMs) {
          rejectPort(new Error(`Timeout menunggu ${host}:${port}`));
          return;
        }
        setTimeout(probe, 400);
      });
    };
    probe();
  });
}

function runCommand(cmd, args, env) {
  return new Promise((resolveCmd, rejectCmd) => {
    const child = spawn(cmd, args, {
      cwd: REPO_ROOT,
      env,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    child.on('exit', (code) => {
      if (code === 0) resolveCmd();
      else rejectCmd(new Error(`${cmd} ${args.join(' ')} exited with code ${code}`));
    });
  });
}

async function main() {
  ensureDemoLocalEnv(REPO_ROOT);
  loadEnvIfPresent(resolve(REPO_ROOT, 'functions', '.env'));
  loadEnvIfPresent(resolve(REPO_ROOT, '.env.demo'));

  const projectId = process.env.DEMO_FIREBASE_PROJECT_ID || 'demo-praktikum';
  const dataDirName = '.emulator-data';
  const dataDir = resolve(REPO_ROOT, dataDirName);
  mkdirSync(dataDir, { recursive: true });

  if (!existsSync(resolve(REPO_ROOT, 'functions', 'node_modules'))) {
    console.log('0/4 Menginstal dependencies functions...');
    await runCommand('npm', ['--prefix', 'functions', 'install'], process.env);
  }

  console.log('1/4 Membangun Cloud Functions...');
  await runCommand('npm', ['--prefix', 'functions', 'run', 'build'], process.env);

  const useMock = process.env.PAYMENT_PROVIDER === 'mock';
  console.log(useMock ? '2/4 Menyalakan Mock Payment Gateway (127.0.0.1:4100)...' : '2/4 Pembayaran memakai Xendit Test Mode.');
  const gateway = useMock ? spawn('node', ['mock-gateway/server.mjs'], {
    cwd: REPO_ROOT,
    env: process.env,
    stdio: 'inherit',
  }) : null;

  console.log(`3/4 Menyalakan Firebase Emulator Suite (${projectId}) dengan persistensi .emulator-data...`);
  const emulatorEnv = resolveJava21Env(process.env);
  const emulatorArgs = [
    'emulators:start',
    '--only',
    'auth,firestore,functions',
    '--project',
    projectId,
    `--import=${dataDirName}`,
    `--export-on-exit=${dataDirName}`,
  ];
  const emulators = spawn('firebase', emulatorArgs, {
    cwd: REPO_ROOT,
    env: emulatorEnv,
    stdio: ['inherit', 'pipe', 'pipe'],
    shell: process.platform === 'win32',
  });

  let resolveReady;
  let rejectReady;
  const readyPromise = new Promise((res, rej) => {
    resolveReady = res;
    rejectReady = rej;
  });
  let outBuf = '';
  emulators.stdout.on('data', (chunk) => {
    process.stdout.write(chunk);
    outBuf += chunk.toString('utf8');
    if (outBuf.includes('All emulators ready!')) {
      resolveReady();
    }
    if (outBuf.length > 16384) outBuf = outBuf.slice(-8192);
  });
  emulators.stderr.on('data', (chunk) => {
    process.stderr.write(chunk);
  });
  emulators.once('exit', (code) => {
    rejectReady(new Error(`Emulators exited early with code ${code}`));
  });

  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log('\nMenyimpan data emulator dan mematikan service demo...');
    if (!emulators.killed) emulators.kill('SIGINT');
    if (gateway && !gateway.killed) gateway.kill('SIGTERM');
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  try {
    await Promise.all([
      ...(useMock ? [waitForPort('127.0.0.1', 4100, 30_000)] : []),
      readyPromise,
    ]);
    await Promise.all([
      waitForPort('127.0.0.1', 9099, 30_000),
      waitForPort('127.0.0.1', 8080, 30_000),
      waitForPort('127.0.0.1', 5001, 30_000),
    ]);

    console.log('4/4 Menjalankan seed emulator idempoten...');
    await runCommand('node', ['scripts/seed.mjs'], {
      ...process.env,
      FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
      FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
      FIREBASE_PROJECT_ID: projectId,
    });

    console.log('\nEnvironment demo siap!');
    console.log('- Auth Emulator     : http://127.0.0.1:9099');
    console.log('- Firestore Emulator: http://127.0.0.1:8080');
    console.log('- Functions Emulator: http://127.0.0.1:5001');
    if (useMock) console.log('- Mock Gateway      : http://127.0.0.1:4100');
    else console.log('- Payment Gateway   : Xendit Test Mode (lihat scripts/README.md)');
    console.log('- Emulator UI       : http://127.0.0.1:4000');
    console.log('Jalankan Expo di terminal lain: npx expo start -c');
    console.log('Tekan Ctrl+C untuk berhenti dan mengekspor data ke .emulator-data.\n');
  } catch (err) {
    console.error('Gagal memulai environment demo:', err);
    shutdown();
    process.exitCode = 1;
  }

  emulators.on('exit', (code) => {
    if (gateway && !gateway.killed) gateway.kill('SIGTERM');
    process.exit(code ?? 0);
  });
}

main();
