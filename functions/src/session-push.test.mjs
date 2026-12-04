import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

// Exercise the deployed trigger body; replace only transport, Firestore and trigger registration.
function load(file, imports) {
  const src = readFileSync(new URL(file, import.meta.url), 'utf8');
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  new Function('exports', 'require', js)(exports, id => imports[id] ?? {});
  return exports;
}
const push = load('./notifications.ts', {});
function sessionTrigger() {
  const deliveries = [];
  const db = { collection: () => ({ doc: () => ({ get: async () => ({ exists: false }) }) }) };
  const triggers = load('./index.ts', {
    'firebase-admin/app': { initializeApp() {} }, 'firebase-admin/firestore': { getFirestore: () => db },
    'firebase-functions/v2': { setGlobalOptions() {} }, 'firebase-functions/v2/https': { onCall() {}, onRequest() {} },
    'firebase-functions/v2/firestore': { onDocumentCreated() {}, onDocumentWritten() {}, onDocumentUpdated: (_, fn) => fn },
    './notifications': { ...push, resolveTargetedClassRecipients: async (_, cls, lab) => { assert.equal(cls,'A'); assert.equal(lab,'L'); return ['student-A']; }, sendTargetedGroupPush: async (_, ...args) => deliveries.push(args) },
    'firebase-functions/params': { defineSecret: () => ({}) },
  });
  const snap = status => ({ data: () => ({ status, classId:'A', labId:'L', title:'Praktikum' }) });
  return { deliveries, change: (from,to) => triggers.onSessionUpdated({params:{sessionId:'s1'}, data:{before:snap(from),after:snap(to)}}) };
}
test('open and close target the assigned group with distinct delivery keys; edits to a closed session are silent', async () => {
  const { deliveries, change } = sessionTrigger();
  await change('belum_dibuka','dibuka'); await change('dibuka','ditutup'); await change('ditutup','ditutup');
  assert.deepEqual(deliveries.map(([uids, message, key])=>[uids,message.data.type,message.data.sessionId,key]),[
    [['student-A'],'session_opened','s1','session_opened_s1'], [['student-A'],'session_closed','s1','session_closed_s1'],
  ]);
  assert.match(deliveries[1][1].title,/ditutup/i);
});
