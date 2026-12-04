import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as model from './registration-model.ts';

const require = createRequire(import.meta.url), React = require('react'), native = require('react-native-web');
const { renderToStaticMarkup } = require('react-dom/server');
const auth = { user: null, registration: undefined, loading: false };
const imports = { react: React, 'react/jsx-runtime': require('react/jsx-runtime'), 'react-native': native,
  'react-native-safe-area-context': { SafeAreaView: native.View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) },
  'expo-router': { router: { push() {}, replace() {} } }, '../../assets/images/hero-statue.png': { uri: 'statue.png' },
  '@/context/auth-context': { useAuth: () => auth, useAuthNotice: () => null }, '@/hooks/use-network': { useNetwork: () => ({ isOnline: true }) },
  './registration-model': model,
};
function load(path, extra = {}) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } });
  const exports = {}, deps = { ...imports, ...extra };
  runInNewContext(outputText, { exports, require: id => { assert.ok(id in deps, `unexpected import: ${id}`); return deps[id]; } });
  return exports;
}
function applicant(state) {
  auth.registration = state;
  const ui = load('../../components/presensi-ui.tsx');
  const shared = load('./registration-ui.tsx', { '@/components/presensi-ui': ui });
  const screens = load('./registration.tsx', { './registration-ui': shared, './validation': { validateLogin: () => null } });
  return renderToStaticMarkup(React.createElement(state ? screens.RegistrationStatusScreen : screens.RegisterScreen));
}
test('public entry explains both roles, explicit recovery, and no immediate access', () => {
  const html = applicant(undefined);
  for (const content of ['Daftar akun', 'Praktikan', 'Asprak', 'Aslab', 'Lanjutkan pendaftaran', 'type="password"']) assert.ok(html.includes(content), content);
});
test('draft alone offers two role options; pending/rejected show status, no role controls, and exit', () => {
  const base = { uid: 'a', email: 'a@example.test', name: 'Alya', requestedRole: 'asprak' };
  const draft = applicant({ ...base, status: 'draft' });
  assert.match(draft, /Kirim pengajuan/); assert.match(draft, /Praktikan/); assert.match(draft, /Asprak/);
  for (const [status, text] of [['pending', 'Menunggu verifikasi'], ['rejected', 'Pengajuan ditolak'], ['approved', 'Pengajuan disetujui']]) {
    const html = applicant({ ...base, status });
    for (const value of [text, 'Keluar', base.email, 'Asprak']) assert.ok(html.includes(value), value);
    assert.doesNotMatch(html, /Kirim pengajuan|Setujui pengajuan/);
  }
});
