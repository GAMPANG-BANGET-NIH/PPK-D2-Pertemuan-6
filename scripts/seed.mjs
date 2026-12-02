/** Emulator-only seed script.
 * Guard: refuses to run unless FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST
 * point to local emulator hosts (127.0.0.1 / localhost).
 * Reads DEMO_SEED_PASSWORD from .env.demo (gitignored) or env; passwords never logged.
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

export const LOCAL_DEMO_ROLE_PASSWORDS = {
  praktikan: 'kampuspraktikan1',
  asprak: 'kampusasprak1',
  aslab: 'kampusaslab1',
};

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

export function resolveDemoRolePasswords(env = process.env) {
  const fallback = env.DEMO_SEED_PASSWORD;
  const resolveRole = (roleKey, defaultVal) => {
    const val = env[roleKey] || fallback || defaultVal;
    if (typeof val !== 'string' || val.length < 12) {
      throw new Error(`Password demo untuk ${roleKey} wajib minimal 12 karakter.`);
    }
    return val;
  };
  return {
    praktikan: resolveRole('DEMO_PASSWORD_PRAKTIKAN', LOCAL_DEMO_ROLE_PASSWORDS.praktikan),
    asprak: resolveRole('DEMO_PASSWORD_ASPRAK', LOCAL_DEMO_ROLE_PASSWORDS.asprak),
    aslab: resolveRole('DEMO_PASSWORD_ASLAB', LOCAL_DEMO_ROLE_PASSWORDS.aslab),
  };
}

export function buildDemoSeedData(passwordInput) {
  const rolePasswords =
    typeof passwordInput === 'string'
      ? { praktikan: passwordInput, asprak: passwordInput, aslab: passwordInput }
      : passwordInput && typeof passwordInput === 'object'
        ? {
            praktikan: passwordInput.praktikan || LOCAL_DEMO_ROLE_PASSWORDS.praktikan,
            asprak: passwordInput.asprak || LOCAL_DEMO_ROLE_PASSWORDS.asprak,
            aslab: passwordInput.aslab || LOCAL_DEMO_ROLE_PASSWORDS.aslab,
          }
        : LOCAL_DEMO_ROLE_PASSWORDS;

  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
  const nowJakarta = new Date(Date.now() + 7 * 3600_000);
  const pad = (n) => String(n).padStart(2, '0');
  const futureStartMs = nowJakarta.getTime() + 60 * 60_000;
  const futureEndMs = futureStartMs + 100 * 60_000;
  const fStart = new Date(futureStartMs);
  const fEnd = new Date(futureEndMs);

  return {
    accounts: [
      { email: 'aslab@praktikum.test', name: 'Aslab Koordinator', role: 'aslab', classId: null, aslabCourses: ['Basis Data'], password: rolePasswords.aslab },
      { email: 'rina@praktikum.test', name: 'Asisten Rina', role: 'asprak', classId: null, password: rolePasswords.asprak },
      { email: 'andi@praktikum.test', name: 'Andi', role: 'praktikan', classId: 'SI-5B', password: rolePasswords.praktikan },
      { email: 'budi@praktikum.test', name: 'Budi', role: 'praktikan', classId: 'SI-5A', password: rolePasswords.praktikan },
      { email: 'citra@praktikum.test', name: 'Citra', role: 'praktikan', classId: 'SI-5A', password: rolePasswords.praktikan },
      { email: 'dina@praktikum.test', name: 'Dina', role: 'praktikan', classId: 'SI-5B', password: rolePasswords.praktikan },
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
        labId: 'lab-2',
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
      ...(account.role === 'aslab' && Array.isArray(account.aslabCourses) ? { aslabCourses: account.aslabCourses } : {}),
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

  const seededFines = data.fines ?? [];
  for (const fine of seededFines) {
    const uid = fine.uid ?? uidByEmail.get(fine.email);
    const acc = accountByEmail.get(fine.email);
    if (!uid) continue;
    const fineId = `${fine.sessionId}_${uid}`;
    await store.createIfMissing(`sessions/${fine.sessionId}/attendance/${uid}`, {
      uid,
      name: acc?.name ?? 'Praktikan',
      classId: acc?.classId ?? 'SI-5B',
      ...(fine.labId ? { labId: fine.labId } : {}),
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
      ...(fine.labId ? { labId: fine.labId } : {}),
      sessionTitle: fine.sessionTitle,
      attendancePath: `sessions/${fine.sessionId}/attendance/${uid}`,
      amount: fine.amount,
      createdAt: new Date(),
      status: fine.status,
      canceledReason: fine.canceledReason ?? null,
      activeOrderId: null,
      paymentLock: null,
    });
  }

  if (seededFines.length > 0) {
    let totalAmount = 0;
    let paidAmount = 0;
    let pendingAmount = 0;
    let failedAmount = 0;
    let canceledAmount = 0;
    let paidCount = 0;
    let pendingCount = 0;
    let failedCount = 0;
    let canceledCount = 0;
    for (const fine of seededFines) {
      const amt = Number(fine.amount) || 0;
      if (fine.status !== 'dibatalkan') totalAmount += amt;
      if (fine.status === 'paid') {
        paidAmount += amt;
        paidCount += 1;
      } else if (fine.status === 'failed') {
        failedAmount += amt;
        failedCount += 1;
        pendingAmount += amt;
      } else if (fine.status === 'dibatalkan') {
        canceledAmount += amt;
        canceledCount += 1;
      } else {
        pendingAmount += amt;
        pendingCount += 1;
      }
    }
    await store.createIfMissing('aggregates/fines', {
      totalAmount,
      paidAmount,
      pendingAmount,
      failedAmount,
      canceledAmount,
      totalCount: seededFines.length,
      paidCount,
      pendingCount,
      failedCount,
      canceledCount,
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
  const isVerifiedLocalEmulator =
    !allowOnline &&
    isLocalEmulatorHost(process.env.FIRESTORE_EMULATOR_HOST) &&
    isLocalEmulatorHost(process.env.FIREBASE_AUTH_EMULATOR_HOST);

  let data;
  if (process.env.SEED_DATA_FILE) {
    data = JSON.parse(await readFile(process.env.SEED_DATA_FILE, 'utf8'));
  } else {
    const rolePasswords = resolveDemoRolePasswords(process.env);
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
        const existing = await auth.getUserByEmail(account.email);
        if (isVerifiedLocalEmulator && !process.env.SEED_DATA_FILE) {
          await auth.updateUser(existing.uid, { password: account.password });
        }
        return existing.uid;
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
        const existing = await transaction.get(ref);
        if (!existing.exists) {
          transaction.create(ref, {
            ...normalized,
            createdAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          });
        } else if (isVerifiedLocalEmulator && !process.env.SEED_DATA_FILE &&
          path.startsWith('users/') && existing.get('role') === 'aslab' &&
          existing.get('aslabCourses') === undefined && Array.isArray(normalized.aslabCourses)) {
          transaction.update(ref, { aslabCourses: normalized.aslabCourses });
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
