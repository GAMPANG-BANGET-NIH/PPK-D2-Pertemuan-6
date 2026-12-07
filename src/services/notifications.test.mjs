import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

function loadNotificationsService(extra = {}) {
  const calls = { channels: [], sets: [], deletes: [] };
  const source = readFileSync(new URL('./notifications.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  const mod = { exports: {} };
  const fn = new Function('exports', 'require', 'module', outputText);
  fn(mod.exports, (id) => {
    if (id === 'expo-notifications') {
      return {
        PermissionStatus: { GRANTED: 'granted', DENIED: 'denied', UNDETERMINED: 'undetermined' },
        AndroidImportance: { MAX: 5 },
        setNotificationChannelAsync: async (...args) => {
          calls.channels.push(args);
          calls.order = [...(calls.order ?? []), 'channel'];
        },
        getPermissionsAsync: async () => ({ status: 'granted', canAskAgain: true }),
        requestPermissionsAsync: async () => ({ status: 'granted', canAskAgain: true }),
        getDevicePushTokenAsync: async () => {
          calls.tokens = (calls.tokens ?? 0) + 1;
          calls.order = [...(calls.order ?? []), 'token'];
          return { data: 'native-token-1' };
        },
        ...extra.notifications,
      };
    }
    if (id === 'expo-device') {
      return { isDevice: extra.isDevice ?? true };
    }
    if (id === 'expo-constants') {
      return { expoConfig: { extra: { eas: { projectId: 'mock-project-id' } } } };
    }
    if (id === 'react-native') {
      return { Platform: { OS: 'android' } };
    }
    if (id === '../lib/firebase') {
      return { db: {} };
    }
    if (id === 'firebase/firestore') {
      return {
        doc: (_db, ...segments) => ({ path: segments.join('/') }),
        setDoc: async (ref, data) => {
          calls.sets.push({ path: ref.path, data });
        },
        deleteDoc: async (ref) => {
          calls.deletes.push(ref.path);
        },
        serverTimestamp: () => 'SERVER_TS',
      };
    }
    throw new Error(`Unexpected require: ${id}`);
  }, mod);

  return { mod: mod.exports, calls };
}

const { mod: defaultMod } = loadNotificationsService();
const { formatTargetedNotification } = defaultMod;

test('formatTargetedNotification formats session_opened notification correctly', () => {
  const payload = formatTargetedNotification({
    type: 'session_opened',
    sessionTitle: 'Pemrograman Web Pertemuan 6',
    classId: 'SI-5A',
    labName: 'Lab Komputer 3',
  });

  assert.equal(payload.title, 'Sesi Praktikum Dibuka: Pemrograman Web Pertemuan 6');
  assert.ok(payload.body.includes('SI-5A'));
  assert.ok(payload.body.includes('Lab Komputer 3'));
  assert.equal(payload.data?.type, 'session_opened');
  assert.equal(payload.data?.classId, 'SI-5A');
});

test('formatTargetedNotification formats schedule_changed notification correctly', () => {
  const payload = formatTargetedNotification({
    type: 'schedule_changed',
    course: 'Basis Data Lanjut',
    classId: 'SI-5B',
  });

  assert.equal(payload.title, 'Perubahan Jadwal Praktikum');
  assert.ok(payload.body.includes('Basis Data Lanjut'));
  assert.ok(payload.body.includes('SI-5B'));
  assert.equal(payload.data?.type, 'schedule_changed');
});

test('formatTargetedNotification formats permission_decided approved correctly', () => {
  const payload = formatTargetedNotification({
    type: 'permission_decided',
    sessionTitle: 'Sesi 1 Mobile',
    status: 'disetujui',
  });

  assert.equal(payload.title, 'Pengajuan Izin: Disetujui');
  assert.ok(payload.body.includes('disetujui'));
  assert.ok(payload.body.includes('Sesi 1 Mobile'));
  assert.equal(payload.data?.status, 'disetujui');
});

test('formatTargetedNotification formats permission_decided rejected correctly', () => {
  const payload = formatTargetedNotification({
    type: 'permission_decided',
    sessionTitle: 'Sesi 2 Basis Data',
    status: 'ditolak',
  });

  assert.equal(payload.title, 'Pengajuan Izin: Ditolak');
  assert.ok(payload.body.includes('ditolak'));
  assert.equal(payload.data?.status, 'ditolak');
});

test('formatTargetedNotification formats fine.created, payment.success, and payment.failed', () => {
  const finePayload = formatTargetedNotification({
    type: 'fine.created',
    sessionTitle: 'Sesi 3 Visi Komputer',
    amount: 15000,
    fineId: 'f1',
  });
  assert.equal(finePayload.title, 'Tagihan Denda Keterlambatan');
  assert.ok(finePayload.body.includes('Sesi 3 Visi Komputer'));
  assert.equal(finePayload.data?.type, 'fine.created');

  const successPayload = formatTargetedNotification({
    type: 'payment.success',
    sessionTitle: 'Sesi 3 Visi Komputer',
    amount: 15000,
    orderId: 'ORD-1',
  });
  assert.equal(successPayload.title, 'Pembayaran Denda Berhasil');
  assert.equal(successPayload.data?.orderId, 'ORD-1');

  const failedPayload = formatTargetedNotification({
    type: 'payment.failed',
    sessionTitle: 'Sesi 3 Visi Komputer',
    amount: 15000,
    orderId: 'ORD-2',
  });
  assert.equal(failedPayload.title, 'Pembayaran Denda Gagal');
  assert.equal(failedPayload.data?.orderId, 'ORD-2');
});

test('token rotation uses the supplied native token without requesting a second one', async () => {
  let requested = 0;
  const { mod } = loadNotificationsService({ notifications: { getDevicePushTokenAsync: async () => { requested += 1; return { data: 'native-next' }; } } });
  const rotated = { type: 'android', data: 'fixture-native' };
  assert.equal(await mod.getPushToken(rotated), 'fixture-native');
  assert.equal(requested, 0);
});

test('Android notification channel is configured before getPushToken and token registration/logout works per UID', async () => {
  const { mod, calls } = loadNotificationsService({ isDevice: true });
  const token = await mod.getPushToken();
  assert.equal(token, 'native-token-1');
  assert.equal(calls.channels.length, 1);
  assert.equal(calls.channels[0][0], 'default');
  assert.equal(calls.tokens, 1);
  assert.deepEqual(calls.order, ['channel', 'token']);

  await mod.registerPushToken('uid-andi', token, 'dev-1', 'android');
  assert.equal(calls.sets.length, 1);
  assert.equal(calls.sets[0].path, 'users/uid-andi/pushTokens/dev-1');
  assert.equal(calls.sets[0].data.token, token);

  await mod.unregisterPushToken('uid-andi', 'dev-1');
  assert.deepEqual(calls.deletes, ['users/uid-andi/pushTokens/dev-1']);
});
