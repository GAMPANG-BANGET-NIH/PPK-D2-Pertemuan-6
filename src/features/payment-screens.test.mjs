import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { setImmediate as flush } from 'node:timers/promises';
import { Timestamp } from 'firebase/firestore';
import React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import ts from 'typescript';

function load(path, modules, window) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const code = ts.transpileModule(source, { fileName: path, compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
  const exports = {};
  new Function('exports', 'require', 'window', code)(exports, id => { assert.ok(id in modules, id); return modules[id]; }, window);
  return exports;
}

// Exercise the real handlers and render output, without a native runtime.
function screen(name, os = 'android', service) {
  let cursor = 0, checks = 0, opened = [], release;
  const slots = [], effects = [], fine = { id: 'f1', amount: 20000, sessionTitle: 'Basis Data', status: 'pending' };
  const data = { fines: [fine], payments: [], isOnline: true, retry() {},
    payFine: () => new Promise(resolve => { release = () => resolve({ redirectUrl: 'https://app.sandbox.midtrans.com/snap/v2/vtweb/test' }); }) };
  const hooks = { useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = initial;
    return [slots[i], v => { slots[i] = typeof v === 'function' ? v(slots[i]) : v; }]; },
    useRef(initial) { const i = cursor++; return slots[i] ??= { current: initial }; },
    useEffect(effect, deps) {
      const i = cursor++;
      if (deps.some((dep, j) => dep !== slots[i]?.deps[j])) effects.push(() => {
        slots[i]?.cleanup?.(); slots[i] = { deps, cleanup: effect() };
      });
    }, useMemo: fn => fn(), useCallback: fn => fn };
  const errors = { getErrorMessage: () => 'Tidak dapat memverifikasi.' };
  const history = service && load('../hooks/use-pembayaran.ts', { react: hooks, '../services/pembayaran': service,
    '../utils/errors': errors, './use-network': { useNetwork: () => ({ isOnline: data.isOnline }) } });
  const mods = { react: hooks, 'react/jsx-runtime': jsxRuntime, 'react-native': { View: 'View', Text: 'Text', ActivityIndicator: 'Spinner', Platform: { OS: os } },
    'expo-router': { router: {} }, 'expo-web-browser': { openBrowserAsync: async url => { opened.push(['native', url]); return { type: 'dismiss' }; } },
    '../components/presensi-ui': { Action: 'Action', StatusPill: 'Pill', UI: {}, sheet: {} }, '../components/role-screen': { RoleScreen: 'Screen' },
    '../hooks/use-pembayaran': history ?? { usePembayaran: () => data }, '../services/pembayaran': { checkPaymentStatus: async () => { checks++; return 'paid'; } },
    '../utils/errors': errors };
  const exports = load(`./${name}.tsx`, mods,
    { location: { assign: url => opened.push(['web', url]) } });
  function walk(el) {
    if (Array.isArray(el)) return el.flatMap(walk);
    if (!React.isValidElement(el)) return typeof el === 'string' ? [el] : [];
    if (typeof el.type === 'function') return walk(el.type(el.props));
    return [el, ...walk(el.props.children)];
  }
  function render() {
    cursor = 0;
    const output = walk(exports.default({ user: { uid: 'u' } }));
    effects.splice(0).forEach(run => run());
    return output;
  }
  return { data, opened, release: () => release(), checks: () => checks,
    text: () => render().filter(x => typeof x === 'string').join(' '),
    node: type => render().find(x => x.type === type)?.props,
    action: title => render().find(x => x.type === 'Action' && x.props.title === title)?.props };
}

for (const os of ['android', 'web']) test(`${os}: one hosted checkout; opening/dismissing never settles a fine`, async () => {
  const s = screen('tagihan', os); const pay = s.action('Bayar Rp20.000');
  assert.equal(pay.disabled, false); pay.onPress();
  assert.equal(s.action('Bayar Rp20.000').busy, true); assert.equal(s.action('Cek Status Pembayaran').disabled, true);
  pay.onPress(); s.release(); await flush();
  assert.deepEqual(s.opened, [[os === 'web' ? 'web' : 'native', 'https://app.sandbox.midtrans.com/snap/v2/vtweb/test']]);
  assert.equal(s.data.fines[0].status, 'pending'); assert.equal(s.checks(), 0);
  s.action('Cek Status Pembayaran').onPress(); await flush(); assert.equal(s.checks(), 1); assert.match(s.text(), /Lunas \(terverifikasi\)/);
  s.data.isOnline = false; assert.equal(s.action('Bayar Rp20.000').disabled, true);
});

test('screens show read failures and retry, never successful-empty copy; history survives absent fine details', () => {
  const f = screen('tagihan'); f.data.fines = []; f.data.finesError = 'Tidak ada akses';
  assert.match(f.text(), /Tagihan tidak dapat dimuat/); assert.doesNotMatch(f.text(), /Belum ada tagihan/); assert.ok(f.action('Coba lagi'));
  const h = screen('riwayat-pembayaran'); h.data.paymentsError = 'Tidak ada akses';
  assert.match(h.text(), /Riwayat tidak dapat dimuat/); assert.doesNotMatch(h.text(), /Belum ada riwayat/);
  h.data.paymentsError = null; h.data.finesError = 'Rincian gagal'; h.data.fines = [];
  h.data.payments = [{ id: 'historical', fineId: 'f1', orderId: 'historical', status: 'success', amount: 20000 }];
  assert.match(h.text(), /historical/); assert.match(h.text(), /Rincian gagal/);
  h.data.finesError = null; h.data.payments = []; assert.match(h.text(), /Belum ada riwayat pembayaran/);
});

test('history waits for bill details before rendering session and dates', () => {
  const h = screen('riwayat-pembayaran');
  const issued = new Date('2026-10-12T19:00:00Z');
  const transacted = new Date('2026-10-15T06:42:00Z');
  const fine = { ...h.data.fines[0], createdAt: issued };
  h.data.fines = [];
  h.data.loadingFines = true;
  h.data.payments = [{ id: 'p1', fineId: fine.id, orderId: 'order1', amount: fine.amount, status: 'success', transactionTime: transacted }];
  assert.equal(h.node('Spinner')?.accessibilityLabel, 'Memuat riwayat pembayaran');
  assert.doesNotMatch(h.text(), /Tagihan f1|Tanggal tagihan: —/);

  h.data.loadingFines = false;
  h.data.fines = [fine];
  assert.equal(h.node('Spinner'), undefined);
  assert.match(h.text(), /Basis Data/);
  assert.match(h.text(), /Tanggal tagihan:\s*13 Okt 2026/);
  assert.match(h.text(), /Waktu transaksi:\s*15 Okt 2026, 13[.:]42 WIB/);
  assert.match(h.text(), /Rp\s*20\.000/);
  assert.equal(h.node('Pill')?.label, 'Berhasil');
});

test('open history updates after a payment snapshot without refreshing or checking status', async () => {
  const listeners = {}, subscriptions = [];
  const service = load('../services/pembayaran.ts', {
    'firebase/firestore': {
      Timestamp, collection: (_, name) => name, doc: (_, ...path) => path.join('/'),
      where: (...args) => args, query: (name, filter) => ({ name, filter }),
      onSnapshot: ({ name, filter }, ...args) => {
        assert.deepEqual(filter, ['uid', '==', 'u']);
        listeners[name] = args.at(-2); subscriptions.push(name); return () => {};
      },
      getDoc: async path => {
        assert.equal(path, 'laboratories/lab-db');
        return { data: () => ({ name: 'Lab Basis Data' }) };
      },
    },
    'firebase/functions': { httpsCallable: () => assert.fail('history called the server manually') },
    '../lib/firebase': { db: {}, functions: {} },
  });
  const emit = (name, id, data) => listeners[name]({ docs: [{ id, data: () => data }] });
  const h = screen('riwayat-pembayaran', 'android', service);
  assert.ok(h.node('Spinner'));
  emit('fines', 'f1', { uid: 'u', sessionTitle: 'Basis Data', labId: 'lab-db' });
  const payment = { uid: 'u', fineId: 'f1', amount: 20000, status: 'pending', createdAt: Timestamp.fromDate(new Date('2026-10-14T16:58:00Z')) };
  emit('payments', 'p1', payment);
  assert.equal(h.node('Pill')?.label, 'Menunggu verifikasi');
  assert.match(h.text(), /Tanggal bayar:\s*—/);

  emit('payments', 'p1', { ...payment, status: 'success', paidAt: Timestamp.fromDate(new Date('2026-10-14T17:01:00Z')) });
  assert.equal(h.node('Pill')?.label, 'Berhasil');
  assert.match(h.text(), /Sesi:\s*Basis Data/);
  assert.match(h.text(), /Nominal:\s*Rp\s*20\.000/);
  assert.match(h.text(), /Tanggal bayar:\s*15 Okt 2026, 00[.:]01 WIB/);
  await flush();
  assert.match(h.text(), /Lab:\s*Lab Basis Data/);
  assert.equal(h.node('Pill')?.label, 'Berhasil');
  assert.deepEqual(subscriptions, ['fines', 'payments']);
});

test('history never presents a legacy transaction or an unsuccessful order as a payment date', () => {
  const h = screen('riwayat-pembayaran');
  const transactionTime = new Date('2026-10-14T17:01:00Z');
  const payment = { id: 'p1', fineId: 'f1', orderId: 'p1', amount: 10000, status: 'success', transactionTime };
  h.data.payments = [payment];
  assert.match(h.text(), /Lab:\s*Tidak tersedia/);
  assert.match(h.text(), /Tanggal bayar:\s*Tidak tersedia/);
  assert.match(h.text(), /Waktu transaksi:\s*15 Okt 2026, 00[.:]01 WIB/);

  h.data.fines[0].labId = 'lab-db';
  h.data.payments = [{ ...payment, status: 'failed', paidAt: transactionTime }];
  assert.equal(h.node('Pill')?.label, 'Gagal');
  assert.match(h.text(), /Tanggal bayar:\s*—/);
  assert.match(h.text(), /Lab:\s*ID lab-db/);
});
