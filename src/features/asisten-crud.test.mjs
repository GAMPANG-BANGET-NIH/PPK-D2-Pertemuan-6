import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { isValidElement } from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import ts from 'typescript';

const load = (file, dependencies) => {
  const source = ts.transpileModule(readFileSync(new URL(file, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const exports = {};
  new Function('exports', 'require', source)(exports, (key) => {
    assert.ok(key in dependencies, `Unexpected ${file} import: ${key}`);
    return dependencies[key];
  });
  return exports.default;
};

const labels = (names) => Object.fromEntries(names.split(' ').map((name) => [name, name]));
const asprak = { uid: 'as1', role: 'asprak' };
const lab = { id: 'lab-a', name: 'Lab Basis Data', mataKuliah: '', active: true };
const foreignLab = { id: 'lab-b', name: 'Lab Jaringan', mataKuliah: '', active: true };
const classes = [{ id: 'c1', name: 'SI-5A' }];
const schedule = { id: 'sc1', classId: 'c1', course: 'Basis Data', dayOfWeek: 2, startTime: '08:00', endTime: '09:40', room: 'Ruang 1', labId: lab.id };
const session = { id: 's1', classId: 'c1', scheduleId: 'sc1', title: 'Pertemuan lama', date: '2026-12-08', startTime: '08:00', endTime: '09:40', status: 'belum_dibuka', labId: lab.id };
const ready = { loading: false, error: null, retry: () => {} };

// Runs the actual screen handlers; native components, Firebase and navigation are doubles.
function crudScreen(file, mocks = {}) {
  const components = new Map();
  let frame;
  let effects = [];
  const hooks = {
    useState(initial) {
      const { slots, cursor: index } = frame;
      frame.cursor++;
      if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial;
      return [slots[index], value => { slots[index] = typeof value === 'function' ? value(slots[index]) : value; }];
    },
    useMemo: (compute) => compute(),
    useRef(initial) { return frame.slots[frame.cursor++] ??= { current: initial }; },
    useEffect(effect, deps) {
      const { slots, cursor: index } = frame;
      frame.cursor++;
      const old = slots[index];
      if (!old || deps.some((dep, i) => dep !== old.deps[i])) {
        effects.push(() => { old?.stop?.(); slots[index] = { deps, stop: effect() }; });
      }
    },
  };
  const common = {
    react: hooks, 'react/jsx-runtime': jsxRuntime,
    'react-native': labels('ActivityIndicator ScrollView Text View'),
    'expo-router': { useLocalSearchParams: () => ({ tab: mocks.tab ?? 'sesi' }), usePathname: () => '/asprak-sesi', useRouter: () => ({ push: href => mocks.navigate?.(href) }) },
    '@/context/auth-context': { useAuth: () => ({ user: asprak }) },
    '@/hooks/use-network': { useNetwork: () => ({ isOnline: !mocks.offline }) },
    '@/features/asisten-ui': {
      ...labels('Button Card Chip ChipRow ConfirmModal EmptyBox ErrorBox Field FormError LoadingBox Notice Screen Section StatusBadge Tag'),
      DAY_NAMES: ['Senin', 'Selasa'], dayName: () => 'Selasa', formatRange: (start, end) => `${start}–${end}`, styles: {},
    },
    '@/hooks/use-praktikum': {
      useClasses: () => ({ ...ready, data: classes }),
      useSchedules: () => ({ ...ready, data: [schedule] }),
      useSessions: () => ({ ...ready, data: [session] }),
      errorText: error => error.message,
      useWriteAction: () => ({ busy: false, isOnline: !mocks.offline, run: async (action) => {
        try { return { ok: true, value: await action() }; }
        catch (error) { return { ok: false, message: error.message }; }
      } }),
    },
    '@/services/praktikum': {
      validateClassName: () => null, validateScheduleInput: () => null, validateSessionInput: () => null,
      subscribeSchedules: (classId, next, _fail, labId) => {
        mocks.reads?.push(['schedules', classId, labId]); next([schedule]); return () => {};
      },
      subscribeSessions: (classId, next, _fail, labId) => {
        mocks.reads?.push(['sessions', classId, labId]); next([session]); return () => {};
      },
      createSession: input => mocks.write?.(input),
      updateSession: (id, input) => mocks.write?.(id, input),
      deleteSession: id => mocks.remove?.(id),
    },
    '@/services/sesi': { subscribeAsprakLabScope: (_uid, next, error) => {
      mocks.assignment = next;
      mocks.assignmentError = error;
      next({ labs: [{ ...lab, active: !mocks.inactive }, foreignLab], probes: [
        { labId: lab.id, isMember: true, subcollectionReadable: true },
        { labId: foreignLab.id, isMember: false, subcollectionReadable: true },
      ] });
      return () => {};
    } },
    '@/components/role-screen': { RoleScreen: 'Screen' },
    '@/components/presensi-ui': { sheet: {} },
    '@/components/month-calendar': { campusDate: () => '2026-12-08', longDate: date => date },
    '../services/izin-review': { subscribeAllPermissions: () => () => {} },
    '../context/auth-context': { useAuth: () => ({ user: asprak }) },
    '../hooks/use-sesi': {
      useAsprakWorkspace: () => ({ ...ready, scopeMode: mocks.scopeMode ?? 'assigned_labs', classes, schedules: [schedule], sessions: [session], labs: [lab], responsibleLabs: [lab] }),
      useSessionTransition: () => ({ isOnline: true, busy: false }),
    },
    '../components/role-screen': { RoleScreen: 'Screen' },
    '../components/presensi-ui': { ...labels('Action Chips FieldRow HomeHeroHeader QuickActionsRow SurfaceCard'), UI: {}, sheet: {} },
    '../components/month-calendar': { campusDate: () => '2026-12-08', longDate: date => date },
    '../components/user-header': { UserHeader: 'UserHeader' },
    '../services/keterlambatan': { formatRupiah: String },
    './rekap-kehadiran': { RekapKehadiranContent: 'Rekap' },
  };
  const Root = load(file, common);
  function walk(node, path = 'root') {
    if (Array.isArray(node)) return node.flatMap((child, index) => walk(child, `${path}/${child?.key ?? index}`));
    if (!isValidElement(node)) return typeof node === 'string' ? [node] : [];
    if (typeof node.type === 'function') {
      const key = `${path}/${node.type.name}:${node.key ?? ''}`;
      frame = components.get(key) ?? { slots: [] };
      frame.cursor = 0;
      components.set(key, frame);
      return walk(node.type(node.props), key);
    }
    return [node, ...walk(node.props.children, path)];
  }
  const render = () => {
    for (let step = 0; step < 8; step++) {
      const nodes = walk(jsxRuntime.jsx(Root, {}));
      if (!effects.length) return nodes;
      const current = effects;
      effects = [];
      current.forEach((effect) => effect());
    }
    assert.fail('Screen did not settle');
  };
  return {
    render,
    item: (type, label) => render().find(node => node.type === type && (node.props?.accessibilityLabel ?? node.props?.label ?? node.props?.title) === label)?.props,
  };
}

test('Asprak workspace offers session CRUD, not membership or lab configuration writes', () => {
  const destinations = [];
  const ui = crudScreen('./asprak-sesi.tsx', { tab: 'kelas', navigate: (href) => destinations.push(href) });
  assert.equal(ui.item('Action', 'Pindah kelas'), undefined);
  assert.equal(ui.item('Action', 'Laboratorium'), undefined);
  assert.ok(ui.item('SurfaceCard', lab.name), 'Assigned lab information remains visible');
  ui.item('Action', 'Kelola kelas').onPress();
  assert.deepEqual(destinations, [{ pathname: '/kelola', params: { tab: 'kelas' } }]);
  const sessions = crudScreen('./asprak-sesi.tsx', { tab: 'sesi', navigate: (href) => destinations.push(href) });
  sessions.item('Action', 'Kelola sesi').onPress();
  assert.deepEqual(destinations.at(-1), { pathname: '/kelola', params: { tab: 'sesi' } });
});

test('CRUD uses lab assignment to read sessions and submit a named-lab selection', async () => {
  const reads = [], writes = [];
  const ui = crudScreen('./asisten-kelola.tsx', { reads, write: (...args) => writes.push(args) });
  assert.ok(ui.item('Chip', lab.name)?.selected);
  assert.equal(ui.item('Chip', foreignLab.name), undefined);
  assert.deepEqual(reads, [['schedules', null, lab.id], ['sessions', null, lab.id]]);
  ui.item('Chip', 'SI-5A').onPress();
  ui.item('Field', 'Judul sesi').onChangeText('Pertemuan kedua');
  ui.item('Field', 'Tanggal').onChangeText('2026-12-08');
  ui.item('Field', 'Jam mulai').onChangeText('08:00');
  ui.item('Field', 'Jam selesai').onChangeText('09:40');
  await ui.item('Button', 'Tambah sesi').onPress();
  assert.deepEqual(writes, [[{ classId: 'c1', labId: lab.id, scheduleId: null, title: 'Pertemuan kedua', date: '2026-12-08', startTime: '08:00', endTime: '09:40' }]]);
});

test('new session defaults to campus date and fills blank times from its schedule', () => {
  const ui = crudScreen('./asisten-kelola.tsx');
  assert.equal(ui.item('Field', 'Tanggal').value, '2026-12-08');
  ui.item('Chip', 'SI-5A').onPress();
  ui.item('Field', 'Jam mulai').onChangeText('08:15');
  const choice = ui.render().find(node => node.type === 'Chip' && node.props.label.startsWith('Basis Data'));
  assert.match(choice.props.label, /08:00.*09:40/);
  choice.props.onPress();
  assert.equal(ui.item('Field', 'Jam mulai').value, '08:15', 'Do not overwrite a manual time');
  assert.equal(ui.item('Field', 'Jam selesai').value, '09:40');
});

test('Asprak workspace does not show sessions from legacy assignment fallback', () => {
  const ui = crudScreen('./asprak-sesi.tsx', { scopeMode: 'created_by_fallback' });
  assert.equal(ui.item('SurfaceCard', `${session.title} · ${classes[0].name}`), undefined);
  assert.ok(ui.render().includes('Belum ada penugasan laboratorium. Hubungi Aslab.'));
});

test('offline or inactive lab cannot create sessions; inactive lab history remains visible', () => {
  const inactive = crudScreen('./asisten-kelola.tsx', { inactive: true });
  assert.equal(inactive.item('Button', 'Tambah sesi')?.disabled, true);
  assert.ok(inactive.render().includes(session.title));
  const offline = crudScreen('./asisten-kelola.tsx', { offline: true });
  assert.equal(offline.item('Button', 'Tambah sesi')?.disabled, true);
  assert.ok(offline.render().includes('Perangkat offline. Perubahan tidak dapat disimpan.'));
});

test('failed session writes keep the draft and report an actionable error', async () => {
  const writes = [];
  const ui = crudScreen('./asisten-kelola.tsx', { write: (input) => {
    writes.push(input);
    if (writes.length === 1) throw new Error('Sesi dengan judul dan tanggal yang sama sudah ada.');
  } });
  ui.item('Chip', 'SI-5A').onPress();
  ui.item('Field', 'Judul sesi').onChangeText('Judul tidak hilang');
  await ui.item('Button', 'Tambah sesi').onPress();
  assert.equal(ui.item('Field', 'Judul sesi').value, 'Judul tidak hilang');
  assert.match(ui.render().find(node => node.type === 'FormError').props.message, /sudah ada/);
  await ui.item('Button', 'Tambah sesi').onPress();
  assert.equal(ui.item('Field', 'Judul sesi').value, '');
  assert.match(ui.render().find(node => node.type === 'Notice' && node.props.message).props.message, /Judul tidak hilang.*Lab Basis Data/);
});

test('schedule form starts with the selected lab name as an editable room', () => {
  const ui = crudScreen('./asisten-kelola.tsx', { tab: 'jadwal' });
  const room = ui.item('Field', 'Ruangan');
  assert.equal(room.value, lab.name);
  room.onChangeText('Ruang cadangan');
  assert.equal(ui.item('Field', 'Ruangan').value, 'Ruang cadangan');
});

test('revoked assignment hides CRUD rows instead of reusing an old lab selection', () => {
  const mocks = {};
  const ui = crudScreen('./asisten-kelola.tsx', mocks);
  assert.ok(ui.render().includes(session.title));
  mocks.assignment({ labs: [lab], probes: [{ labId: lab.id, subcollectionReadable: true, isMember: false }] });
  assert.ok(!ui.render().includes(session.title));
  assert.ok(ui.render().some(node => node.type === 'EmptyBox' && /Hubungi Aslab/.test(node.props.text)));
});

test('edit pre-fills the existing session and scrolls to its form', () => {
  const ui = crudScreen('./asisten-kelola.tsx');
  const scroll = ui.render().find(node => node.type === 'ScrollView');
  let requested;
  if (scroll?.props.ref) scroll.props.ref.current = { scrollTo: (location) => { requested = location; } };
  ui.item('Button', `Ubah sesi ${session.title}`).onPress();
  assert.equal(ui.item('Field', 'Judul sesi').value, session.title);
  assert.equal(ui.item('Field', 'Tanggal').value, session.date);
  assert.deepEqual(requested, { y: 0, animated: true });
});

test('cancel delete writes nothing; confirmed delete supplies the latest notice', async () => {
  const deletes = [];
  const ui = crudScreen('./asisten-kelola.tsx', { remove: (id) => deletes.push(id) });
  ui.item('Chip', 'SI-5A').onPress();
  ui.item('Field', 'Judul sesi').onChangeText('Sesi baru');
  await ui.item('Button', 'Tambah sesi').onPress();
  const confirm = () => ui.render().find(node => node.type === 'ConfirmModal').props;
  ui.item('Button', `Hapus sesi ${session.title}`).onPress();
  assert.equal(confirm().visible, true);
  confirm().onCancel();
  assert.deepEqual(deletes, []);
  ui.item('Button', `Hapus sesi ${session.title}`).onPress();
  await confirm().onConfirm();
  assert.deepEqual(deletes, [session.id]);
  assert.match(ui.render().find(node => node.type === 'Notice' && node.props.message).props.message, /Pertemuan lama.*dihapus/);
});
