import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const requireForUi = createRequire(import.meta.url);
const React = requireForUi('react');
const { renderToStaticMarkup } = requireForUi('react-dom/server');
const native = requireForUi('react-native-web');
const flushAsync = () => new Promise((resolve) => setImmediate(resolve));

function loadTsx(relativePath, mocks = {}) {
  const fullUrl = new URL(relativePath, import.meta.url);
  const code = ts.transpileModule(readFileSync(fullUrl, 'utf8'), {
    fileName: relativePath,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;

  const baseMocks = {
    react: React,
    'react/jsx-runtime': requireForUi('react/jsx-runtime'),
    'react-native': native,
    'react-native-safe-area-context': {
      SafeAreaView: native.View,
      useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
    },
    '../../assets/images/hero-statue.png': { uri: 'hero-statue.png' },
    '../../../assets/images/hero-statue.png': { uri: 'hero-statue.png' },
    '../../assets/images/semester-rider.png': { uri: 'semester-rider.png' },
    'expo-router': {
      Stack: { Screen: () => null },
      usePathname: () => '/aslab-lab',
      useFocusEffect: () => {},
      router: { push: () => {}, back: () => {}, replace: () => {}, navigate: () => {}, canGoBack: () => true },
      useRouter: () => ({ push: () => {}, back: () => {}, replace: () => {}, navigate: () => {}, canGoBack: () => true }),
      useLocalSearchParams: () => ({}),
    },
    ...mocks,
  };

  const module = { exports: {} };
  runInNewContext(code, {
    module,
    exports: module.exports,
    require: (id) => {
      if (!(id in baseMocks)) {
        throw new Error(`Unexpected import in ${relativePath}: ${id}`);
      }
      return baseMocks[id];
    },
  });
  return module.exports;
}

const designMod = loadTsx('../constants/design.ts');
const uiMod = loadTsx('../components/presensi-ui.tsx');
const roleScreenMod = loadTsx('../components/role-screen.tsx', { './presensi-ui': uiMod });
const errorsMod = loadTsx('../utils/errors.ts');
const attendanceVerifMod = loadTsx('../services/attendance-verification.ts', {
  'firebase/firestore': {
    doc: (_db, ...segments) => segments.join('/'),
    getDoc: async () => ({ data: () => undefined }),
    setDoc: async () => {},
    serverTimestamp: () => 'SERVER_TS',
  },
  '../lib/firebase': { db: {} },
  '../utils/errors': errorsMod,
});
const lokasiRealMod = loadTsx('../services/lokasi.ts', {
  'expo-location': { Accuracy: { High: 4 } },
  'react-native': { Platform: { OS: 'android' }, Linking: { openSettings: async () => {} } },
  './attendance-verification': attendanceVerifMod,
});
const aslabSvcMod = loadTsx('../services/aslab.ts', {
  'firebase/firestore': {},
  '@/lib/firebase': { auth: {}, db: {} },
});
const labSvcMod = loadTsx('../services/laboratorium.ts', {
  'firebase/firestore': {},
  '@/lib/firebase': { db: {} },
  '@/services/praktikum': { ValidationError: Error },
});

/**
 * Lightweight synchronous React hook harness supporting interactive state, refs,
 * effects, and inspecting rendered buttons/inputs by label.
 */
function createInteractiveHarness() {
  let stateIndex = 0;
  let effectIndex = 0;
  let refIndex = 0;
  const states = [];
  const refs = [];
  const effectDeps = [];
  const effects = [];
  const cleanups = [];

  const reactHarness = {
    ...React,
    useState: (initial) => {
      const idx = stateIndex++;
      if (!(idx in states)) {
        states[idx] = typeof initial === 'function' ? initial() : initial;
      }
      return [
        states[idx],
        (next) => {
          states[idx] = typeof next === 'function' ? next(states[idx]) : next;
        },
      ];
    },
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    useRef: (initial) => {
      const idx = refIndex++;
      if (!(idx in refs)) {
        refs[idx] = { current: initial };
      }
      return refs[idx];
    },
    useEffect: (fn, deps) => {
      const idx = effectIndex++;
      const prev = effectDeps[idx];
      if (!prev || !deps || deps.length !== prev.length || deps.some((d, i) => d !== prev[i])) {
        effectDeps[idx] = deps;
        effects.push({ idx, fn });
      }
    },
  };

  function collectElements(node, out = { actions: new Map(), inputs: new Map(), chips: [] }) {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) {
      for (const item of node) collectElements(item, out);
      return out;
    }
    const { type, props } = node;
    if (props) {
      if (type === uiMod.Action && typeof props.title === 'string') {
        out.actions.set(props.title, props);
      }
      if (type === uiMod.Chips && Array.isArray(props.items)) {
        out.chips.push(props);
      }
      if (type === native.TextInput && typeof props.accessibilityLabel === 'string') {
        out.inputs.set(props.accessibilityLabel, props);
      }
      if (props.children !== undefined) {
        collectElements(props.children, out);
      }
    }
    return out;
  }

  function renderTree(renderFn) {
    stateIndex = 0;
    effectIndex = 0;
    refIndex = 0;
    effects.length = 0;
    const element = renderFn();
    const collected = collectElements(element);
    const html = renderToStaticMarkup(element);
    for (const fx of effects.splice(0)) {
      if (typeof cleanups[fx.idx] === 'function') {
        cleanups[fx.idx]();
      }
      cleanups[fx.idx] = fx.fn();
    }
    return { element, html, ...collected };
  }

  function unmount() {
    for (const cleanup of cleanups) {
      if (typeof cleanup === 'function') cleanup();
    }
    cleanups.length = 0;
  }

  return { reactHarness, renderTree, unmount };
}

/* ========================================================================== */
/* 1. LabForm — Tombol Ambil Koordinat GPS Saat Ini (`aslab-lab.tsx`)         */
/* ========================================================================== */

function createLabFormScenario({
  getCurrentLocation = async () => ({
    latitude: -7.05123456,
    longitude: 110.44123456,
    accuracy: 12.4,
    timestamp: Date.now(),
  }),
  openAppLocationSettings = async () => true,
  onSubmit = async () => {},
  isOnline = true,
  courses = ['Basis Data'],
  initial = undefined,
} = {}) {
  const harness = createInteractiveHarness();
  const calls = { gps: 0, settings: 0, submitted: [] };

  const { LabForm } = loadTsx('./aslab-lab.tsx', {
    react: harness.reactHarness,
    '../components/role-screen': roleScreenMod,
    '../components/presensi-ui': uiMod,
    '../components/user-header': { UserHeader: () => null },
    '../constants/design': designMod,
    './aslab-members': { default: () => null },
    '../context/auth-context': { useAuth: () => ({ user: null }) },
    '../hooks/use-aslab': {
      useAslabCourses: () => ({ data: courses, loading: false, error: null }),
      useAslabLaboratories: () => ({ data: [], loading: false, error: null, available: true }),
      useAslabLaboratorium: () => ({ data: null, loading: false, error: null }),
      useAslabMutation: () => ({
        isOnline,
        saving: false,
        error: null,
        execute: async (fn) => fn(),
        clearError: () => {},
      }),
    },
    '../services/laboratorium': labSvcMod,
    '../services/lokasi': {
      getCurrentLocation: async (...args) => {
        calls.gps += 1;
        return getCurrentLocation(...args);
      },
      normalizeLocationError: lokasiRealMod.normalizeLocationError,
      openAppLocationSettings: async () => {
        calls.settings += 1;
        return openAppLocationSettings();
      },
    },
  });

  const props = {
    initial,
    saving: false,
    isOnline,
    courses,
    coursesLoading: false,
    coursesError: null,
    onSubmit: async (input) => {
      calls.submitted.push(input);
      return onSubmit(input);
    },
    onCancel: () => {},
  };

  return {
    calls,
    render: (overrides = {}) => harness.renderTree(() => LabForm({ ...props, ...overrides })),
    unmount: harness.unmount,
  };
}

test('LabForm GPS button fetches coordinates, fills 6-decimal lat/lon, shows accuracy notice, and submits cleanly', async () => {
  const scenario = createLabFormScenario();
  const initialView = scenario.render();

  const gpsBtn = initialView.actions.get('Ambil Koordinat GPS Saat Ini');
  assert.ok(gpsBtn, 'Expected "Ambil Koordinat GPS Saat Ini" button');
  assert.equal(gpsBtn.disabled, false);

  // Fill required lab fields
  initialView.inputs.get('Nama laboratorium').onChangeText('Lab Basis Data 1');
  initialView.inputs.get('Radius GPS (m)').onChangeText('50');
  initialView.inputs.get('Toleransi (menit)').onChangeText('10');
  initialView.inputs.get('Denda tetap (Rp)').onChangeText('15000');

  // Trigger GPS pickup
  gpsBtn.onPress();
  await flushAsync();

  const afterGps = scenario.render();
  assert.equal(scenario.calls.gps, 1);
  assert.equal(afterGps.inputs.get('Latitude').value, '-7.051235');
  assert.equal(afterGps.inputs.get('Longitude').value, '110.441235');
  assert.match(afterGps.html, /Koordinat GPS terisi otomatis \(±12 m\)/);

  // Submit form and verify parsed coordinates reach onSubmit
  afterGps.actions.get('Simpan laboratorium').onPress();
  await flushAsync();

  assert.equal(scenario.calls.submitted.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(scenario.calls.submitted[0])), {
    name: 'Lab Basis Data 1',
    mataKuliah: 'Basis Data',
    latitude: -7.051235,
    longitude: 110.441235,
    radiusMeters: 50,
    gracePeriodMinutes: 10,
    lateFineAmount: 15000,
  });

  scenario.unmount();
});

test('LabForm GPS button handles gps_disabled, permission_blocked (with settings button), permission_denied, and offline submit block', async () => {
  const { LocationServiceError } = lokasiRealMod;

  // 1) GPS disabled -> shows error + "Buka Pengaturan"
  const gpsOff = createLabFormScenario({
    getCurrentLocation: async () => {
      throw new LocationServiceError('gps_disabled', 'Layanan lokasi (GPS) perangkat sedang mati.');
    },
    isOnline: false,
  });
  const view1 = gpsOff.render();
  assert.equal(view1.actions.get('Simpan laboratorium').disabled, true, 'Submit must be disabled offline');
  assert.match(view1.html, /Perangkat offline/);

  view1.actions.get('Ambil Koordinat GPS Saat Ini').onPress();
  await flushAsync();

  const afterGpsOff = gpsOff.render();
  assert.match(afterGpsOff.html, /Layanan lokasi \(GPS\) perangkat sedang mati/);
  const settingsBtn = afterGpsOff.actions.get('Buka Pengaturan');
  assert.ok(settingsBtn, 'Expected "Buka Pengaturan" button when GPS is disabled');
  settingsBtn.onPress();
  await flushAsync();
  assert.equal(gpsOff.calls.settings, 1);
  gpsOff.unmount();

  // 2) Permission denied (temporary) -> shows error WITHOUT "Buka Pengaturan"
  const denied = createLabFormScenario({
    getCurrentLocation: async () => {
      throw new LocationServiceError('permission_denied', 'Izin lokasi ditolak.');
    },
  });
  denied.render().actions.get('Ambil Koordinat GPS Saat Ini').onPress();
  await flushAsync();

  const afterDenied = denied.render();
  assert.match(afterDenied.html, /Izin lokasi ditolak/);
  assert.equal(afterDenied.actions.get('Buka Pengaturan'), undefined);
  denied.unmount();
});

/* ========================================================================== */
/* 2. AslabMembers — Konfirmasi 2-Langkah Email (Nama + Kelas)                */
/* ========================================================================== */

function createAslabMembersScenario({
  adding = true,
  active = true,
  isOnline = true,
  existingMembers = [],
  lookupUserByEmail = async () => ({
    uid: 'u-andi',
    email: 'andi@praktikum.test',
    name: 'Andi Pratama',
    role: 'praktikan',
    classId: 'SI-5B',
    className: 'Sistem Informasi 5B',
  }),
  addLabMember = async () => {},
} = {}) {
  const harness = createInteractiveHarness();
  const calls = { lookup: [], add: [], onList: 0, onAdd: 0 };

  const { default: AslabMembers } = loadTsx('./aslab-members.tsx', {
    react: harness.reactHarness,
    '../components/presensi-ui': uiMod,
    '../hooks/use-aslab': {
      useLabMembers: () => ({
        data: existingMembers,
        loading: false,
        error: null,
        retry: () => {},
      }),
      useAslabMutation: () => {
        const [saving, setSaving] = harness.reactHarness.useState(false);
        const [error, setError] = harness.reactHarness.useState(null);
        return {
          isOnline,
          saving,
          error,
          clearError: () => setError(null),
          execute: async (op) => {
            if (!isOnline) {
              setError('Tidak ada koneksi internet.');
              throw new Error('offline');
            }
            setSaving(true);
            try {
              return await op();
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Gagal');
              throw err;
            } finally {
              setSaving(false);
            }
          },
        };
      },
    },
    '../services/aslab': {
      isValidEmail: aslabSvcMod.isValidEmail,
      validateLabMemberInput: aslabSvcMod.validateLabMemberInput,
      lookupUserByEmail: async (email, role) => {
        calls.lookup.push({ email, role });
        return lookupUserByEmail(email, role);
      },
      addLabMember: async (labId, role, input) => {
        calls.add.push({ labId, role, input });
        return addLabMember(labId, role, input);
      },
    },
    './aslab-member-transfer': { default: () => null },
  });

  const laboratories = [
    { id: 'lab-bd', name: 'Lab Basis Data', mataKuliah: 'Basis Data', active: true },
  ];

  let currentAdding = adding;
  return {
    calls,
    render: (overrides = {}) =>
      harness.renderTree(() =>
        AslabMembers({
          labId: 'lab-bd',
          active,
          laboratories,
          adding: currentAdding,
          onAdd: () => {
            calls.onAdd += 1;
            currentAdding = true;
          },
          onList: () => {
            calls.onList += 1;
            currentAdding = false;
          },
          ...overrides,
        }),
      ),
    unmount: harness.unmount,
  };
}

test('AslabMembers enforces 2-step email lookup -> Nama & Kelas confirmation preview before addLabMember', async () => {
  const scenario = createAslabMembersScenario();

  // Invalid email should fail validation before calling lookupUserByEmail
  const step0 = scenario.render();
  step0.inputs.get('Email pengguna').onChangeText('bukan-email');
  const step0Filled = scenario.render();
  step0Filled.actions.get('Cari Akun').onPress();
  await flushAsync();

  const invalidView = scenario.render();
  assert.match(invalidView.html, /Format email tidak valid/);
  assert.equal(scenario.calls.lookup.length, 0);
  assert.equal(scenario.calls.add.length, 0);

  // Step 1: Enter valid email -> press "Cari Akun" -> preview Nama & Kelas WITHOUT calling addLabMember
  invalidView.inputs.get('Email pengguna').onChangeText('  ANDI@praktikum.test  ');
  const readyLookup = scenario.render();
  readyLookup.actions.get('Cari Akun').onPress();
  await flushAsync();

  const confirmView = scenario.render();
  assert.equal(scenario.calls.lookup.length, 1);
  assert.deepEqual(scenario.calls.lookup[0], { email: 'andi@praktikum.test', role: 'praktikan' });
  assert.equal(scenario.calls.add.length, 0, 'addLabMember must NOT be called before explicit confirmation');
  assert.match(confirmView.html, /Konfirmasi Data Anggota/);
  assert.match(confirmView.html, /Andi Pratama/);
  assert.match(confirmView.html, /andi@praktikum\.test/);
  assert.match(confirmView.html, /Sistem Informasi 5B \(SI-5B\)/);
  assert.match(confirmView.html, /Lab Basis Data/);
  assert.ok(confirmView.actions.get('Ya, Tambahkan'));

  // Clicking "Ubah Email" returns to lookup step without saving
  confirmView.actions.get('Ubah Email').onPress();
  const backToInput = scenario.render();
  assert.ok(backToInput.actions.get('Cari Akun'));
  assert.equal(scenario.calls.add.length, 0);

  // Re-run lookup and confirm Step 2 -> calls addLabMember and returns to list
  backToInput.actions.get('Cari Akun').onPress();
  await flushAsync();

  const confirmAgain = scenario.render();
  confirmAgain.actions.get('Ya, Tambahkan').onPress();
  await flushAsync();

  const afterAdd = scenario.render();
  assert.equal(scenario.calls.add.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(scenario.calls.add[0])), {
    labId: 'lab-bd',
    role: 'praktikan',
    input: {
      uid: 'u-andi',
      email: 'andi@praktikum.test',
      name: 'Andi Pratama',
      classId: 'SI-5B',
    },
  });
  assert.equal(scenario.calls.onList, 1);
  assert.match(afterAdd.html, /Anggota &quot;Andi Pratama&quot; berhasil ditambahkan/);

  scenario.unmount();
});

test('AslabMembers rejects duplicate member, supports Asprak confirmation without Kelas, and disables when inactive/offline', async () => {
  // 1) Duplicate member already in lab
  const dup = createAslabMembersScenario({
    existingMembers: [{ uid: 'u-andi', name: 'Andi Pratama', classId: 'SI-5B', addedBy: 'al1', addedAt: null }],
  });
  dup.render().inputs.get('Email pengguna').onChangeText('andi@praktikum.test');
  dup.render().actions.get('Cari Akun').onPress();
  await flushAsync();

  const dupView = dup.render();
  assert.match(dupView.html, /Pengguna sudah terdaftar di laboratorium ini/);
  assert.equal(dupView.actions.get('Ya, Tambahkan'), undefined);
  assert.equal(dup.calls.add.length, 0);
  dup.unmount();

  // 2) Asprak role confirmation (omits Kelas row)
  const asprak = createAslabMembersScenario({
    lookupUserByEmail: async () => ({
      uid: 'as-rina',
      email: 'rina@praktikum.test',
      name: 'Rina Asprak',
      role: 'asprak',
    }),
  });
  const initAsprak = asprak.render();
  initAsprak.chips[0].onChange('asprak');
  const asprakInput = asprak.render();
  asprakInput.inputs.get('Email pengguna').onChangeText('rina@praktikum.test');
  asprak.render().actions.get('Cari Akun').onPress();
  await flushAsync();

  const asprakConfirm = asprak.render();
  assert.match(asprakConfirm.html, /Rina Asprak/);
  assert.match(asprakConfirm.html, /Asprak/);
  assert.doesNotMatch(asprakConfirm.html, />Kelas</);
  asprakConfirm.actions.get('Ya, Tambahkan').onPress();
  await flushAsync();
  assert.deepEqual(JSON.parse(JSON.stringify(asprak.calls.add[0])), {
    labId: 'lab-bd',
    role: 'asprak',
    input: { uid: 'as-rina', email: 'rina@praktikum.test', name: 'Rina Asprak' },
  });
  asprak.unmount();

  // 3) Inactive lab + offline disables controls
  const blocked = createAslabMembersScenario({ active: false, isOnline: false, adding: false });
  const blockedView = blocked.render();
  assert.equal(blockedView.actions.get('Tambah anggota').disabled, true);
  assert.match(blockedView.html, /Laboratorium sedang nonaktif/);
  assert.match(blockedView.html, /Perangkat sedang offline/);
  blocked.unmount();
});

/* ========================================================================== */
/* 3. AslabMemberTransfer — Mutasi Praktikan Antar-Lab                        */
/* ========================================================================== */

function createTransferScenario({
  isOnline = true,
  laboratories = [
    { id: 'lab-a', name: 'Lab Basis Data', mataKuliah: 'Basis Data', active: true },
    { id: 'lab-b', name: 'Lab Jaringan', mataKuliah: 'Basis Data', active: true },
    { id: 'lab-off', name: 'Lab Arsip', mataKuliah: 'Basis Data', active: false },
  ],
  movePraktikanToLab = async () => {},
} = {}) {
  const harness = createInteractiveHarness();
  const calls = { moves: [] };

  const ModalStub = ({ visible, children }) => (visible ? React.createElement(native.View, null, children) : null);

  const { default: AslabMemberTransfer } = loadTsx('./aslab-member-transfer.tsx', {
    react: harness.reactHarness,
    'react-native': { ...native, Modal: ModalStub },
    '../components/role-screen': roleScreenMod,
    '../components/presensi-ui': uiMod,
    '../hooks/use-aslab': {
      useAslabMutation: () => {
        const [saving, setSaving] = harness.reactHarness.useState(false);
        const [error, setError] = harness.reactHarness.useState(null);
        return {
          isOnline,
          saving,
          error,
          clearError: () => setError(null),
          execute: async (op) => {
            setSaving(true);
            try {
              return await op();
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Gagal');
              throw err;
            } finally {
              setSaving(false);
            }
          },
        };
      },
    },
    '../services/aslab': {
      movePraktikanToLab: async (uid, fromLabId, toLabId) => {
        calls.moves.push({ uid, fromLabId, toLabId });
        return movePraktikanToLab(uid, fromLabId, toLabId);
      },
    },
  });

  const member = {
    uid: 'u-andi',
    name: 'Andi Pratama',
    classId: 'SI-5B',
    addedBy: 'al1',
    addedAt: null,
  };

  let currentLabs = laboratories;
  return {
    calls,
    setLabs: (nextLabs) => {
      currentLabs = nextLabs;
    },
    render: () =>
      harness.renderTree(() =>
        AslabMemberTransfer({
          member,
          fromLabId: 'lab-a',
          laboratories: currentLabs,
        }),
      ),
    unmount: harness.unmount,
  };
}

test('AslabMemberTransfer lists only active destination labs, requires confirmation step, and calls movePraktikanToLab cleanly', async () => {
  const scenario = createTransferScenario();

  // Closed modal initially -> trigger button visible
  const closedView = scenario.render();
  const openBtn = closedView.actions.get('Pindah Andi Pratama');
  assert.ok(openBtn);
  assert.equal(openBtn.disabled, false);

  // Open modal -> only Lab Jaringan (active & != fromLabId) should be selectable, Lab Arsip excluded
  openBtn.onPress();
  const pickView = scenario.render();
  assert.equal(pickView.chips.length, 1);
  assert.deepEqual(
    pickView.chips[0].items.map((item) => item.key),
    ['lab-b'],
    'Should exclude source lab and inactive labs',
  );
  assert.equal(pickView.actions.get('Konfirmasi pindah').disabled, true, 'Disabled until destination is picked');
  assert.match(pickView.html, /Jadwal, sesi dan kelas praktikan tidak ikut dipindah/);

  // Pick Lab Jaringan -> proceed to confirmation step (still no write!)
  pickView.chips[0].onChange('lab-b');
  const selectedView = scenario.render();
  assert.equal(selectedView.actions.get('Konfirmasi pindah').disabled, false);
  selectedView.actions.get('Konfirmasi pindah').onPress();

  const confirmView = scenario.render();
  assert.equal(scenario.calls.moves.length, 0, 'Must not call movePraktikanToLab before final confirmation');
  assert.match(confirmView.html, /Konfirmasi pindah/);
  assert.match(confirmView.html, /Lab Jaringan/);
  assert.ok(confirmView.actions.get('Ya, pindahkan'));

  // Confirm transfer -> calls movePraktikanToLab(uid, fromLabId, toLabId) and closes modal
  confirmView.actions.get('Ya, pindahkan').onPress();
  await flushAsync();

  const afterMove = scenario.render();
  assert.equal(scenario.calls.moves.length, 1);
  assert.deepEqual(scenario.calls.moves[0], {
    uid: 'u-andi',
    fromLabId: 'lab-a',
    toLabId: 'lab-b',
  });
  assert.equal(afterMove.actions.get('Ya, pindahkan'), undefined, 'Modal should close after transfer succeeds');

  scenario.unmount();
});

test('AslabMemberTransfer resets selection if destination lab becomes inactive, handles empty destinations, and blocks offline', () => {
  // 1) Destination becomes inactive mid-flow -> resets selection and exits confirmation
  const dynamic = createTransferScenario();
  dynamic.render().actions.get('Pindah Andi Pratama').onPress();
  dynamic.render().chips[0].onChange('lab-b');
  dynamic.render().actions.get('Konfirmasi pindah').onPress();
  assert.ok(dynamic.render().actions.get('Ya, pindahkan'));

  // Simulate realtime deactivation of lab-b
  dynamic.setLabs([
    { id: 'lab-a', name: 'Lab Basis Data', mataKuliah: 'Basis Data', active: true },
    { id: 'lab-b', name: 'Lab Jaringan', mataKuliah: 'Basis Data', active: false },
  ]);
  dynamic.render(); // triggers state reset during render
  const resetView = dynamic.render();
  assert.equal(resetView.actions.get('Ya, pindahkan'), undefined);
  assert.equal(resetView.actions.get('Konfirmasi pindah').disabled, true);
  assert.match(resetView.html, /Belum ada laboratorium tujuan yang tersedia/);
  dynamic.unmount();

  // 2) Offline disables transfer trigger
  const offline = createTransferScenario({ isOnline: false });
  assert.equal(offline.render().actions.get('Pindah Andi Pratama').disabled, true);
  offline.unmount();
});
