import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
  for (const malformed of ['localhost', '127.0.0.1:0', '127.0.0.1:8080/path']) {
    assert.throws(() => assertEmulatorSeedEnv({
      FIRESTORE_EMULATOR_HOST: malformed,
      FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
    }), /bukan emulator lokal/, malformed);
  }
  assert.doesNotThrow(() =>
    assertEmulatorSeedEnv({
      FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
      FIREBASE_AUTH_EMULATOR_HOST: 'localhost:9099',
    }),
  );
});

test('online seed CLI refuses fixture identities or public passwords before Firebase setup', () => {
  const dir = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'demo-seed-guard-'));
  try {
    mkdirSync(join(dir, 'scripts'));
    const script = join(dir, 'scripts', 'seed.mjs');
    copyFileSync(new URL('./seed.mjs', import.meta.url), script);
    const seedFile = join(dir, 'seed.json');
    const fixtures = [
      ['ASLAB@EMULATOR.PRAKTIKUM.TEST', 'other-test-password'],
      ...['Emulator-Only-Demo!1', ...Object.values(LOCAL_DEMO_ROLE_PASSWORDS)].map(password => ['demo@example.test', password]),
    ];
    for (const [i, [email, password]] of fixtures.entries()) {
      writeFileSync(seedFile, JSON.stringify({
        accounts: [{ email, password, name: 'Contoh', role: 'aslab', classId: null }],
        classes: [], schedules: [], sessions: [],
      }));
      const result = spawnSync(process.execPath, [script, ...(i % 2 ? [] : ['--allow-online'])], {
        cwd: dir, encoding: 'utf8', timeout: 5000,
        env: {
          SystemRoot: process.env.SystemRoot,
          FIREBASE_PROJECT_ID: 'demo-seed-guard',
          SEED_DATA_FILE: seedFile,
          GOOGLE_APPLICATION_CREDENTIALS: join(dir, 'not-created.json'),
          ALLOW_ONLINE_SEED: i % 2 ? 'true' : 'false',
        },
      });
      assert.equal(result.status, 1);
      assert.match(result.stderr, /Akun atau password fixture emulator tidak boleh dipakai untuk seed online/);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

function fixtureStore() {
  const users = new Map();
  const docs = new Map();
  return {
    users, docs,
    async ensureAccount(account) {
      if (!users.has(account.email)) users.set(account.email, { uid: `uid-${users.size}` });
      return users.get(account.email).uid;
    },
    async createIfMissing(path, data, unlessExists) {
      if (!docs.has(path) && !docs.has(unlessExists)) docs.set(path, data);
    },
  };
}

test('rerun preserves existing records and creates no duplicates', async () => {
  const store = fixtureStore();
  const { users, docs } = store;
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
  for (const acc of demo.accounts.filter((a) => a.role === 'praktikan' && a.email.endsWith('@praktikum.test'))) {
    assert.equal(acc.password, 'kampuspraktikan1');
  }
  assert.ok(demo.laboratories.length >= 2);
  assert.ok(demo.fines.length >= 1);
  assert.equal(demo.fines[0].labId, 'lab-2');
});

test('SI-5C calendar offers 0, 1, 3 and 4 same-class sessions on distinct days with lab and creator links', async () => {
  const data = buildDemoSeedData('legacy-override-for-tests');
  const student = data.accounts.find(a => a.email === 'praktikan@emulator.praktikum.test');
  const coordinator = data.accounts.find(a => a.email === 'aslab@emulator.praktikum.test');
  assert.equal(student?.classId, 'SI-5C');
  assert.ok(data.classes.some(c => c.id === student.classId));
  assert.equal(coordinator?.role, 'aslab');
  const classSessions = data.sessions.filter(s => s.classId === student.classId);
  const expected = { '2026-12-08': 0, '2026-12-01': 1, '2026-12-02': 3, '2026-12-07': 4 };
  assert.equal(classSessions.length, 8);
  for (const [date, count] of Object.entries(expected)) {
    const sessions = classSessions.filter(s => s.date === date);
    assert.equal(sessions.length, count, date);
    assert.equal(new Set(sessions.map(s => s.startTime)).size, count, date);
  }
  assert.ok(data.schedules.some(s => s.classId === student.classId && s.dayOfWeek === 2), 'empty Tuesday remains selectable');
  assert.equal(new Set(classSessions.map(s => s.labId)).size, 2);
  assert.equal(new Set(classSessions.map(s => s.createdByEmail)).size, 2);
  for (const session of classSessions) {
    const lab = data.laboratories.find(l => l.id === session.labId);
    const creator = data.accounts.find(a => a.email === session.createdByEmail);
    assert.ok(lab?.name && creator?.name);
    assert.equal(creator.role, 'asprak');
    assert.ok(lab.asprakEmails.includes(creator.email));
    assert.ok(lab.praktikanEmails.includes(student.email));
    assert.ok(coordinator.aslabCourses.includes(lab.mataKuliah));
  }
  const store = fixtureStore();
  await seedMissing(data, store);
  for (const session of classSessions) {
    const creator = data.accounts.find(a => a.email === session.createdByEmail);
    assert.equal(store.docs.get(`sessions/${session.id}`).asprakName, creator.name);
  }
  for (const account of data.accounts.filter(a => a.email.endsWith('@emulator.praktikum.test'))) {
    assert.equal(account.password, 'Emulator-Only-Demo!1');
  }
});

test('applicant has a pending request but no role until review, and reseed keeps decisions', async () => {
  const data = buildDemoSeedData();
  const store = fixtureStore();
  const email = 'pendaftar@emulator.praktikum.test';
  await seedMissing(data, store);
  const uid = store.users.get(email)?.uid;
  assert.ok(uid, 'missing applicant Auth account');
  const profilePath = `users/${uid}`;
  const requestPath = `registrationRequests/${uid}`;
  assert.equal(store.docs.has(profilePath), false);
  assert.deepEqual(store.docs.get(requestPath), {
    uid, email, name: 'Pendaftar Demo', requestedRole: 'praktikan', status: 'pending',
  });
  store.docs.get(requestPath).status = 'approved';
  store.docs.set(profilePath, { role: 'praktikan', classId: 'SI-5B' });
  const count = store.docs.size;
  await seedMissing(buildDemoSeedData(), store);
  assert.equal(store.docs.size, count);
  assert.equal(store.docs.get(requestPath).status, 'approved');
  assert.equal(store.docs.get(profilePath).classId, 'SI-5B');
  store.docs.delete(requestPath);
  await seedMissing(data, store);
  assert.equal(store.docs.has(requestPath), false, 'existing profile is never given a new pending request');
});

test('paid demo history is linked to its own fine, while the sandbox bill stays pending', async () => {
  const store = fixtureStore();
  const data = buildDemoSeedData();
  await seedMissing(data, store);
  const uid = store.users.get('praktikan@emulator.praktikum.test').uid;
  const uidAndi = store.users.get('andi@praktikum.test').uid;
  const payments = [...store.docs].filter(([path]) => path.startsWith('payments/'));
  assert.equal(payments.length, 1);
  const [[path, payment]] = payments;
  assert.equal(path, `payments/${payment.orderId}`);
  assert.equal(payment.uid, uid);
  assert.equal(payment.status, 'success');
  assert.equal(payment.redirectUrl, null);
  const fine = store.docs.get(`fines/${payment.fineId}`);
  assert.equal(fine.status, 'paid');
  assert.equal(fine.uid, uid);
  assert.equal(fine.amount, payment.amount);
  assert.equal(fine.activeOrderId, null);
  assert.equal(store.docs.get(fine.attendancePath).uid, uid);
  assert.equal(store.docs.get(`sessions/${fine.sessionId}`).classId, 'SI-5C');
  assert.ok(fine.createdAt <= payment.createdAt && payment.createdAt < payment.transactionTime);
  assert.equal(payment.paidAt, payment.transactionTime);
  const sandboxFine = store.docs.get(`fines/s4-demo-tagihan_${uidAndi}`);
  assert.equal(sandboxFine.status, 'pending');
  assert.equal(sandboxFine.activeOrderId, null);
  assert.equal(sandboxFine.amount, 20000);
  const count = store.docs.size;
  await seedMissing(buildDemoSeedData(), store);
  assert.equal(store.docs.size, count);
  assert.equal(store.docs.get(path), payment);
  assert.equal(store.docs.get(`fines/s4-demo-tagihan_${uidAndi}`), sandboxFine);
});

test('ensureDemoLocalEnv leaves server secrets to the operator and preserves existing client configuration', () => {
  const dir = mkdtempSync(join(tmpdir(), 'demo-setup-'));
  try {
    writeFileSync(join(dir, '.env.local'), 'EXPO_PUBLIC_FIREBASE_PROJECT_ID=existing-online\n', 'utf8');
    const res = ensureDemoLocalEnv(dir);
    assert.equal(res.createdDemo, true);
    assert.equal(existsSync(join(dir, 'functions', '.env')), false);
    assert.equal(existsSync(join(dir, 'functions', '.secret.local')), false);
    assert.equal(existsSync(join(dir, '.env.demo')), true);
    const clientEnv = readFileSync(join(dir, '.env.local'), 'utf8');
    assert.ok(clientEnv.includes('EXPO_PUBLIC_FIREBASE_PROJECT_ID=existing-online'));
    assert.ok(clientEnv.includes('EXPO_PUBLIC_USE_FIREBASE_EMULATOR=true'));
    const demoEnv = readFileSync(join(dir, '.env.demo'), 'utf8');
    assert.ok(demoEnv.includes('DEMO_PASSWORD_PRAKTIKAN=kampuspraktikan1'));
    assert.ok(demoEnv.includes('DEMO_PASSWORD_ASPRAK=kampusasprak1'));
    assert.ok(demoEnv.includes('DEMO_PASSWORD_ASLAB=kampusaslab1'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
