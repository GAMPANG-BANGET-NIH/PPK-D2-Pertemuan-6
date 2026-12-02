import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { deleteApp, initializeApp } from 'firebase/app';
import {
  connectAuthEmulator,
  getAuth,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  collection,
} from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';

import { createMockGatewayApp, signWebhookPayload } from '../mock-gateway/server.mjs';
import { resolveJava21Env } from './java-env.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');

function loadEnvIntoObject(filePath, target) {
  if (!existsSync(filePath)) return;
  const content = readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf('=');
    if (idx <= 0) continue;
    target[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
  }
}

function waitForPort(host, port, timeoutMs = 90_000) {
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
          rejectPort(new Error(`Timeout waiting for ${host}:${port}`));
          return;
        }
        setTimeout(probe, 300);
      });
    };
    probe();
  });
}

async function waitForCondition(fn, description, timeoutMs = 35_000) {
  const started = Date.now();
  let lastErr;
  while (Date.now() - started < timeoutMs) {
    try {
      const val = await fn();
      if (val) return val;
    } catch (err) {
      lastErr = err;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timeout waiting for: ${description}${lastErr ? ` (${lastErr.message})` : ''}`);
}

async function expectPermissionDenied(promise, label) {
  try {
    await promise;
    assert.fail(`Expected permission-denied for: ${label}`);
  } catch (err) {
    const code = err && typeof err === 'object' ? String(err.code || err.message || '') : String(err);
    assert.ok(
      /permission-denied|PERMISSION_DENIED|Missing or insufficient permissions/i.test(code),
      `${label}: expected permission-denied, got ${code}`,
    );
  }
}

function createClientInstance(name, projectId) {
  const app = initializeApp(
    {
      apiKey: 'demo-api-key',
      authDomain: `${projectId}.firebaseapp.com`,
      projectId,
    },
    name,
  );
  const auth = getAuth(app);
  const db = getFirestore(app);
  const functions = getFunctions(app, 'asia-southeast2');
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
  return { app, auth, db, functions };
}

function startEmulators(projectId, dataDirArg, extraEnv) {
  const emulatorEnv = resolveJava21Env({ ...process.env, ...extraEnv, PAYMENT_PROVIDER: 'mock' });
  const child = spawn(
    'firebase',
    [
      'emulators:start',
      '--only',
      'auth,firestore,functions',
      '--project',
      projectId,
      `--import=${dataDirArg}`,
      `--export-on-exit=${dataDirArg}`,
    ],
    {
      cwd: REPO_ROOT,
      env: emulatorEnv,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: process.platform === 'win32',
    },
  );
  let resolveReady;
  let rejectReady;
  const readyPromise = new Promise((res, rej) => {
    resolveReady = res;
    rejectReady = rej;
  });
  let buffer = '';
  child.stdout.on('data', (chunk) => {
    const text = chunk.toString('utf8');
    buffer += text;
    if (buffer.includes('All emulators ready!')) {
      resolveReady();
    }
    if (buffer.length > 16384) buffer = buffer.slice(-8192);
    if (process.env.DEBUG_EMULATOR) process.stdout.write(chunk);
  });
  child.stderr.on('data', (chunk) => {
    if (process.env.DEBUG_EMULATOR) process.stderr.write(chunk);
  });
  child.once('exit', (code) => {
    rejectReady(new Error(`Emulators exited early with code ${code}`));
  });
  return { child, readyPromise };
}

async function stopChildGracefully(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === 'win32' && child.pid) {
    spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    await new Promise((r) => setTimeout(r, 1000));
    return;
  }
  await new Promise((resolveStop) => {
    child.once('exit', () => resolveStop());
    child.kill('SIGINT');
  });
}

async function main() {
  const backendEnv = {};
  loadEnvIntoObject(resolve(REPO_ROOT, 'functions', '.env'), backendEnv);
  loadEnvIntoObject(resolve(REPO_ROOT, '.env.demo'), backendEnv);

  const projectId = 'demo-praktikum';
  const legacyPassword = backendEnv.DEMO_SEED_PASSWORD;
  const passAslab = backendEnv.DEMO_PASSWORD_ASLAB || legacyPassword;
  const passAsprak = backendEnv.DEMO_PASSWORD_ASPRAK || legacyPassword;
  const passPraktikan = backendEnv.DEMO_PASSWORD_PRAKTIKAN || legacyPassword;
  const gatewaySecret = backendEnv.MOCK_GATEWAY_SECRET;
  const webhookSecret = backendEnv.MOCK_WEBHOOK_SECRET;
  assert.ok(passAslab && passAsprak && passPraktikan && gatewaySecret && webhookSecret, 'Backend secrets / demo env missing');

  const testPersistDirName = '.emulator-data-integration-test';
  const testPersistDir = resolve(REPO_ROOT, testPersistDirName);
  rmSync(testPersistDir, { recursive: true, force: true });
  mkdirSync(testPersistDir, { recursive: true });

  // 1. Local Mock Push Collector (supports simulating push failures)
  const pushEvents = [];
  let failPushDelivery = false;
  const pushServer = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      if (failPushDelivery) {
        res.writeHead(503, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'simulated push outage' }));
        return;
      }
      const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const list = Array.isArray(payload) ? payload : [payload];
      pushEvents.push(...list);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ data: list.map(() => ({ status: 'ok' })) }));
    });
  });
  await new Promise((r) => pushServer.listen(0, '127.0.0.1', r));
  const pushPort = pushServer.address().port;

  // 2. Standalone Mock Payment Gateway (mutable reference to test restart/outage)
  const gatewayStateFile = resolve(testPersistDir, 'mock-gateway-state.json');
  let activeGateway = createMockGatewayApp({
    gatewaySecret,
    webhookSecret,
    simulatorEnabled: true,
    stateFile: gatewayStateFile,
  });
  await new Promise((r) => activeGateway.server.listen(4100, '127.0.0.1', r));

  // Build Functions before booting emulators
  const buildRes = spawnSync('npm', ['--prefix', 'functions', 'run', 'build'], {
    cwd: REPO_ROOT,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  assert.equal(buildRes.status, 0, 'Functions build failed');

  let emu = startEmulators(projectId, testPersistDirName, {
    MOCK_PUSH_ENDPOINT: `http://127.0.0.1:${pushPort}/push`,
  });

  const clientsToCleanup = [];
  const results = [];
  const record = (name, fn) =>
    Promise.resolve()
      .then(fn)
      .then(() => {
        results.push({ name, status: 'PASS' });
        console.log(`PASS: ${name}`);
      })
      .catch((err) => {
        results.push({ name, status: 'FAIL', error: err.message });
        console.error(`FAIL: ${name} ->`, err);
        throw err;
      });

  try {
    await emu.readyPromise;
    await Promise.all([
      waitForPort('127.0.0.1', 9099, 30_000),
      waitForPort('127.0.0.1', 8080, 30_000),
      waitForPort('127.0.0.1', 5001, 30_000),
    ]);

    // Seed emulator twice to confirm idempotency
    for (let i = 0; i < 2; i++) {
      const seedRes = spawnSync('node', ['scripts/seed.mjs'], {
        cwd: REPO_ROOT,
        env: {
          ...process.env,
          FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
          FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
          FIREBASE_PROJECT_ID: projectId,
        },
        stdio: 'inherit',
      });
      assert.equal(seedRes.status, 0, 'Seed failed');
    }

    // Admin SDK handle ONLY for verifying backend state & setting dynamic test timestamps
    const adminAppMod = await import('firebase-admin/app');
    const adminAuthMod = await import('firebase-admin/auth');
    const adminFsMod = await import('firebase-admin/firestore');
    process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
    process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
    const adminApp = adminAppMod.initializeApp({ projectId }, 'integration-admin');
    const adminAuth = adminAuthMod.getAuth(adminApp);
    const adminDb = adminFsMod.getFirestore(adminApp);

    const uidAslab = (await adminAuth.getUserByEmail('aslab@praktikum.test')).uid;
    const uidRina = (await adminAuth.getUserByEmail('rina@praktikum.test')).uid;
    const uidAndi = (await adminAuth.getUserByEmail('andi@praktikum.test')).uid;
    const uidBudi = (await adminAuth.getUserByEmail('budi@praktikum.test')).uid;
    const uidDina = (await adminAuth.getUserByEmail('dina@praktikum.test')).uid;

    // Register mock Expo push tokens for Andi & Budi (to verify targeted push delivery)
    await adminDb.doc(`users/${uidAndi}/pushTokens/dev-andi`).set({
      token: 'ExponentPushToken[andi-device-token]',
      platform: 'android',
      updatedAt: adminFsMod.FieldValue.serverTimestamp(),
    });
    await adminDb.doc(`users/${uidBudi}/pushTokens/dev-budi`).set({
      token: 'ExponentPushToken[budi-device-token]',
      platform: 'android',
      updatedAt: adminFsMod.FieldValue.serverTimestamp(),
    });

    const guest = createClientInstance('guest', projectId);
    const aslab = createClientInstance('aslab', projectId);
    const asprak = createClientInstance('asprak', projectId);
    const andi = createClientInstance('andi', projectId);
    const budi = createClientInstance('budi', projectId);
    const dina = createClientInstance('dina', projectId);
    clientsToCleanup.push(guest, aslab, asprak, andi, budi, dina);

    await signInWithEmailAndPassword(aslab.auth, 'aslab@praktikum.test', passAslab);
    await signInWithEmailAndPassword(asprak.auth, 'rina@praktikum.test', passAsprak);
    await signInWithEmailAndPassword(andi.auth, 'andi@praktikum.test', passPraktikan);
    await signInWithEmailAndPassword(budi.auth, 'budi@praktikum.test', passPraktikan);
    await signInWithEmailAndPassword(dina.auth, 'dina@praktikum.test', passPraktikan);

    // ---- SECURITY RULES TESTS (7 Mandatory Cases + Test 4 + Test 16) ----
    await record('Rules 1: Guest unauthenticated read/write denied', async () => {
      await expectPermissionDenied(getDoc(doc(guest.db, 'laboratories', 'lab-1')), 'guest read lab');
      await expectPermissionDenied(getDoc(doc(guest.db, 'fines', `s4-demo-tagihan_${uidAndi}`)), 'guest read fine');
      await expectPermissionDenied(setDoc(doc(guest.db, 'classes', 'X'), { name: 'X' }), 'guest write class');
    });

    await record('Rules 2: Only aslab can write laboratories and member subcollections', async () => {
      const labPayload = { name: 'Lab Hack', active: true, latitude: -7.05, longitude: 110.44, radiusMeters: 100 };
      await expectPermissionDenied(setDoc(doc(asprak.db, 'laboratories', 'lab-hack'), labPayload), 'asprak write lab');
      await expectPermissionDenied(setDoc(doc(andi.db, 'laboratories', 'lab-hack'), labPayload), 'praktikan write lab');
      await expectPermissionDenied(
        setDoc(doc(asprak.db, 'laboratories', 'lab-1', 'praktikan', uidAndi), { uid: uidAndi, name: 'Andi' }),
        'asprak write lab praktikan',
      );
      await setDoc(doc(aslab.db, 'laboratories', 'lab-aslab-ok'), {
        name: 'Lab Aslab Valid',
        active: true,
        latitude: -7.051,
        longitude: 110.441,
        radiusMeters: 120,
        gracePeriodMinutes: 10,
        lateFineAmount: 15000,
      });
      await setDoc(doc(aslab.db, 'laboratories', 'lab-aslab-ok', 'praktikan', uidBudi), {
        uid: uidBudi,
        name: 'Budi',
        classId: 'SI-5A',
      });
    });

    await record('Rules 3: Asprak cannot change classId; nobody can change own role; aslab can move classId', async () => {
      await expectPermissionDenied(updateDoc(doc(asprak.db, 'users', uidAndi), { classId: 'SI-5A' }), 'asprak update classId');
      await expectPermissionDenied(updateDoc(doc(andi.db, 'users', uidAndi), { role: 'aslab' }), 'praktikan escalate role');
      await expectPermissionDenied(updateDoc(doc(aslab.db, 'users', uidAslab), { role: 'asprak' }), 'aslab change own role');
      await updateDoc(doc(aslab.db, 'users', uidDina), { classId: 'SI-5A' });
      await updateDoc(doc(aslab.db, 'users', uidDina), { classId: 'SI-5B' });
    });

    await record('Rules 4 & Test 16: Direct client write on fines/payments denied for all roles', async () => {
      for (const [label, client] of [['andi', andi], ['asprak', asprak], ['aslab', aslab]]) {
        await expectPermissionDenied(
          setDoc(doc(client.db, 'fines', 'fake-fine'), { uid: uidAndi, amount: 1000, status: 'pending' }),
          `${label} create fine`,
        );
        await expectPermissionDenied(
          updateDoc(doc(client.db, 'fines', `s4-demo-tagihan_${uidAndi}`), { status: 'paid' }),
          `${label} update fine`,
        );
        await expectPermissionDenied(
          deleteDoc(doc(client.db, 'fines', `s4-demo-tagihan_${uidAndi}`)),
          `${label} delete fine`,
        );
        await expectPermissionDenied(
          setDoc(doc(client.db, 'payments', 'fake-pay'), { uid: uidAndi, fineId: 'x', amount: 1000, status: 'success' }),
          `${label} create payment`,
        );
      }
    });

    await record('Rules 5 & Test 4: Praktikan only reads own fines/payments; reading others denied', async () => {
      const ownSnap = await getDocs(query(collection(andi.db, 'fines'), where('uid', '==', uidAndi)));
      assert.ok(ownSnap.size >= 1);
      await expectPermissionDenied(getDoc(doc(budi.db, 'fines', `s4-demo-tagihan_${uidAndi}`)), 'budi read andi fine');
      await expectPermissionDenied(getDocs(query(collection(budi.db, 'fines'), where('uid', '==', uidAndi))), 'budi query andi fines');
    });

    await record('Rules 6: Asprak reads assigned lab fines; Aslab only reads scoped daily aggregates', async () => {
      const asprakRead = await getDoc(doc(asprak.db, 'fines', `s4-demo-tagihan_${uidAndi}`));
      assert.equal(asprakRead.exists(), true);
      await expectPermissionDenied(getDoc(doc(aslab.db, 'fines', `s4-demo-tagihan_${uidAndi}`)), 'aslab read fine');
      await expectPermissionDenied(getDoc(doc(aslab.db, 'aggregates', 'fines')), 'aslab read global aggregate');
      const aggregate = await waitForCondition(async () => {
        const snapshot = await getDocs(collection(aslab.db, 'laboratories/lab-2/fineDaily'));
        return snapshot.docs[0]?.data();
      }, 'aslab daily fine aggregate');
      assert.equal(typeof aggregate.totalAmount, 'number');
      assert.equal('uid' in aggregate, false);
      assert.equal('name' in aggregate, false);
      await expectPermissionDenied(getDocs(collection(andi.db, 'laboratories/lab-2/fineDaily')), 'praktikan read aggregates');
      await expectPermissionDenied(getDocs(collection(aslab.db, 'laboratories/lab-1/fineDaily')), 'aslab read other course aggregates');
    });

    await record('Rules 7: Praktikan/Aslab cannot open/close sessions; Asprak can open/close sessions & sends session_opened push', async () => {
      await expectPermissionDenied(updateDoc(doc(andi.db, 'sessions', 's1'), { status: 'dibuka' }), 'praktikan open session');
      await expectPermissionDenied(updateDoc(doc(aslab.db, 'sessions', 's1'), { status: 'dibuka' }), 'aslab open session');
      const pushCountBefore = pushEvents.length;
      await updateDoc(doc(asprak.db, 'sessions', 's1'), { status: 'dibuka', openedAt: serverTimestamp() });
      const openedPushes = await waitForCondition(
        async () => (pushEvents.length > pushCountBefore ? pushEvents.slice(pushCountBefore) : null),
        'session_opened push delivered',
      );
      assert.ok(openedPushes.some((p) => p.to === 'ExponentPushToken[budi-device-token]' && p.data?.type === 'session_opened'));
      assert.equal(openedPushes.some((p) => p.to === 'ExponentPushToken[andi-device-token]'), false);
      await updateDoc(doc(asprak.db, 'sessions', 's1'), { status: 'ditutup', closedAt: serverTimestamp() });
    });

    const andiAttend = httpsCallable(andi.functions, 'recordAttendance');
    const dinaAttend = httpsCallable(dina.functions, 'recordAttendance');

    // ---- FUNCTIONAL & INTEGRATION TESTS ----
    await record('Test 1: Direct client attendance write denied; backend recordAttendance rejects outside radius and records on-time attendance with zero fines', async () => {
      const nowJkt = new Date(Date.now() + 7 * 3600_000 + 30 * 60_000);
      const dateStr = nowJkt.toISOString().slice(0, 10);
      const hhmm = nowJkt.toISOString().slice(11, 16);
      await adminDb.doc('sessions/s-ontime').set({
        classId: 'SI-5B',
        scheduleId: 'sch2',
        labId: 'lab-2',
        title: 'Basis Data Tepat Waktu',
        date: dateStr,
        startTime: hhmm,
        endTime: '23:59',
        status: 'dibuka',
        createdBy: uidRina,
      });

      await expectPermissionDenied(
        setDoc(doc(andi.db, 'sessions', 's-ontime', 'attendance', uidAndi), {
          uid: uidAndi,
          name: 'Andi',
          classId: 'SI-5B',
          attendedAt: serverTimestamp(),
          verificationMethod: 'geolocation',
          distanceMeters: 10,
          validatedAt: serverTimestamp(),
        }),
        'direct client attendance write must be denied',
      );

      await assert.rejects(
        () => andiAttend({ sessionId: 's-ontime', latitude: -7.060, longitude: 110.4402, accuracy: 10 }),
        /di luar area laboratorium/i,
      );

      const res = await andiAttend({ sessionId: 's-ontime', latitude: -7.052, longitude: 110.4402, accuracy: 10 });
      assert.equal(res.data.success, true);

      const attSnap = await waitForCondition(async () => {
        const s = await adminDb.doc(`sessions/s-ontime/attendance/${uidAndi}`).get();
        return typeof s.data()?.onTime === 'boolean' ? s : null;
      }, 'recordAttendance + onAttendanceCreated sets onTime');
      assert.equal(attSnap.data().onTime, true);
      assert.equal(attSnap.data().lateMinutes, 0);

      const fineSnap = await adminDb.doc(`fines/s-ontime_${uidAndi}`).get();
      assert.equal(fineSnap.exists, false);
    });

    await record('Test 2: Late attendance via recordAttendance creates 1 fine and sends targeted fine.created push', async () => {
      const pastJkt = new Date(Date.now() + 7 * 3600_000 - 25 * 60_000);
      const dateStr = pastJkt.toISOString().slice(0, 10);
      const hhmm = pastJkt.toISOString().slice(11, 16);
      await adminDb.doc('sessions/s-late').set({
        classId: 'SI-5B',
        scheduleId: 'sch2',
        labId: 'lab-2',
        title: 'Basis Data Terlambat',
        date: dateStr,
        startTime: hhmm,
        endTime: '23:59',
        status: 'dibuka',
        createdBy: uidRina,
      });

      const pushCountBefore = pushEvents.length;
      const lateRes = await andiAttend({ sessionId: 's-late', latitude: -7.052, longitude: 110.4402, accuracy: 12 });
      assert.equal(lateRes.data.success, true);

      const fineDoc = await waitForCondition(async () => {
        const f = await adminDb.doc(`fines/s-late_${uidAndi}`).get();
        return f.exists ? f : null;
      }, 'fine created for late attendance');
      assert.equal(fineDoc.data().amount, 20000);
      assert.equal(fineDoc.data().status, 'pending');

      const attDoc = await adminDb.doc(`sessions/s-late/attendance/${uidAndi}`).get();
      assert.equal(attDoc.data().onTime, false);
      assert.ok(attDoc.data().lateMinutes >= 20);

      const newPushes = await waitForCondition(
        async () => (pushEvents.length > pushCountBefore ? pushEvents.slice(pushCountBefore) : null),
        'fine.created push delivered',
      );
      assert.equal(newPushes.length, 1);
      assert.equal(newPushes[0].to, 'ExponentPushToken[andi-device-token]');
      assert.equal(newPushes[0].data.type, 'fine.created');
    });

    await record('Test 3 & 20: Approved permission cancels pending fine without altering attendance', async () => {
      await setDoc(doc(andi.db, 'permissions', `s-late_${uidAndi}`), {
        uid: uidAndi,
        name: 'Andi',
        classId: 'SI-5B',
        sessionId: 's-late',
        sessionTitle: 'Basis Data Terlambat',
        reason: 'Sakit demam mendadak ada surat keterangan dokter',
        status: 'menunggu',
        aiResult: { status: 'predicted', label: 'negatif', model: 'model-edom', experimental: true },
        decidedBy: null,
        decidedAt: null,
        createdAt: serverTimestamp(),
      });

      await updateDoc(doc(asprak.db, 'permissions', `s-late_${uidAndi}`), {
        status: 'disetujui',
        decidedBy: uidRina,
        decidedAt: serverTimestamp(),
      });

      const canceledFine = await waitForCondition(async () => {
        const f = await adminDb.doc(`fines/s-late_${uidAndi}`).get();
        return f.data()?.status === 'dibatalkan' ? f : null;
      }, 'fine canceled after permission approved');
      assert.equal(canceledFine.data().canceledReason, 'Izin disetujui oleh Asprak');

      const attDoc = await adminDb.doc(`sessions/s-late/attendance/${uidAndi}`).get();
      assert.equal(attDoc.data().onTime, false, 'Permission approval must not rewrite attendance');
    });

    await record('Test 5: Praktikan cannot pay another praktikan fine', async () => {
      const budiPay = httpsCallable(budi.functions, 'createPayment');
      await assert.rejects(
        () => budiPay({ fineId: `s4-demo-tagihan_${uidAndi}` }),
        /pemilik tagihan|permission-denied/i,
      );
    });

    const andiPay = httpsCallable(andi.functions, 'createPayment');
    const targetFineId = `s4-demo-tagihan_${uidAndi}`;
    let firstCheckoutUrl = '';
    let firstToken = '';
    let firstOrderId = '';

    await record('Test 6: Concurrent createPayment calls produce only 1 active order', async () => {
      const responses = await Promise.all([
        andiPay({ fineId: targetFineId }),
        andiPay({ fineId: targetFineId }),
        andiPay({ fineId: targetFineId }),
      ]);
      const tokens = new Set(responses.map((r) => r.data.token));
      assert.equal(tokens.size, 1, 'All concurrent calls must share the single active order token');
      firstToken = responses[0].data.token;
      firstCheckoutUrl = responses[0].data.redirectUrl;

      const paymentsSnap = await adminDb
        .collection('payments')
        .where('fineId', '==', targetFineId)
        .where('status', '==', 'pending')
        .get();
      assert.equal(paymentsSnap.size, 1);
      firstOrderId = paymentsSnap.docs[0].id;
    });

    await record('Test 7: Hosted checkout renders exact fine amount, orderId, methods, and sim banner without secrets', async () => {
      const res = await fetch(firstCheckoutUrl);
      assert.equal(res.status, 200);
      const html = await res.text();
      assert.ok(html.includes('SIMULASI — Tidak menggunakan uang asli'));
      assert.ok(html.includes('20.000'));
      assert.ok(html.includes(firstOrderId));
      assert.ok(html.includes('QRIS'));
      assert.ok(html.includes('Virtual Account'));
      assert.ok(html.includes('E-Wallet'));
      assert.ok(!html.includes(gatewaySecret));
      assert.ok(!html.includes(webhookSecret));
    });

    await record('Test 8: Simulating pending keeps payment pending and does not mark fine paid', async () => {
      const simRes = await fetch(`http://127.0.0.1:4100/checkout/${firstToken}/simulate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'pending', paymentType: 'qris' }),
      });
      assert.equal(simRes.status, 200);
      const fineSnap = await adminDb.doc(`fines/${targetFineId}`).get();
      const paySnap = await adminDb.doc(`payments/${firstOrderId}`).get();
      assert.equal(fineSnap.data().status, 'pending');
      assert.equal(paySnap.data().status, 'pending');
    });

    let retryOrderId = '';
    let retryToken = '';
    await record('Test 10: Simulating failed updates fine+payment to failed and allows safe retry', async () => {
      const pushCountBefore = pushEvents.length;
      const failRes = await fetch(`http://127.0.0.1:4100/checkout/${firstToken}/simulate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'failed', paymentType: 'ewallet' }),
      });
      assert.equal(failRes.status, 200);

      const fineAfterFail = await adminDb.doc(`fines/${targetFineId}`).get();
      const payAfterFail = await adminDb.doc(`payments/${firstOrderId}`).get();
      assert.equal(fineAfterFail.data().status, 'failed');
      assert.equal(payAfterFail.data().status, 'failed');
      assert.equal(pushEvents.length - pushCountBefore, 1);
      assert.equal(pushEvents.at(-1).data.type, 'payment.failed');

      // Retry creates a NEW orderId
      const retryRes = await andiPay({ fineId: targetFineId });
      retryToken = retryRes.data.token;
      assert.notEqual(retryToken, firstToken);
      const fineAfterRetry = await adminDb.doc(`fines/${targetFineId}`).get();
      retryOrderId = fineAfterRetry.data().activeOrderId;
      assert.ok(retryOrderId && retryOrderId !== firstOrderId);
    });

    const webhookEndpoint = `http://127.0.0.1:5001/${projectId}/asia-southeast2/mockPaymentWebhook`;

    await record('Test 11: Forged webhook without valid signature is rejected (403)', async () => {
      const body = JSON.stringify({
        eventId: 'evt-forged-1',
        orderId: retryOrderId,
        grossAmount: 20000,
        transactionStatus: 'success',
        paymentType: 'qris',
      });
      const r1 = await fetch(webhookEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      assert.equal(r1.status, 403);
      const r2 = await fetch(webhookEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Mock-Signature': 'sha256=bad' },
        body,
      });
      assert.equal(r2.status, 403);
      assert.equal((await adminDb.doc(`payments/${retryOrderId}`).get()).data().status, 'pending');
    });

    await record('Test 12: Webhook with altered grossAmount is rejected (400)', async () => {
      const body = JSON.stringify({
        eventId: 'evt-amount-tamper',
        orderId: retryOrderId,
        grossAmount: 1000,
        transactionStatus: 'success',
        paymentType: 'qris',
      });
      const r = await fetch(webhookEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Mock-Signature': signWebhookPayload(body, webhookSecret),
        },
        body,
      });
      assert.equal(r.status, 400);
      assert.equal((await adminDb.doc(`payments/${retryOrderId}`).get()).data().status, 'pending');
    });

    await record('Test 9: Simulating success sets payment=success, fine=paid, keeps attendance late, sends 1 push to owner', async () => {
      const pushCountBefore = pushEvents.length;
      const okRes = await fetch(`http://127.0.0.1:4100/checkout/${retryToken}/simulate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'success', paymentType: 'virtual_account' }),
      });
      assert.equal(okRes.status, 200);

      const fineSnap = await adminDb.doc(`fines/${targetFineId}`).get();
      const paySnap = await adminDb.doc(`payments/${retryOrderId}`).get();
      const attSnap = await adminDb.doc(`sessions/s4-demo-tagihan/attendance/${uidAndi}`).get();
      assert.equal(fineSnap.data().status, 'paid');
      assert.equal(paySnap.data().status, 'success');
      assert.equal(paySnap.data().paymentType, 'virtual_account');
      assert.equal(attSnap.data().onTime, false, 'Payment must not change attendance');

      const delivered = pushEvents.slice(pushCountBefore);
      assert.equal(delivered.length, 1);
      assert.equal(delivered[0].to, 'ExponentPushToken[andi-device-token]');
      assert.equal(delivered[0].data.type, 'payment.success');
    });

    await record('Test 13 & 14: Duplicate/late callbacks do not duplicate notifications or corrupt final/canceled status', async () => {
      const pushCountBefore = pushEvents.length;

      // Duplicate success callback
      const dupPayload = JSON.stringify({
        eventId: 'evt-dup-1',
        orderId: retryOrderId,
        grossAmount: 20000,
        transactionStatus: 'success',
        paymentType: 'virtual_account',
      });
      const dupRes = await fetch(webhookEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Mock-Signature': signWebhookPayload(dupPayload, webhookSecret),
        },
        body: dupPayload,
      });
      assert.equal(dupRes.status, 200);

      // Late failed callback against already-success payment
      const lateFailPayload = JSON.stringify({
        eventId: 'evt-late-fail-1',
        orderId: retryOrderId,
        grossAmount: 20000,
        transactionStatus: 'failed',
        paymentType: 'virtual_account',
      });
      const lateRes = await fetch(webhookEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Mock-Signature': signWebhookPayload(lateFailPayload, webhookSecret),
        },
        body: lateFailPayload,
      });
      assert.equal(lateRes.status, 200);

      assert.equal((await adminDb.doc(`payments/${retryOrderId}`).get()).data().status, 'success');
      assert.equal((await adminDb.doc(`fines/${targetFineId}`).get()).data().status, 'paid');
      assert.equal(pushEvents.length, pushCountBefore, 'No extra push on duplicate/late webhook');

      // Late success callback must not revive a fine canceled by approved permission
      await adminDb.doc('payments/MOCK-CANCELED-TEST').set({
        fineId: `s-late_${uidAndi}`,
        uid: uidAndi,
        orderId: 'MOCK-CANCELED-TEST',
        amount: 20000,
        status: 'pending',
        processedEventIds: [],
      });
      const revivePayload = JSON.stringify({
        eventId: 'evt-revive-test',
        orderId: 'MOCK-CANCELED-TEST',
        grossAmount: 20000,
        transactionStatus: 'success',
        paymentType: 'qris',
      });
      const reviveRes = await fetch(webhookEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Mock-Signature': signWebhookPayload(revivePayload, webhookSecret),
        },
        body: revivePayload,
      });
      assert.equal(reviveRes.status, 200);
      assert.equal((await adminDb.doc(`fines/s-late_${uidAndi}`).get()).data().status, 'dibatalkan');
    });

    await record('Test 15: Invalid and expired checkout tokens are rejected', async () => {
      const badPage = await fetch('http://127.0.0.1:4100/checkout/nonexistenttoken000');
      assert.equal(badPage.status, 404);
      const badSim = await fetch('http://127.0.0.1:4100/checkout/nonexistenttoken000/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'success', paymentType: 'qris' }),
      });
      assert.equal(badSim.status, 404);

      // Expire retryToken and verify 410
      await fetch('http://127.0.0.1:4100/api/simulator/expire', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Gateway-Secret': gatewaySecret },
        body: JSON.stringify({ token: retryToken }),
      });
      const expPage = await fetch(`http://127.0.0.1:4100/checkout/${retryToken}`);
      assert.equal(expPage.status, 410);
      const expSim = await fetch(`http://127.0.0.1:4100/checkout/${retryToken}/simulate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'success', paymentType: 'qris' }),
      });
      assert.equal(expSim.status, 410);
    });

    await record('Test 17: Fresh client session retrieves persisted payment history', async () => {
      const fresh = createClientInstance('fresh-reopen', projectId);
      clientsToCleanup.push(fresh);
      await signInWithEmailAndPassword(fresh.auth, 'andi@praktikum.test', passPraktikan);
      const myPayments = await getDocs(query(collection(fresh.db, 'payments'), where('uid', '==', uidAndi)));
      const foundPaid = myPayments.docs.find((d) => d.id === retryOrderId && d.data().status === 'success');
      assert.ok(foundPaid, 'Persisted success payment must load on app reopen');
      await signOut(fresh.auth);
    });

    // ---- EDGE CASE TESTS (Audit Section 5) ----
    await record('Edge 1-4: Close without pay reuses order; expired/restarted/failed gateway recovers safely without lock trap', async () => {
      const edgeFineId = `s-edge-gw_${uidDina}`;
      await adminDb.doc(`fines/${edgeFineId}`).set({
        uid: uidDina,
        name: 'Dina',
        sessionId: 's-edge-gw',
        sessionTitle: 'Basis Data Edge Case',
        attendancePath: `sessions/s-edge-gw/attendance/${uidDina}`,
        amount: 20000,
        status: 'pending',
        canceledReason: null,
        activeOrderId: null,
        paymentLock: null,
        createdAt: adminFsMod.FieldValue.serverTimestamp(),
        updatedAt: adminFsMod.FieldValue.serverTimestamp(),
      });

      const dinaPay = httpsCallable(dina.functions, 'createPayment');

      // Edge 1: Close checkout without paying -> second call reuses active token
      const c1 = await dinaPay({ fineId: edgeFineId });
      const c2 = await dinaPay({ fineId: edgeFineId });
      assert.equal(c1.data.token, c2.data.token);

      // Edge 2: Token expires while payment is pending -> new call recovers & creates new order
      await fetch('http://127.0.0.1:4100/api/simulator/expire', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Gateway-Secret': gatewaySecret },
        body: JSON.stringify({ token: c1.data.token }),
      });
      const afterExpire = await dinaPay({ fineId: edgeFineId });
      assert.notEqual(afterExpire.data.token, c1.data.token);

      // Edge 3: Gateway restarts without persisted state while payment is pending -> recovers cleanly
      await new Promise((r) => activeGateway.server.close(r));
      rmSync(gatewayStateFile, { force: true });
      activeGateway = createMockGatewayApp({
        gatewaySecret,
        webhookSecret,
        simulatorEnabled: true,
        stateFile: gatewayStateFile,
      });
      await new Promise((r) => activeGateway.server.listen(4100, '127.0.0.1', r));

      const afterRestart = await dinaPay({ fineId: edgeFineId });
      assert.notEqual(afterRestart.data.token, afterExpire.data.token);
      const pageAfterRestart = await fetch(afterRestart.data.redirectUrl);
      assert.equal(pageAfterRestart.status, 200);

      // Edge 4: Gateway offline when paymentLock created -> lock released and retry works once gateway returns
      const edgeFine2Id = `s-edge-down_${uidDina}`;
      await adminDb.doc(`fines/${edgeFine2Id}`).set({
        uid: uidDina,
        name: 'Dina',
        sessionId: 's-edge-down',
        sessionTitle: 'Basis Data Outage',
        attendancePath: `sessions/s-edge-down/attendance/${uidDina}`,
        amount: 20000,
        status: 'pending',
        canceledReason: null,
        activeOrderId: null,
        paymentLock: null,
        createdAt: adminFsMod.FieldValue.serverTimestamp(),
        updatedAt: adminFsMod.FieldValue.serverTimestamp(),
      });

      await new Promise((r) => activeGateway.server.close(r));
      await assert.rejects(() => dinaPay({ fineId: edgeFine2Id }), /unavailable|Gateway/i);
      const fineLockCheck = await adminDb.doc(`fines/${edgeFine2Id}`).get();
      assert.equal(fineLockCheck.data().paymentLock, null, 'paymentLock must be cleared on gateway failure');

      activeGateway = createMockGatewayApp({
        gatewaySecret,
        webhookSecret,
        simulatorEnabled: true,
        stateFile: gatewayStateFile,
      });
      await new Promise((r) => activeGateway.server.listen(4100, '127.0.0.1', r));
      const recovered = await dinaPay({ fineId: edgeFine2Id });
      assert.ok(recovered.data.token);
    });

    await record('Edge 5-7: Pre-approved izin skips fine; concurrent izin+webhook consistent; push failure never aborts transaction', async () => {
      // Edge 6: Permission already disetujui before late attendance created -> zero fine
      const pastJkt = new Date(Date.now() + 7 * 3600_000 - 25 * 60_000);
      const dateStr = pastJkt.toISOString().slice(0, 10);
      const hhmm = pastJkt.toISOString().slice(11, 16);
      await adminDb.doc('sessions/s-preapproved').set({
        classId: 'SI-5B',
        scheduleId: 'sch2',
        labId: 'lab-2',
        title: 'Basis Data Preapproved',
        date: dateStr,
        startTime: hhmm,
        endTime: '23:59',
        status: 'dibuka',
        createdBy: uidRina,
      });
      await adminDb.doc(`permissions/s-preapproved_${uidDina}`).set({
        uid: uidDina,
        name: 'Dina',
        classId: 'SI-5B',
        sessionId: 's-preapproved',
        sessionTitle: 'Basis Data Preapproved',
        reason: 'Sudah disetujui sebelum hadir terlambat',
        status: 'disetujui',
        aiResult: { status: 'predicted', label: 'netral', model: 'model-edom', experimental: true },
        decidedBy: uidRina,
        decidedAt: adminFsMod.FieldValue.serverTimestamp(),
        createdAt: adminFsMod.FieldValue.serverTimestamp(),
      });
      await dinaAttend({ sessionId: 's-preapproved', latitude: -7.052, longitude: 110.4402, accuracy: 10 });
      await waitForCondition(async () => {
        const s = await adminDb.doc(`sessions/s-preapproved/attendance/${uidDina}`).get();
        return typeof s.data()?.onTime === 'boolean' ? s : null;
      }, 'preapproved attendance onTime computed');
      assert.equal((await adminDb.doc(`fines/s-preapproved_${uidDina}`).get()).exists, false);

      // Edge 7: Push failure does not cancel fine/payment transaction
      failPushDelivery = true;
      await adminDb.doc('sessions/s-pushfail').set({
        classId: 'SI-5B',
        scheduleId: 'sch2',
        labId: 'lab-2',
        title: 'Basis Data Push Fail',
        date: dateStr,
        startTime: hhmm,
        endTime: '23:59',
        status: 'dibuka',
        createdBy: uidRina,
      });
      await andiAttend({ sessionId: 's-pushfail', latitude: -7.052, longitude: 110.4402, accuracy: 12 });
      const pushFailFine = await waitForCondition(async () => {
        const f = await adminDb.doc(`fines/s-pushfail_${uidAndi}`).get();
        return f.exists ? f : null;
      }, 'fine created despite push failure');
      assert.equal(pushFailFine.data().status, 'pending');

      const txPushFail = await andiPay({ fineId: `s-pushfail_${uidAndi}` });
      const simPushFail = await fetch(`http://127.0.0.1:4100/checkout/${txPushFail.data.token}/simulate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'success', paymentType: 'qris' }),
      });
      assert.equal(simPushFail.status, 200);
      assert.equal((await adminDb.doc(`fines/s-pushfail_${uidAndi}`).get()).data().status, 'paid');
      failPushDelivery = false;

      // Edge 5: Permission approval concurrent with payment webhook callback
      await adminDb.doc('sessions/s-race').set({
        classId: 'SI-5B',
        scheduleId: 'sch2',
        labId: 'lab-2',
        title: 'Basis Data Race',
        date: dateStr,
        startTime: hhmm,
        endTime: '23:59',
        status: 'dibuka',
        createdBy: uidRina,
      });
      await setDoc(doc(andi.db, 'permissions', `s-race_${uidAndi}`), {
        uid: uidAndi,
        name: 'Andi',
        classId: 'SI-5B',
        sessionId: 's-race',
        sessionTitle: 'Basis Data Race',
        reason: 'Sakit perut mendadak perlu istirahat dokter',
        status: 'menunggu',
        aiResult: { status: 'predicted', label: 'negatif', model: 'model-edom', experimental: true },
        decidedBy: null,
        decidedAt: null,
        createdAt: serverTimestamp(),
      });
      await andiAttend({ sessionId: 's-race', latitude: -7.052, longitude: 110.4402, accuracy: 12 });
      await waitForCondition(async () => {
        const f = await adminDb.doc(`fines/s-race_${uidAndi}`).get();
        return f.exists ? f : null;
      }, 'race fine created');
      const raceTx = await andiPay({ fineId: `s-race_${uidAndi}` });
      await Promise.all([
        updateDoc(doc(asprak.db, 'permissions', `s-race_${uidAndi}`), {
          status: 'disetujui',
          decidedBy: uidRina,
          decidedAt: serverTimestamp(),
        }),
        fetch(`http://127.0.0.1:4100/checkout/${raceTx.data.token}/simulate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'success', paymentType: 'qris' }),
        }),
      ]);
      await new Promise((r) => setTimeout(r, 1500));
      const raceFineFinal = (await adminDb.doc(`fines/s-race_${uidAndi}`).get()).data();
      assert.ok(raceFineFinal.status === 'dibatalkan' || raceFineFinal.status === 'paid');
      assert.equal((await adminDb.doc(`sessions/s-race/attendance/${uidAndi}`).get()).data().onTime, false);
    });

    // Clean up clients before restart persistence test
    await Promise.all(clientsToCleanup.splice(0).map((c) => deleteApp(c.app).catch(() => undefined)));
    await adminAppMod.deleteApp(adminApp);

    await record('Test 18: Data survives emulator stop and restart via --import/--export-on-exit', async () => {
      const exportRes = spawnSync(
        'firebase',
        ['emulators:export', testPersistDirName, '--project', projectId, '--force'],
        {
          cwd: REPO_ROOT,
          env: resolveJava21Env(process.env),
          stdio: 'inherit',
          shell: process.platform === 'win32',
        },
      );
      assert.equal(exportRes.status, 0, 'Emulator export failed');
      await stopChildGracefully(emu.child);
      emu = startEmulators(projectId, testPersistDirName, {
        MOCK_PUSH_ENDPOINT: `http://127.0.0.1:${pushPort}/push`,
      });
      await emu.readyPromise;
      await Promise.all([
        waitForPort('127.0.0.1', 9099, 30_000),
        waitForPort('127.0.0.1', 8080, 30_000),
        waitForPort('127.0.0.1', 5001, 30_000),
      ]);

      const afterRestart = createClientInstance('after-restart', projectId);
      clientsToCleanup.push(afterRestart);
      await signInWithEmailAndPassword(afterRestart.auth, 'andi@praktikum.test', passPraktikan);
      const fineAfter = await getDoc(doc(afterRestart.db, 'fines', targetFineId));
      const payAfter = await getDoc(doc(afterRestart.db, 'payments', retryOrderId));
      assert.equal(fineAfter.data().status, 'paid');
      assert.equal(payAfter.data().status, 'success');
    });

    console.log('\n=== RINGKASAN INTEGRATION TEST EMULATOR ===');
    console.log(`Total: ${results.length}, PASS: ${results.filter((r) => r.status === 'PASS').length}`);
  } finally {
    await Promise.all(clientsToCleanup.map((c) => deleteApp(c.app).catch(() => undefined)));
    await stopChildGracefully(emu.child);
    activeGateway.server.close();
    pushServer.close();
    rmSync(testPersistDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('Integration suite failed:', err);
  process.exit(1);
});
