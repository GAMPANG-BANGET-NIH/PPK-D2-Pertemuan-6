/** Emulator-only seed script.
 * Guard: refuses to run unless FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST
 * point to local emulator hosts (127.0.0.1 / localhost).
 * Reads demo passwords from .env.demo (gitignored) or env; passwords never logged.
 * Per-role keys (DEMO_SEED_PASSWORD_ASLAB / _ASPRAK / _PRAKTIKAN) take priority;
 * DEMO_SEED_PASSWORD is the shared fallback.
 */
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');

function loadEnvIfPresent(filePath) {
  if (!existsSync(filePath)) return;
  const content = readFileSync(filePath, 'utf8');
  for (const rawLine of content.split('\n')) {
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

export function isLocalEmulatorHost(hostPort) {
  if (typeof hostPort !== 'string' || !hostPort.trim()) return false;
  const host = hostPort.trim().split(':')[0].toLowerCase();
  return host === '127.0.0.1' || host === 'localhost' || host === '::1';
}

export function assertEmulatorSeedEnv(env = process.env) {
  const fsHost = env.FIRESTORE_EMULATOR_HOST;
  const authHost = env.FIREBASE_AUTH_EMULATOR_HOST;
  if (!fsHost || !authHost) {
    throw new Error(
      'Seed dihentikan: konfigurasi Firebase Emulator tidak aktif (FIRESTORE_EMULATOR_HOST / FIREBASE_AUTH_EMULATOR_HOST wajib diset).',
    );
  }
  if (!isLocalEmulatorHost(fsHost) || !isLocalEmulatorHost(authHost)) {
    throw new Error(
      'Seed dihentikan: target host bukan emulator lokal. Seed hanya diizinkan terhadap emulator.',
    );
  }
}

export function buildDemoSeedData(password) {
  const byRole =
    typeof password === 'string'
      ? { aslab: password, asprak: password, praktikan: password }
      : password;
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
  const nowJakarta = new Date(Date.now() + 7 * 3600_000);
  const pad = (n) => String(n).padStart(2, '0');
  const futureStartMs = nowJakarta.getTime() + 60 * 60_000;
  const futureEndMs = futureStartMs + 100 * 60_000;
  const fStart = new Date(futureStartMs);
  const fEnd = new Date(futureEndMs);

  return {
    accounts: [
      { email: 'aslab@praktikum.test', name: 'Aslab Koordinator', role: 'aslab', classId: null, password: byRole.aslab },
      { email: 'rina@praktikum.test', name: 'Asisten Rina', role: 'asprak', classId: null, password: byRole.asprak },
      { email: 'andi@praktikum.test', name: 'Andi', role: 'praktikan', classId: 'SI-5B', password: byRole.praktikan },
      { email: 'budi@praktikum.test', name: 'Budi', role: 'praktikan', classId: 'SI-5A', password: byRole.praktikan },
      { email: 'citra@praktikum.test', name: 'Citra', role: 'praktikan', classId: 'SI-5A', password: byRole.praktikan },
      { email: 'dina@praktikum.test', name: 'Dina', role: 'praktikan', classId: 'SI-5B', password: byRole.praktikan },
    ],
    classes: [
      { id: 'SI-5A', name: 'SI-5A' },
      { id: 'SI-5B', name: 'SI-5B' },
    ],
    laboratories: [
      {
        id: 'lab-1',
        name: 'Lab Komputer Dasar (FSM)',
        mataKuliah: 'Pemrograman Perangkat Bergerak',
        latitude: -7.0518,
        longitude: 110.4398,
        radiusMeters: 150,
        gracePeriodMinutes: 10,
        lateFineAmount: 15000,
        active: true,
        asprakEmails: ['rina@praktikum.test'],
        praktikanEmails: ['budi@praktikum.test', 'citra@praktikum.test'],
      },
      {
        id: 'lab-2',
        name: 'Lab Basis Data (FSM)',
        mataKuliah: 'Basis Data',
        latitude: -7.052,
        longitude: 110.4402,
        radiusMeters: 150,
        gracePeriodMinutes: 10,
        lateFineAmount: 20000,
        active: true,
        asprakEmails: ['rina@praktikum.test'],
        praktikanEmails: ['andi@praktikum.test', 'dina@praktikum.test'],
      },
    ],
    schedules: [
      {
        id: 'sch1',
        classId: 'SI-5A',
        course: 'Pemrograman Perangkat Bergerak',
        dayOfWeek: 1,
        startTime: '08:00',
        endTime: '09:40',
        room: 'Lab Komputer Dasar',
        labId: 'lab-1',
      },
      {
        id: 'sch2',
        classId: 'SI-5B',
        course: 'Basis Data',
        dayOfWeek: 2,
        startTime: '10:00',
        endTime: '11:40',
        room: 'Lab Basis Data',
        labId: 'lab-2',
      },
      {
        id: 'sch3',
        classId: 'SI-5A',
        course: 'Visi Komputer',
        dayOfWeek: 3,
        startTime: '13:00',
        endTime: '14:40',
        room: 'Lab Komputer Dasar',
        labId: 'lab-1',
      },
    ],
    sessions: [
      {
        id: 's1',
        classId: 'SI-5A',
        scheduleId: 'sch1',
        labId: 'lab-1',
        title: 'Pemrograman Perangkat Bergerak — Pertemuan 1',
        date: today,
        startTime: '08:00',
        endTime: '09:40',
        status: 'belum_dibuka',
        openedAt: null,
        closedAt: null,
        createdByEmail: 'rina@praktikum.test',
      },
      {
        id: 's2',
        classId: 'SI-5B',
        scheduleId: 'sch2',
        labId: 'lab-2',
        title: 'Basis Data — Pertemuan 2',
        date: today,
        startTime: `${pad(fStart.getUTCHours())}:${pad(fStart.getUTCMinutes())}`,
        endTime: `${pad(fEnd.getUTCHours())}:${pad(fEnd.getUTCMinutes())}`,
        status: 'dibuka',
        openedAt: null,
        closedAt: null,
        createdByEmail: 'rina@praktikum.test',
      },
      {
        id: 's3',
        classId: 'SI-5A',
        scheduleId: 'sch3',
        labId: 'lab-1',
        title: 'Visi Komputer — Pertemuan 3',
        date: today,
        startTime: '13:00',
        endTime: '14:40',
        status: 'ditutup',
        openedAt: null,
        closedAt: null,
        createdByEmail: 'rina@praktikum.test',
      },
      {
        id: 's4-demo-tagihan',
        classId: 'SI-5B',
        scheduleId: 'sch2',
        labId: 'lab-2',
        title: 'Basis Data — Sesi Demo Keterlambatan',
        date: '2026-11-28',
        startTime: '08:00',
        endTime: '09:40',
        status: 'ditutup',
        openedAt: null,
        closedAt: null,
        createdByEmail: 'rina@praktikum.test',
      },
    ],
    fines: [
      {
        id: 's4-demo-tagihan',
        email: 'andi@praktikum.test',
        sessionId: 's4-demo-tagihan',
        sessionTitle: 'Basis Data — Sesi Demo Keterlambatan',
        amount: 20000,
        status: 'pending',
        canceledReason: null,
      },
    ],
  };
}

export async function seedMissing(data, store) {
  const uidByEmail = new Map();
  const accountByEmail = new Map();

  for (const account of data.accounts) {
    const uid = await store.ensureAccount(account);
    uidByEmail.set(account.email, uid);
    accountByEmail.set(account.email, account);
    await store.createIfMissing(`users/${uid}`, {
      name: account.name,
      email: account.email,
      role: account.role,
      classId: account.classId,
    });
  }

  for (const lab of data.laboratories ?? []) {
    const { id, asprakEmails = [], praktikanEmails = [], ...fields } = lab;
    await store.createIfMissing(`laboratories/${id}`, fields);
    for (const email of asprakEmails) {
      const uid = uidByEmail.get(email);
      const acc = accountByEmail.get(email);
      if (uid && acc) {
        await store.createIfMissing(`laboratories/${id}/asprak/${uid}`, {
          uid,
          name: acc.name,
          addedBy: 'seed',
        });
      }
    }
    for (const email of praktikanEmails) {
      const uid = uidByEmail.get(email);
      const acc = accountByEmail.get(email);
      if (uid && acc) {
        await store.createIfMissing(`laboratories/${id}/praktikan/${uid}`, {
          uid,
          name: acc.name,
          classId: acc.classId,
          addedBy: 'seed',
        });
      }
    }
  }

  for (const collection of ['classes', 'schedules', 'sessions']) {
    for (const record of data[collection] ?? []) {
      const { id, createdByEmail, ...fields } = record;
      const extra =
        collection === 'sessions' && createdByEmail && uidByEmail.has(createdByEmail)
          ? { createdBy: uidByEmail.get(createdByEmail) }
          : {};
      await store.createIfMissing(`${collection}/${id}`, { ...fields, ...extra });
    }
  }

  for (const fine of data.fines ?? []) {
    const uid = fine.uid ?? uidByEmail.get(fine.email);
    const acc = accountByEmail.get(fine.email);
    if (!uid) continue;
    const fineId = `${fine.sessionId}_${uid}`;
    await store.createIfMissing(`sessions/${fine.sessionId}/attendance/${uid}`, {
      uid,
      name: acc?.name ?? 'Praktikan',
      classId: acc?.classId ?? 'SI-5B',
      attendedAt: new Date('2026-11-28T08:15:00+07:00'),
      verificationMethod: 'geolocation',
      distanceMeters: 12,
      onTime: false,
      lateMinutes: 15,
    });
    await store.createIfMissing(`fines/${fineId}`, {
      uid,
      name: acc?.name ?? 'Praktikan',
      sessionId: fine.sessionId,
      sessionTitle: fine.sessionTitle,
      attendancePath: `sessions/${fine.sessionId}/attendance/${uid}`,
      amount: fine.amount,
      status: fine.status,
      canceledReason: fine.canceledReason ?? null,
      activeOrderId: null,
      paymentLock: null,
    });
  }
}

async function main() {
  loadEnvIfPresent(resolve(REPO_ROOT, '.env.demo'));
  const allowOnline =
    process.argv.includes('--allow-online') || process.env.ALLOW_ONLINE_SEED === 'true';

  if (!allowOnline) {
    assertEmulatorSeedEnv(process.env);
  } else {
    if (process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST) {
      throw new Error('Mode --allow-online tidak boleh dijalankan saat variabel emulator aktif.');
    }
    if (!process.env.SEED_DATA_FILE || !process.env.FIREBASE_PROJECT_ID || !process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      throw new Error('Konfigurasi seed online belum lengkap (SEED_DATA_FILE, FIREBASE_PROJECT_ID, GOOGLE_APPLICATION_CREDENTIALS wajib).');
    }
  }

  const projectId =
    process.env.FIREBASE_PROJECT_ID || process.env.DEMO_FIREBASE_PROJECT_ID || 'demo-praktikum';

  let data;
  if (process.env.SEED_DATA_FILE) {
    data = JSON.parse(await readFile(process.env.SEED_DATA_FILE, 'utf8'));
  } else {
    const fallbackPassword = process.env.DEMO_SEED_PASSWORD;
    const rolePasswords = {
      aslab: process.env.DEMO_SEED_PASSWORD_ASLAB || fallbackPassword,
      asprak: process.env.DEMO_SEED_PASSWORD_ASPRAK || fallbackPassword,
      praktikan: process.env.DEMO_SEED_PASSWORD_PRAKTIKAN || fallbackPassword,
    };
    const invalid = Object.entries(rolePasswords)
      .filter(([, value]) => !value || value.length < 12)
      .map(([role]) => role);
    if (invalid.length) {
      throw new Error(
        `Password seed belum diset / kurang dari 12 karakter untuk: ${invalid.join(', ')}. ` +
          'Isi DEMO_SEED_PASSWORD atau DEMO_SEED_PASSWORD_ASLAB / _ASPRAK / _PRAKTIKAN di .env.demo.',
      );
    }
    data = buildDemoSeedData(rolePasswords);
  }

  for (const key of ['accounts', 'classes', 'schedules', 'sessions']) {
    if (!Array.isArray(data[key])) throw new Error('Struktur seed tidak valid.');
  }
  for (const account of data.accounts) {
    if (
      typeof account.email !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(account.email) ||
      typeof account.name !== 'string' ||
      !account.name.trim() ||
      !['asprak', 'praktikan', 'aslab'].includes(account.role) ||
      (account.role === 'praktikan' ? typeof account.classId !== 'string' : account.classId !== null) ||
      typeof account.password !== 'string' ||
      account.password.length < 12
    ) {
      throw new Error('Akun seed tidak valid.');
    }
  }
  for (const key of ['classes', 'schedules', 'sessions']) {
    for (const record of data[key]) {
      if (typeof record.id !== 'string' || !record.id || record.id.includes('/')) {
        throw new Error('ID seed tidak valid.');
      }
    }
  }

  const { initializeApp, applicationDefault } = await import('firebase-admin/app');
  const { getAuth } = await import('firebase-admin/auth');
  const { getFirestore, FieldValue, Timestamp } = await import('firebase-admin/firestore');

  let app;
  if (allowOnline) {
    const credential = JSON.parse(await readFile(process.env.GOOGLE_APPLICATION_CREDENTIALS, 'utf8'));
    if (credential.project_id !== projectId) {
      throw new Error('Project seed tidak cocok dengan service account.');
    }
    app = initializeApp({ credential: applicationDefault(), projectId });
  } else {
    app = initializeApp({ projectId });
  }
  const auth = getAuth(app);
  const db = getFirestore(app);

  await seedMissing(data, {
    async ensureAccount(account) {
      try {
        return (await auth.getUserByEmail(account.email)).uid;
      } catch (error) {
        if (error.code !== 'auth/user-not-found') throw error;
        return (
          await auth.createUser({
            email: account.email,
            displayName: account.name,
            password: account.password,
          })
        ).uid;
      }
    },
    async createIfMissing(path, fields) {
      const normalized = {};
      for (const [k, v] of Object.entries(fields)) {
        normalized[k] = v instanceof Date ? Timestamp.fromDate(v) : v;
      }
      const ref = db.doc(path);
      await db.runTransaction(async (transaction) => {
        if (!(await transaction.get(ref)).exists) {
          transaction.create(ref, {
            ...normalized,
            createdAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          });
        }
      });
    },
  });

  console.log(`Seed emulator (${projectId}) selesai; data yang sudah ada dipertahankan.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : 'Seed gagal.');
    process.exitCode = 1;
  });
}
