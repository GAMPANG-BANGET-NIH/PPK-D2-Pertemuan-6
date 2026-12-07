import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

function loadAttendanceVerification({ profile = {}, session = null, laboratory = null, writes = [] } = {}) {
  const source = readFileSync(new URL('./attendance-verification.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  const errorsSource = readFileSync(new URL('../utils/errors.ts', import.meta.url), 'utf8');
  const errorsCode = ts.transpileModule(errorsSource, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const errorsMod = { exports: {} };
  new Function('exports', 'require', 'module', errorsCode)(errorsMod.exports, () => ({}), errorsMod);

  const mod = { exports: {} };
  const fn = new Function('exports', 'require', 'module', outputText);
  fn(mod.exports, (id) => {
    if (id === '../lib/firebase') {
      return { db: {} };
    }
    if (id === '../utils/errors') {
      return errorsMod.exports;
    }
    if (id === 'firebase/firestore') {
      return {
        doc: (_db, ...segments) => segments.join('/'),
        getDoc: async (path) => {
          if (path.startsWith('users/')) return { data: () => profile };
          if (path.startsWith('sessions/')) return { data: () => session ?? undefined };
          if (path.startsWith('laboratories/')) return { data: () => laboratory ?? undefined };
          return { data: () => undefined };
        },
        setDoc: async (path, data) => {
          writes.push({ path, data });
        },
        serverTimestamp: () => 'SERVER_TS',
      };
    }
    throw new Error(`Unexpected require: ${id}`);
  }, mod);

  return mod.exports;
}

const { calculateHaversineDistanceMeters, validateGeolocation } = loadAttendanceVerification();

test('calculateHaversineDistanceMeters returns 0 for identical coordinates', () => {
  const d = calculateHaversineDistanceMeters(-6.200000, 106.816666, -6.200000, 106.816666);
  assert.equal(d, 0);
});

test('calculateHaversineDistanceMeters accurately calculates short distance', () => {
  // ~111 meters per 0.001 degree of latitude
  const d = calculateHaversineDistanceMeters(-6.200000, 106.816666, -6.200500, 106.816666);
  assert.ok(d > 50 && d < 65, `Expected distance ~55m, got ${d}`);
});

test('validateGeolocation passes when within lab radius and accuracy is high', () => {
  const result = validateGeolocation({
    userLat: -6.200100,
    userLon: 106.816666,
    userAccuracy: 15, // 15m is good
    labLat: -6.200000,
    labLon: 106.816666,
    labRadiusMeters: 50, // 50m radius
  });

  assert.equal(result.valid, true);
  assert.equal(result.reason, 'within_radius');
  assert.ok(result.distanceMeters <= 50);
});

test('validateGeolocation fails when outside lab radius', () => {
  const result = validateGeolocation({
    userLat: -6.202000, // ~220m away
    userLon: 106.816666,
    userAccuracy: 10,
    labLat: -6.200000,
    labLon: 106.816666,
    labRadiusMeters: 50,
  });

  assert.equal(result.valid, false);
  assert.equal(result.reason, 'outside_radius');
  assert.ok(result.distanceMeters > 50);
  assert.match(result.message, /di luar area laboratorium/i);
});

test('validateGeolocation rejects when GPS accuracy is too low', () => {
  const result = validateGeolocation({
    userLat: -6.200010,
    userLon: 106.816666,
    userAccuracy: 85, // 85m is too poor (> 50m threshold)
    labLat: -6.200000,
    labLon: 106.816666,
    labRadiusMeters: 50,
    maxAccuracyThresholdMeters: 50,
  });

  assert.equal(result.valid, false);
  assert.equal(result.reason, 'accuracy_too_low');
  assert.match(result.message, /terlalu rendah/i);
});

test('verifyAndRecordAttendance writes the attendance document and rejects invalid role/class', async () => {
  const writes = [];
  const { verifyAndRecordAttendance } = loadAttendanceVerification({
    profile: { name: 'Andi', classId: 'SI-5B' },
    session: { labId: 'lab-a' },
    laboratory: { latitude: -7.052, longitude: 110.4402, radiusMeters: 50 },
    writes,
  });

  await assert.rejects(
    () =>
      verifyAndRecordAttendance(
        { uid: 'u1', name: 'Rina', email: 'r@t.test', role: 'asprak', classId: null },
        's1',
        { latitude: -7.05, longitude: 110.44, accuracy: 10 },
      ),
    /Hanya praktikan/i,
  );

  await assert.rejects(
    () =>
      verifyAndRecordAttendance(
        { uid: 'u3', name: 'Budi', email: 'b@t.test', role: 'praktikan', classId: null },
        's1',
        { latitude: -7.05, longitude: 110.44, accuracy: 10 },
      ),
    /belum terdaftar di kelas/i,
  );

  const res = await verifyAndRecordAttendance(
    { uid: 'u2', name: 'Nama Dari Form', email: 'a@t.test', role: 'praktikan', classId: 'SI-5B' },
    ' s2 ',
    { latitude: -7.052, longitude: 110.4402, accuracy: 12 },
  );

  assert.equal(res.success, true);
  assert.equal(res.distanceMeters, 0);
  assert.match(res.message, /Posisi valid/);
  assert.deepEqual(writes, [
    {
      path: 'sessions/s2/attendance/u2',
      data: {
        uid: 'u2',
        name: 'Andi',
        classId: 'SI-5B',
        attendedAt: 'SERVER_TS',
        latitude: -7.052,
        longitude: 110.4402,
        accuracy: 12,
      },
    },
  ]);
});
