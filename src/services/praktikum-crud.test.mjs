import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const schedule = {
  classId: 'SI-5A', course: 'Basis Data', dayOfWeek: 2,
  startTime: '08:00', endTime: '09:40', room: 'Ruang 1',
};

const session = {
  classId: 'SI-5A', scheduleId: null, title: 'Pertemuan 1', date: '2026-12-08',
  startTime: '08:00', endTime: '09:40',
};

const source = ts.transpileModule(readFileSync(new URL('./praktikum.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function loadPraktikum(fixtures = {}) {
  const documents = new Map(Object.entries({
    'classes/SI-5A': { name: 'SI-5A' },
    'users/as1': { name: 'Asisten Nara', role: 'asprak' },
    'laboratories/lab-a': { name: 'Lab Basis Data', active: true },
    'laboratories/lab-a/asprak/as1': { uid: 'as1' },
    ...fixtures,
  }));
  const writes = [];
  const listeners = [];
  const snapshot = (path) => ({ id: path.split('/').at(-1), exists: () => documents.has(path), data: () => documents.get(path) });
  const getDoc = async (path) => snapshot(path);
  const querySnapshot = (request) => {
    const { path, filters } = typeof request === 'string' ? { path: request, filters: [] } : request;
    const docs = [...documents.keys()].filter((key) => key.startsWith(`${path}/`) && !key.slice(path.length + 1).includes('/')
      && filters.every(([field, op, value]) => op === 'limit' || (op === '==' && documents.get(key)[field] === value))).map(snapshot);
    return { docs, empty: docs.length === 0 };
  };
  const firestore = {
    Timestamp: class {},
    collection: (_db, ...parts) => parts.join('/'),
    doc: (dbOrCollection, ...parts) => parts.length ? parts.join('/') : `${dbOrCollection}/new`,
    getDoc,
    getDocFromServer: getDoc,
    getDocs: async (request) => querySnapshot(request),
    getDocsFromServer: async (request) => querySnapshot(request),
    onSnapshot: (request, callback) => {
      const entry = { request, emit: () => callback(querySnapshot(request)), stopped: false };
      listeners.push(entry);
      return () => { entry.stopped = true; };
    },
    query: (path, ...filters) => ({ path, filters }),
    where: (...filter) => filter,
    limit: () => ['', 'limit'],
    serverTimestamp: () => 'server-timestamp',
    setDoc: async (path, fields) => {
      writes.push({ path, fields });
      documents.set(path, fields);
    },
    updateDoc: async (path, fields) => {
      writes.push({ path, fields });
      documents.set(path, { ...documents.get(path), ...fields });
    },
    deleteDoc: async (path) => {
      writes.push({ path });
      documents.delete(path);
    },
  };
  const exports = {};
  new Function('exports', 'require', source)(exports, (id) => {
    if (id === 'firebase/firestore') return firestore;
    if (id === '@/lib/firebase') return { db: {}, auth: { currentUser: { uid: 'as1' } } };
    throw new Error(`Unexpected import: ${id}`);
  });
  return { ...exports, documents, listeners, writes };
}

test('editing a schedule without a lab field preserves its stored lab', async () => {
  const service = loadPraktikum({ 'schedules/s1': { ...schedule, labId: 'lab-a' } });
  await service.updateSchedule('s1', { ...schedule, room: 'Ruang 2' });
  assert.equal(service.documents.get('schedules/s1').room, 'Ruang 2');
  assert.equal(service.documents.get('schedules/s1').labId, 'lab-a');
  assert.equal(Object.hasOwn(service.writes[0].fields, 'labId'), false);
  await assert.rejects(service.updateSchedule('s1', { ...schedule, labId: null }), /laboratorium jadwal/i);
  assert.equal(service.writes.length, 1);
});

test('creating a session requires an assigned lab before any write', async () => {
  const service = loadPraktikum({ 'laboratories/lab-outside': { name: 'Lab Lain', active: true } });
  await assert.rejects(service.createSession(session), /Pilih laboratorium/);
  await assert.rejects(service.createSession({ ...session, labId: 'lab-outside' }), /penugasan/);
  assert.equal(service.writes.length, 0);

  await service.createSession({ ...session, labId: 'lab-a' });
  assert.deepEqual(service.writes, [{ path: 'sessions/new', fields: {
    ...session, labId: 'lab-a', status: 'belum_dibuka', openedAt: null, closedAt: null,
    createdBy: 'as1', asprakName: 'Asisten Nara', createdAt: 'server-timestamp',
  } }]);
});

test('editing session details preserves its stored lab and lifecycle fields', async () => {
  const existing = { ...session, labId: 'lab-a', status: 'dibuka', openedAt: 'yesterday' };
  const service = loadPraktikum({ 'sessions/s1': existing });
  await service.updateSession('s1', { ...session, title: 'Judul baru' });
  assert.deepEqual(service.documents.get('sessions/s1'), { ...existing, title: 'Judul baru' });
  assert.equal(Object.hasOwn(service.writes[0].fields, 'labId'), false);
  await assert.rejects(service.updateSession('s1', { ...session, labId: 'lab-outside' }), /laboratorium sesi/i);
  await assert.rejects(service.updateSession('s1', { ...session, labId: null }), /laboratorium sesi/i);
  assert.equal(service.writes.length, 1);
});

test('a session cannot use a schedule from another lab even in the same class', async () => {
  const service = loadPraktikum({ 'schedules/other': { ...schedule, labId: 'lab-outside' } });
  await assert.rejects(service.createSession({ ...session, labId: 'lab-a', scheduleId: 'other' }), /jadwal.*laboratorium/i);
  assert.equal(service.writes.length, 0);
});

test('CRUD listeners query a selected lab and retain its relation in the returned rows', () => {
  const service = loadPraktikum({
    'sessions/own': { ...session, labId: 'lab-a' },
    'sessions/other': { ...session, labId: 'lab-outside' },
    'schedules/own': { ...schedule, labId: 'lab-a' },
    'schedules/other': { ...schedule, labId: 'lab-outside' },
  });
  for (const [subscribe, path] of [[service.subscribeSessions, 'sessions'], [service.subscribeSchedules, 'schedules']]) {
    const received = [];
    const stop = subscribe(null, (rows) => received.push(...rows), assert.fail, 'lab-a');
    const listener = service.listeners.at(-1);
    assert.deepEqual(listener.request, { path, filters: [['labId', '==', 'lab-a']] });
    listener.emit();
    assert.deepEqual(received.map(({ id, labId }) => [id, labId]), [['own', 'lab-a']]);
    stop();
      assert.equal(listener.stopped, true);
  }
});

test('new schedules must link to an active assigned lab', async () => {
  const service = loadPraktikum({
    'laboratories/lab-outside': { active: true },
    'laboratories/lab-inactive': { active: false },
    'laboratories/lab-inactive/asprak/as1': { uid: 'as1' },
  });
  await assert.rejects(service.createSchedule(schedule), /Pilih laboratorium/);
  await assert.rejects(service.createSchedule({ ...schedule, labId: 'lab-outside' }), /penugasan/);
  await assert.rejects(service.createSchedule({ ...schedule, labId: 'lab-inactive' }), /nonaktif/);
  assert.equal(service.writes.length, 0);
  await service.createSchedule({ ...schedule, labId: 'lab-a' });
  assert.equal(service.documents.get('schedules/new').labId, 'lab-a');
});

test('delete rejects a session or schedule outside current assignment', async () => {
  const service = loadPraktikum({
    'sessions/other': { ...session, labId: 'lab-outside' },
    'schedules/other': { ...schedule, labId: 'lab-outside' },
  });
  await assert.rejects(service.deleteSession('other'), /penugasan/);
  await assert.rejects(service.deleteSchedule('other'), /penugasan/);
  assert.equal(service.writes.length, 0);
});

test('delete blocks sessions with attendance but removes a session without attendance', async () => {
  const service = loadPraktikum({
    'sessions/recorded': { ...session, labId: 'lab-a' },
    'sessions/recorded/attendance/p1': { classId: session.classId },
    'sessions/empty': { ...session, labId: 'lab-a' },
  });
  await assert.rejects(service.deleteSession('recorded'), /sudah memiliki presensi/);
  assert.equal(service.documents.has('sessions/recorded'), true);
  await service.deleteSession('empty');
  assert.deepEqual(service.writes, [{ path: 'sessions/empty' }]);
  assert.equal(service.documents.has('sessions/empty'), false);
});
