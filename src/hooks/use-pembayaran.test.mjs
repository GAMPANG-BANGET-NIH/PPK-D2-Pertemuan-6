import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import { getErrorMessage } from '../utils/errors.ts';

// Drive the actual hook through listener sequences, without a Firebase connection.
const code = ts.transpileModule(readFileSync(new URL('./use-pembayaran.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
function fixture() {
  const slots = [], listeners = {}, effects = [];
  let i = 0;
  const hooks = {
    useState(initial) { const n = i++; if (!(n in slots)) slots[n] = initial;
      return [slots[n], v => { slots[n] = typeof v === 'function' ? v(slots[n]) : v; }]; },
    useCallback: fn => fn, useRef(initial) { return slots[i++] ??= { current: initial }; },
    useEffect(fn, deps) { const n = i++; if (deps.some((d, j) => d !== slots[n]?.deps[j])) effects.push(() => {
      slots[n]?.cleanup?.(); slots[n] = { deps, cleanup: fn() }; }); },
  };
  const subscribe = kind => (uid, next, fail) => { listeners[kind] = { uid, next, fail }; return () => {}; };
  const mods = { react: hooks, './use-network': { useNetwork: () => ({ isOnline: true }) },
    '../services/pembayaran': { subscribeMyFines: subscribe('fines'), subscribeMyPayments: subscribe('payments') },
    '../utils/errors': { getErrorMessage } };
  const exports = {}; new Function('exports', 'require', code)(exports, id => mods[id]);
  return { listeners, render(uid = 'owner') { i = 0; const result = exports.usePembayaran(uid); effects.splice(0).forEach(fn => fn()); return result; } };
}

for (const failed of ['fines', 'payments']) test(`${failed} listener error survives a successful empty sibling snapshot`, () => {
  const f = fixture(); f.render(); const sibling = failed === 'fines' ? 'payments' : 'fines';
  f.listeners[failed].fail({ code: 'permission-denied' }); f.listeners[sibling].next([]);
  const state = f.render();
  assert.equal(state[`${failed}Error`], getErrorMessage({ code: 'permission-denied' }));
  assert.equal(state[`${sibling}Error`], null);
  state.retry(); f.render(); assert.ok(f.render().loadingFines && f.render().loadingPayments);
  f.listeners.fines.next([]); f.listeners.payments.next([]); assert.equal(f.render().loading, false);
});

test('account change hides previous records and ignores callbacks from detached listeners', () => {
  const f = fixture(); f.render(); const previous = f.listeners.fines;
  previous.next([{ id: 'old-record' }]); assert.equal(f.render().fines.length, 1);
  assert.deepEqual(f.render('next').fines, []);
  f.listeners.fines.next([{ id: 'new-record' }]); previous.next([{ id: 'stale' }]);
  assert.deepEqual(f.render('next').fines, [{ id: 'new-record' }]);
});
