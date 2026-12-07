import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { jsx, jsxs } from 'react/jsx-runtime';
import ts from 'typescript';
import * as model from './auth/registration-model.ts';

// Exercise the screen's actual handlers and listener cleanup without a live account.
function screen() {
  let cursor = 0, queued = [], rows, classes, online = true, stopped = 0;
  const slots = [], effects = [], calls = [], hooks = {
    useRef(current) { return slots[cursor++] ??= { current }; },
    useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], v => { slots[i] = typeof v === 'function' ? v(slots[i]) : v; }]; },
    useEffect(fn, deps) { const i = cursor++; if (!effects[i] || deps.some((v,j) => effects[i].deps[j] !== v)) queued.push(() => { effects[i]?.stop?.(); effects[i] = { deps, stop: fn() }; }); },
  };
  const deps = { react: hooks, 'react/jsx-runtime': { jsx, jsxs }, 'expo-router': {},
    'react-native': { View: 'View', Text: 'Text', ActivityIndicator: 'Spinner', ScrollView: 'ScrollView' },
    '@/components/presensi-ui': { ConfirmDialogModal: 'Confirm' }, './auth/registration-model': model,
    './auth/registration-ui': { RegistrationPage: 'Page', Action: 'Action', Choice: 'Choice', FormError: 'Error', styles: {} },
    '@/context/auth-context': { useAuth: () => ({ user: { uid: 'lab', role: 'aslab' } }) },
    '@/hooks/use-network': { useNetwork: () => ({ isOnline: online }) },
    '@/services/registration': { observeQueue: cb => { rows = cb; return () => stopped++; }, decideRegistration: async (...args) => { calls.push(args); } },
    '@/services/praktikum': { subscribeClasses: cb => { classes = cb; return () => stopped++; } },
  };
  const { outputText } = ts.transpileModule(readFileSync(new URL('./aslab-verifikasi.tsx', import.meta.url), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports = {};
  runInNewContext(outputText, { exports, require: id => { assert.ok(id in deps, id); return deps[id]; } });
  const flatten = n => Array.isArray(n) ? n.flatMap(flatten) : !n?.props ? [] : typeof n.type === 'function' ? flatten(n.type(n.props)) : [n, ...flatten(n.props.children), ...flatten(n.props.summaryContent)];
  const render = () => { cursor = 0; const nodes = flatten(exports.default()); const todo = queued; queued = []; todo.forEach(fn => fn()); return nodes; };
  return { render, button: label => render().find(n => n.props.label === label)?.props,
    confirm: () => render().find(n => n.type === 'Confirm')?.props, rows: v => rows(v), classes: v => classes(v),
    offline: () => { online = false; }, calls, cleanup: () => { effects.forEach(e => e?.stop?.()); return stopped; } };
}
const flush = () => new Promise(r => setImmediate(r));
const row = { uid: 'student', name: 'Alya', email: 'a@example.test', requestedRole: 'praktikan', status: 'pending' };

test('Aslab cancel writes nothing; approval requires a selected class and double press sends one decision', async () => {
  const h = screen(); h.render(); await flush(); h.rows([row]);
  h.button('Tolak').onPress(); h.confirm().onCancel(); assert.equal(h.calls.length, 0);
  h.button('Setujui').onPress(); assert.equal(h.confirm().disabled, true); await flush();
  h.classes([{ id: 'B', name: 'Kelas B' }]); h.button('Kelas B (B)').onPress();
  const confirm = h.confirm(); assert.equal(confirm.disabled, false);
  confirm.onConfirm(); confirm.onConfirm(); await flush();
  assert.deepEqual(h.calls, [['lab','student','approved','B','praktikan']]); assert.equal(h.confirm(), undefined); assert.equal(h.cleanup(), 2);
});

test('stale or offline confirmation cannot send a review; rejection needs no class', async () => {
  for (const mode of ['removed', 'offline', 'reject']) {
    const h = screen(); h.render(); await flush(); h.rows([row]); h.button('Tolak').onPress();
    if (mode === 'removed') h.rows([]); else if (mode === 'offline') h.offline();
    const confirm = h.confirm(); assert.equal(confirm.disabled, mode !== 'reject'); confirm.onConfirm(); await flush();
    assert.deepEqual(h.calls, mode === 'reject' ? [['lab','student','rejected',undefined,undefined]] : []);
    h.cleanup();
  }
});
