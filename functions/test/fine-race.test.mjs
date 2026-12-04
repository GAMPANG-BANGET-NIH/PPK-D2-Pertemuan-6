// Build Functions, then run with a disposable loopback Firestore emulator for demo-prak06-fine-race.
// FIRESTORE_EMULATOR_HOST=127.0.0.1:<port> node --test functions/test/fine-race.test.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, mock, test } from 'node:test';
import { getFirestore } from 'firebase-admin/firestore';

assert.match(process.env.FIRESTORE_EMULATOR_HOST ?? '', /^127\.0\.0\.1:[1-9]\d{0,4}$/);
process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: 'demo-prak06-fine-race' });
process.env.GCLOUD_PROJECT = 'demo-prak06-fine-race';
delete process.env.GOOGLE_APPLICATION_CREDENTIALS;

const fetch = mock.method(globalThis, 'fetch', () => { throw new Error('No outbound requests'); });
const require = createRequire(import.meta.url);
const { onAttendanceCreated, onPermissionUpdated } = require(process.env.FINE_RACE_ENTRY ?? '../lib/index.js');
const db = getFirestore();
after(async () => {
  await db.terminate();
  assert.equal(fetch.mock.callCount(), 0);
});

async function fixture(withPermission = true) {
  const uid = 'student';
  const lab = db.collection('laboratories').doc();
  const session = db.collection('sessions').doc();
  const attendance = session.collection('attendance').doc(uid);
  const fineId = `${session.id}_${uid}`;
  const fine = db.doc(`fines/${fineId}`);
  const permission = db.doc(`permissions/${fineId}`);
  const notice = db.doc(`pushDeliveries/fine_created_${fineId}_${uid}`);
  const batch = db.batch()
    .set(lab, { lateFineAmount: 12000 })
    .set(session, { labId: lab.id, title: 'Practikum' })
    .set(attendance, { uid, name: 'Student', onTime: false, lateMinutes: 2 });
  if (withPermission) batch.set(permission, { sessionId: session.id, uid, status: 'menunggu' });
  await batch.commit();
  const attendanceSnap = await attendance.get();
  return {
    fine, notice, attendance, attendanceSnap,
    fines: db.collection('fines').where('sessionId', '==', session.id),
    issue: () => onAttendanceCreated.run({ params: { sessionId: session.id, uid }, data: attendanceSnap }),
    async approve() {
      const before = await permission.get();
      await permission.update({ status: 'disetujui' });
      const after = await permission.get();
      assert.equal(after.get('status'), 'disetujui');
      await onPermissionUpdated.run({ params: { permissionId: permission.id }, data: { before, after } });
    },
  };
}

test('approval processed before the fine transaction leaves no fine or creation notice', async (t) => {
  const f = await fixture();
  const runTransaction = db.runTransaction.bind(db);
  const issueTransaction = t.mock.method(db, 'runTransaction', async (...args) => {
    issueTransaction.mock.restore();
    await f.approve();
    assert.equal((await f.fine.get()).exists, false, 'approval handler finished before issuance');
    return runTransaction(...args);
  });

  await f.issue();

  assert.equal(issueTransaction.mock.callCount(), 1);
  const fine = await f.fine.get();
  assert.equal(fine.exists, false, `unexpected fine after approval: ${fine.get('status')}`);
  assert.equal((await f.notice.get()).exists, false);
  assert.deepEqual((await f.attendance.get()).data(), f.attendanceSnap.data());
});

test('duplicate late attendance with no permission issues exactly one fixed fine', async () => {
  const f = await fixture(false);

  await Promise.all([f.issue(), f.issue()]);

  assert.deepEqual((await f.fines.get()).docs.map((doc) => doc.id), [f.fine.id]);
  const fine = (await f.fine.get()).data();
  assert.equal(fine.status, 'pending');
  assert.equal(fine.amount, 12000);
  assert.equal(fine.attendancePath, f.attendance.path);
  assert.equal((await f.notice.get()).get('key'), f.notice.id);
});

test('approval after issuance cancels the fine without changing attendance', async () => {
  const f = await fixture();
  await f.issue();
  assert.equal((await f.fine.get()).get('status'), 'pending');

  await f.approve();
  await f.issue();

  const fine = (await f.fine.get()).data();
  assert.equal(fine.status, 'dibatalkan');
  assert.equal(fine.canceledReason, 'Izin disetujui oleh Asprak');
  assert.deepEqual((await f.attendance.get()).data(), f.attendanceSnap.data());
});
