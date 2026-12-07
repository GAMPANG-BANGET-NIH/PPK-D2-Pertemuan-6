import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import { jsx, jsxs } from 'react/jsx-runtime';

test('login toggles masking twice without changing the typed password or submitting', () => {
  const states = []; let cursor = 0, submits = 0;
  const native = new Proxy({ Platform: { OS: 'web' }, StyleSheet: { create: x => x } }, { get: (o,k) => o[k] ?? k });
  const modules = {
    react: { useState(initial) { const i = cursor++; if (!(i in states)) states[i] = initial; return [states[i], v => { states[i] = typeof v === 'function' ? v(states[i]) : v; }]; }, useRef: current => ({ current }) },
    'react/jsx-runtime': { jsx, jsxs }, 'react-native': native, 'react-native-safe-area-context': {}, 'expo-symbols': {},
    '@/context/auth-context': { useAuth: () => ({ signIn: () => submits++ }), useAuthNotice: () => null }, '@/hooks/use-network': { useNetwork: () => ({ isOnline: true }) },
    '@/constants/design': { Derived:{}, Hero:{}, OnHero:{}, Palette:{}, Shape:{} }, './validation': {}, 'expo-router': {},
  };
  const src = readFileSync(new URL('./login.tsx', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(src, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const mod = {}; new Function('exports', 'require', outputText)(mod, k => modules[k] ?? {});
  function field(label) { cursor = 0; const visit = n => n?.props?.accessibilityLabel === label ? n.props : [n?.props?.children].flat(Infinity).filter(Boolean).map(c => c?.props ? visit(c) : null).find(Boolean); return visit(mod.default()); }
  assert.equal(field('Password').secureTextEntry, true);
  field('Password').onChangeText('sample typo');
  for (const [label, hidden] of [['Tampilkan password', false], ['Sembunyikan password', true]]) {
    const button = field(label); assert.ok(button, label); button.onPress();
    assert.equal(field('Password').secureTextEntry, hidden); assert.equal(field('Password').value, 'sample typo');
  }
  assert.equal(submits, 0);
});
