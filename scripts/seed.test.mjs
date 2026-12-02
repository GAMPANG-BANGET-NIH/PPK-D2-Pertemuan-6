import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  assertEmulatorSeedEnv,
  buildDemoSeedData,
  LOCAL_DEMO_ROLE_PASSWORDS,
  resolveDemoRolePasswords,
  seedMissing,
} from './seed.mjs';
import { ensureDemoLocalEnv } from './setup-demo.mjs';

test('assertEmulatorSeedEnv stops seed when emulator env is absent or non-local', () => {
  assert.throws(() => assertEmulatorSeedEnv({}), /konfigurasi Firebase Emulator tidak aktif/);
  assert.throws(
    () =>
      assertEmulatorSeedEnv({
        FIRESTORE_EMULATOR_HOST: 'firestore.googleapis.com:443',
        FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
      }),
    /bukan emulator lokal/,
  );
  assert.doesNotThrow(() =>
    assertEmulatorSeedEnv({
      FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
      FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
    }),
  );
});

test('rerun preserves existing records and creates no duplicates', async () => {
  const users = new Map();
  const docs = new Map();
  const store = {
    async ensureAccount(account) {
      if (!users.has(account.email)) users.set(account.email, { uid: `uid-${users.size}` });
      return users.get(account.email).uid;
    },
    async createIfMissing(path, data) { if (!docs.has(path)) docs.set(path, data); },
  };
  const data = {
    accounts: [
      { email: 'rina@praktikum.test', name: 'Asisten Rina', role: 'asprak', classId: null },
      { email: 'aslab@praktikum.test', name: 'Aslab Koordinator', role: 'aslab', classId: null },
    ],
    classes: [{ id: 'SI-5A', name: 'SI-5A' }],
    schedules: [],
    sessions: [],
  };
  await seedMissing(data, store);
  docs.get('classes/SI-5A').name = 'Keep live value';
  await seedMissing(data, store);
  assert.equal(users.size, 2);
  assert.equal(docs.size, 3);
  assert.equal(docs.get('classes/SI-5A').name, 'Keep live value');
  assert.equal(docs.get('users/uid-0').role, 'asprak');
  assert.equal(docs.get('users/uid-1').role, 'aslab');
});

test('buildDemoSeedData includes aslab, asprak, praktikan, labs, and fine seed with role demo passwords', () => {
  const rolePasswords = resolveDemoRolePasswords({});
  assert.deepEqual(rolePasswords, {
    praktikan: 'kampuspraktikan1',
    asprak: 'kampusasprak1',
    aslab: 'kampusaslab1',
  });
  for (const pwd of Object.values(LOCAL_DEMO_ROLE_PASSWORDS)) {
    assert.ok(pwd.length >= 12);
  }

  const demo = buildDemoSeedData(rolePasswords);
  const roles = new Set(demo.accounts.map((a) => a.role));
  assert.deepEqual(roles, new Set(['aslab', 'asprak', 'praktikan']));
  assert.equal(demo.accounts.find((a) => a.role === 'aslab')?.password, 'kampusaslab1');
  assert.equal(demo.accounts.find((a) => a.role === 'asprak')?.password, 'kampusasprak1');
  for (const acc of demo.accounts.filter((a) => a.role === 'praktikan')) {
    assert.equal(acc.password, 'kampuspraktikan1');
  }
  assert.ok(demo.laboratories.length >= 2);
  assert.ok(demo.fines.length >= 1);
  assert.equal(demo.fines[0].labId, 'lab-2');
});

test('ensureDemoLocalEnv creates cryptographic local secrets without overwriting existing online keys', () => {
  const dir = mkdtempSync(join(tmpdir(), 'demo-setup-'));
  try {
    writeFileSync(join(dir, '.env.local'), 'EXPO_PUBLIC_FIREBASE_PROJECT_ID=existing-online\n', 'utf8');
    // ensure functions dir exists
    const res = ensureDemoLocalEnv(dir);
    assert.equal(res.createdFunctions, true);
    assert.equal(res.createdDemo, true);
    assert.equal(existsSync(join(dir, 'functions', '.env')), true);
    assert.equal(existsSync(join(dir, '.env.demo')), true);
    const clientEnv = readFileSync(join(dir, '.env.local'), 'utf8');
    assert.ok(clientEnv.includes('EXPO_PUBLIC_FIREBASE_PROJECT_ID=existing-online'));
    assert.ok(clientEnv.includes('EXPO_PUBLIC_USE_FIREBASE_EMULATOR=true'));
    const demoEnv = readFileSync(join(dir, '.env.demo'), 'utf8');
    assert.ok(demoEnv.includes('DEMO_PASSWORD_PRAKTIKAN=kampuspraktikan1'));
    assert.ok(demoEnv.includes('DEMO_PASSWORD_ASPRAK=kampusasprak1'));
    assert.ok(demoEnv.includes('DEMO_PASSWORD_ASLAB=kampusaslab1'));
    const fnEnv = readFileSync(join(dir, 'functions', '.env'), 'utf8');
    assert.match(fnEnv, /MOCK_GATEWAY_SECRET=[a-f0-9]{64}/);
    assert.match(fnEnv, /MOCK_WEBHOOK_SECRET=[a-f0-9]{64}/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
