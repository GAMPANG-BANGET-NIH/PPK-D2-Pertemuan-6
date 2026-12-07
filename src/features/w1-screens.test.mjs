import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const requireForUi = createRequire(import.meta.url);
const React = requireForUi('react');
const { renderToStaticMarkup } = requireForUi('react-dom/server');
const requestedAssets = new Set();
const native = requireForUi('react-native-web');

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
      usePathname: () => '/asisten',
      useFocusEffect: () => {},
      router: { push: () => {}, back: () => {}, replace: () => {}, canGoBack: () => true },
      useRouter: () => ({ push: () => {}, back: () => {}, replace: () => {}, canGoBack: () => true }),
      useLocalSearchParams: () => ({}),
    },
    'expo-web-browser': { openBrowserAsync: async () => ({ type: 'dismiss' }) },
    ...mocks,
  };

  const module = { exports: {} };
  runInNewContext(code, {
    module,
    exports: module.exports,
    require: (id) => {
      if (id.endsWith('.png')) requestedAssets.add(id);
      if (!(id in baseMocks)) {
        throw new Error(`Unexpected import in ${relativePath}: ${id}`);
      }
      return baseMocks[id];
    },
  });
  return module.exports;
}

const uiMod = loadTsx('../components/presensi-ui.tsx');
const shared = {
  '../components/presensi-ui': uiMod,
  '../components/role-screen': loadTsx('../components/role-screen.tsx', { './presensi-ui': uiMod }),
  '../components/month-calendar': loadTsx('../components/month-calendar.tsx', { './presensi-ui': uiMod }),
  '../components/user-header': { UserHeader: () => null },
  '../services/izin-review': { subscribeAllPermissions: () => () => {} },
  '../services/laboratorium': { subscribeScopedLabSessions: () => () => {} },
};

test('PraktikanScreen renders hero CTA Presensi GPS, 4 quick actions, summary cards, and 5 bottom tabs', () => {
  requestedAssets.clear();
  const { default: PraktikanScreen } = loadTsx('./praktikan.tsx', {
    ...shared,
    '../context/auth-context': { useAuth: () => ({ signOut: async () => {} }) },
    '../hooks/use-presensi': {
      usePresensi: () => ({
        sessions: [
          {
            id: 's2',
            classId: 'SI-5B',
            scheduleId: 'sch2',
            labId: 'lab-2',
            title: 'Basis Data — Pertemuan 2',
            date: '2026-12-02',
            startTime: '10:00',
            endTime: '11:40',
            status: 'dibuka',
            openedAt: null,
            closedAt: null,
          },
        ],
        schedules: [],
        loading: false,
        error: null,
      }),
    },
    '../hooks/use-keterlambatan': {
      usePraktikanAttendanceStanding: () => ({
        labsById: new Map([['lab-2', { id: 'lab-2', name: 'Lab Basis Data', radiusMeters: 150, gracePeriodMinutes: 10, active: true }]]),
        standingBySession: new Map(),
        attendanceHistory: [],
        fines: [{ id: 'f1', uid: 'u1', name: 'Andi', sessionId: 's4', sessionTitle: 'Sesi Demo', amount: 20000, status: 'pending', canceledReason: null, createdAt: null }],
        unpaidFines: [{ id: 'f1', uid: 'u1', name: 'Andi', sessionId: 's4', sessionTitle: 'Sesi Demo', amount: 20000, status: 'pending', canceledReason: null, createdAt: null }],
        totalUnpaidAmount: 20000,
        loading: false,
        error: null,
      }),
    },
    '../services/keterlambatan': {
      formatFineStatusLabel: () => 'Menunggu pembayaran',
      formatRupiah: (n) => `Rp${n.toLocaleString('id-ID')}`,
    },
    '../services/lokasi': {
      formatDistanceMeters: (m) => `${m} m`,
    },
  });

  const html = renderToStaticMarkup(
    React.createElement(PraktikanScreen, {
      user: { uid: 'u1', name: 'Andi', email: 'andi@praktikum.test', role: 'praktikan', classId: 'SI-5B' },
    }),
  );

  assert.ok(requestedAssets.has('../../assets/images/semester-rider.png'));
  for (const expected of ['Semester ', 'Beranda', 'Presensi GPS', 'Presensi', 'Izin', 'Tagihan', 'Lainnya', 'Jadwal', 'Rekap', 'Profil', 'Basis Data — Pertemuan 2', '20.000', '1 belum dibayar', 'Peta Lab']) {
    assert.ok(html.includes(expected), `Expected PraktikanScreen to include ${expected}`);
  }
  assert.equal((html.match(/role="tab"/g) || []).length, 5);
  assert.doesNotMatch(html, /contoh praktikan|Akun demo/i);
});

const calendarDate = '2026-12-02';
const noSchedule = 'Tidak ada jadwal praktikum pada tanggal ini.';
const calendarSession = (fields = {}) => ({
  id: 'si-1', classId: 'SI-5B', scheduleId: null, labId: 'db-lab', title: 'Sesi Basis Data',
  date: calendarDate, startTime: '08:00', endTime: '09:40', status: 'belum_dibuka',
  openedAt: null, closedAt: null, ...fields,
});

function praktikanCalendar({ params = { tab: 'jadwal' }, sessions = [calendarSession()], schedules = [], attendanceHistory = [], canGoBack = true } = {}) {
  const navigation = [];
  const controls = new Map();
  const cards = new Map();
  const state = [];
  let cursor = 0;
  let back;
  const calendar = loadTsx('../components/month-calendar.tsx', {
    './presensi-ui': uiMod,
    'react-native': { ...native, Pressable: (props) => {
      controls.set(props.accessibilityLabel, props);
      return React.createElement(native.Pressable, props);
    } },
  });
  const { default: Screen } = loadTsx('./praktikan.tsx', {
    ...shared,
    '../components/month-calendar': calendar,
    '../components/role-screen': { RoleScreen: (props) => {
      back = props.back;
      return React.createElement(shared['../components/role-screen'].RoleScreen, props);
    } },
    '../components/presensi-ui': { ...uiMod, SurfaceCard: (props) => {
      cards.set(props.title, props);
      return React.createElement(uiMod.SurfaceCard, props);
    } },
    react: { ...React, useState: (initial) => {
      const i = cursor++;
      if (!(i in state)) state[i] = initial;
      return [state[i], (value) => { state[i] = value; }];
    } },
    'expo-router': { useLocalSearchParams: () => params, useRouter: () => ({
      push: (href) => navigation.push(href), canGoBack: () => canGoBack,
      back: () => navigation.push('back'), replace: (href) => navigation.push(['replace', href]),
    }) },
    '../hooks/use-presensi': { usePresensi: () => ({ sessions, schedules, loading: false, error: null }) },
    '../hooks/use-keterlambatan': { usePraktikanAttendanceStanding: () => ({
      labsById: new Map([['db-lab', { name: 'Lab Basis Data', active: true }]]),
      standingBySession: new Map(), attendanceHistory, unpaidFines: [], totalUnpaidAmount: 0,
      loading: false, error: null,
    }) },
    '../services/keterlambatan': {},
    '../services/lokasi': {},
  });
  return {
    navigation,
    render() {
      cursor = 0;
      controls.clear();
      cards.clear();
      return renderToStaticMarkup(React.createElement(Screen, { user: { uid: 'u1', role: 'praktikan', classId: 'SI-5B' } }));
    },
    day(date) {
      const label = calendar.longDate(date, true);
      const props = [...controls.values()].find(({ accessibilityLabel }) => accessibilityLabel.startsWith(label));
      assert.ok(props, `Tanggal ${date} harus tetap ada di kalender`);
      return props;
    },
    card(title) { return cards.get(title); },
    replaceSessions(next) { sessions = next; },
    goBack() { back(); },
    changeMonth(label) { controls.get(label).onPress(); },
  };
}

test('Praktikan memilih hari kosong tanpa berpindah layar, termasuk hari dengan jadwal mingguan saja', () => {
  const empty = '2026-12-09';
  const next = '2026-12-10';
  const h = praktikanCalendar({ schedules: [{
    id: 'weekly', classId: 'SI-5B', course: 'Template mingguan', dayOfWeek: 3,
    startTime: '11:00', endTime: '12:00', room: 'Ruang mingguan',
  }] });
  assert.ok(!h.render().includes(noSchedule));
  assert.equal(h.day(empty).accessibilityRole, 'button');
  h.day(empty).onPress();
  assert.deepEqual(h.navigation, [], 'Ketuk tanggal tidak mendorong rute baru');
  const html = h.render();
  assert.equal(h.day(empty).accessibilityState.selected, true);
  assert.equal(h.day(next).accessibilityRole, 'button');
  const fills = ({ style, children }) => [style, ...React.Children.toArray(children).map((child) => child.props.style)]
    .map((style) => native.StyleSheet.flatten(style)?.backgroundColor);
  assert.notDeepEqual(fills(h.day(empty)), fills(h.day(next)));
  assert.ok(html.includes(noSchedule));
  assert.doesNotMatch(html, /Sesi Basis Data|Detail hari/);
  assert.ok(html.indexOf(noSchedule) < html.indexOf('Jadwal mingguan kelas'));
  assert.ok(html.indexOf('Jadwal mingguan kelas') < html.indexOf('Template mingguan'));

  h.day(empty).onPress();
  h.render();
  assert.equal(h.day(empty).accessibilityState.selected, true);
  h.changeMonth('Bulan berikutnya');
  h.render();
  h.changeMonth('Bulan sebelumnya');
  h.render();
  assert.equal(h.day(empty).accessibilityState.selected, true);
  h.day(next).onPress();
  h.render();
  assert.equal(h.day(empty).accessibilityState.selected, false);
  assert.equal(h.day(next).accessibilityState.selected, true);
});

test('Pilihan kalender Praktikan tetap terlihat setelah pembaruan sesi dan terbaca di web', () => {
  const h = praktikanCalendar();
  h.render();
  h.day(calendarDate).onPress();
  h.replaceSessions([calendarSession({ date: '2027-01-03' })]);
  const html = h.render();
  const { accessibilityLabel, accessibilityState } = h.day(calendarDate);
  assert.equal(accessibilityState.selected, true);
  assert.ok(html.includes(noSchedule));
  assert.ok(html.match(/<button[^>]*>/g).some((tag) =>
    tag.includes(`aria-label="${accessibilityLabel}"`) && tag.includes('aria-pressed="true"')));
});

test('Praktikan melihat satu sesi dan lab pada hari pilihan, lalu dapat membuka detailnya', () => {
  const h = praktikanCalendar({ sessions: [calendarSession({ asprakName: 'Asisten Nara' }), calendarSession({
    id: 'si-2', date: '2026-12-03', title: 'Sesi hari lain',
  })] });
  h.render();
  h.day(calendarDate).onPress();
  const html = h.render();
  assert.match(html, /Sesi Basis Data/);
  assert.match(html, /Lab Basis Data/);
  assert.match(html, /Asprak: Asisten Nara/);
  assert.doesNotMatch(html, /Sesi hari lain|Detail hari|Tidak ada jadwal praktikum/);
  assert.deepEqual(h.navigation, []);

  h.card('Sesi Basis Data').onPress();
  assert.deepEqual(JSON.parse(JSON.stringify(h.navigation)), [{ pathname: '/praktikan', params: { tab: 'jadwal', day: calendarDate } }]);
});

test('Kalender Praktikan menunjukkan 0/1/3/4+ penanda tanpa memotong daftar sesi harian', () => {
  const dates = [1, 3, 4, 5].map((count, index) => {
    const date = `2026-12-0${index + 2}`;
    return { date, sessions: Array.from({ length: count }, (_, i) => calendarSession({
      date, id: `${date}-${i}`, title: `Sesi ${count}-${i + 1}`, startTime: `0${i + 1}:00`,
    })) };
  });
  const h = praktikanCalendar({ sessions: dates.flatMap(({ sessions }) => sessions).reverse() });
  const markers = (date) => {
    const strip = React.Children.toArray(h.day(date).children).find(({ props }) => props['aria-hidden']);
    const items = React.Children.toArray(strip?.props.children);
    const dots = items.map(({ props }) => native.StyleSheet.flatten(props.style)?.backgroundColor).filter(Boolean);
    return { dots, overflow: items.some(({ props }) => props.children === '…') };
  };
  h.render();
  assert.deepEqual(markers('2026-12-07'), { dots: [], overflow: false });
  for (const { date, sessions } of dates) {
    const { dots, overflow } = markers(date);
    assert.equal(dots.length, Math.min(sessions.length, 3), `Jumlah penanda tanggal ${date}`);
    assert.equal(new Set(dots).size, dots.length, `Warna penanda tanggal ${date}`);
    assert.equal(overflow, sessions.length > 3, `Elipsis tanggal ${date}`);
    assert.ok(h.day(date).accessibilityLabel.includes(`${sessions.length} sesi praktikum`));

    h.day(date).onPress();
    const html = h.render();
    const visible = dates.flatMap(({ sessions }) => sessions).filter(({ title }) => h.card(title));
    assert.deepEqual(visible, sessions);
    const positions = visible.map(({ title }) => html.indexOf(title));
    assert.ok(positions.every((position, i) => position > (positions[i - 1] ?? html.lastIndexOf('…'))));
  }
  assert.deepEqual(h.navigation, []);
});

test('Rekap masih menandai riwayat, menyaring tanggal, dan melepas filter saat diketuk lagi', () => {
  const historyDay = '2026-12-08';
  const h = praktikanCalendar({ params: { tab: 'rekap' }, attendanceHistory: [{
    sessionId: 'Sesi arsip', sessionDate: historyDay, presentation: { praktikanLabel: 'Hadir' },
  }] });
  const all = h.render();
  assert.ok(all.includes('Sesi Basis Data') && all.includes('Sesi arsip'));
  assert.equal(h.day('2026-12-09').disabled, true);
  assert.equal(h.day(historyDay).disabled, false);
  h.day(historyDay).onPress();
  const filtered = h.render();
  assert.equal(h.day(historyDay).accessibilityState.selected, true);
  assert.ok(filtered.includes('Sesi arsip') && !filtered.includes('Sesi Basis Data'));
  h.day(historyDay).onPress();
  assert.ok(h.render().includes('Sesi Basis Data'));
  assert.equal(h.day(historyDay).accessibilityState.selected, false);
  assert.deepEqual(h.navigation, []);
});

test('Tautan langsung detail hari tetap memiliki aksi sesi dan fallback Kembali', () => {
  const params = { tab: 'jadwal', day: calendarDate };
  for (const canGoBack of [true, false]) {
    const h = praktikanCalendar({ params, canGoBack });
    const html = h.render();
    for (const text of ['Detail hari', 'aria-label="Kembali"', 'Presensi GPS', 'Ajukan izin', 'Lab Basis Data']) {
      assert.ok(html.includes(text), `Detail hari harus menampilkan ${text}`);
    }
    assert.ok(!html.includes('Bulan berikutnya'));
    h.goBack();
    assert.deepEqual(h.navigation, [canGoBack ? 'back' : ['replace', '/praktikan?tab=jadwal']]);
  }
});

test('Hari tak valid dari URL tidak membuka detail atau memilih tanggal lain', () => {
  const h = praktikanCalendar({ params: { tab: 'jadwal', day: '2026-02-30' } });
  const html = h.render();
  assert.ok(html.includes('Bulan berikutnya'));
  assert.ok(!html.includes('Detail hari'));
  assert.equal(h.day(calendarDate).accessibilityState.selected, false);
});

test('AsprakSesiScreen renders hero CTA Lihat sesi, quick actions, and 4 bottom tabs without Aslab menus', () => {
  requestedAssets.clear();
  const { default: AsprakSesiScreen } = loadTsx('./asprak-sesi.tsx', {
    ...shared,
    '../context/auth-context': { useAuth: () => ({ user: null, signOut: async () => {} }) },
    '../hooks/use-sesi': {
      useAsprakWorkspace: () => ({
        sessions: [
          {
            id: 's2',
            classId: 'SI-5B',
            scheduleId: 'sch2',
            labId: 'lab-2',
            title: 'Basis Data — Pertemuan 2',
            date: '2026-12-02',
            startTime: '10:00',
            endTime: '11:40',
            status: 'dibuka',
            openedAt: null,
            closedAt: null,
          },
        ],
        classes: [{ id: 'SI-5B', name: 'SI-5B' }],
        labs: [{ id: 'lab-2', name: 'Lab Basis Data', mataKuliah: 'Basis Data', radiusMeters: 150, gracePeriodMinutes: 10, lateFineAmount: 20000, active: true }],
        responsibleLabs: [{ id: 'lab-2', name: 'Lab Basis Data', mataKuliah: 'Basis Data', radiusMeters: 150, gracePeriodMinutes: 10, lateFineAmount: 20000, active: true }],
        schedules: [],
        scopeMode: 'assigned_labs',
        loading: false,
        error: null,
        retry: () => {},
      }),
      useSessionTransition: () => ({ busy: false, isOnline: true, open: async () => ({ ok: true }), close: async () => ({ ok: true }) }),
    },
    '../services/keterlambatan': { formatRupiah: (n) => `Rp${n.toLocaleString('id-ID')}` },
    './rekap-kehadiran': { RekapKehadiranContent: () => null },
  });

  const user = { uid: 'as1', name: 'Asisten Rina', email: 'rina@praktikum.test', role: 'asprak', classId: null };
  const html = renderToStaticMarkup(React.createElement(AsprakSesiScreen, { user }));
  assert.ok(requestedAssets.has('../../assets/images/semester-rider.png'));
  for (const expected of ['Semester ', 'Lihat sesi', 'Review Izin', 'Rekap', 'Peta Lab', 'Profil']) {
    assert.ok(html.includes(expected), `Expected AsprakScreen to include ${expected}`);
  }
  assert.doesNotMatch(html, /Tutup sesi praktikum|Bulk Insert/);

  const sessions = renderToStaticMarkup(React.createElement(AsprakSesiScreen, { user, initialTab: 'sesi' }));
  assert.match(sessions, /Basis Data — Pertemuan 2/);
  assert.match(sessions, /Dibuka/);
  const detail = renderToStaticMarkup(React.createElement(AsprakSesiScreen, { user, initialSessionId: 's2' }));
  assert.match(detail, /Tutup sesi/);
  assert.match(detail, /Lihat rekap/);
  assert.equal((html.match(/role="tab"/g) || []).length, 4);
  assert.doesNotMatch(sessions, /Lihat sesi|hero-statue\.png/);
  assert.match(sessions, /<[^>]*(?=[^>]*aria-label="Sesi")(?=[^>]*aria-selected="true")[^>]*>/);
});

test('a recap deep link cannot mount a roster outside the signed-in Asprak assignment', () => {
  let rosterReads = 0;
  const { default: Recap } = loadTsx('./rekap-kehadiran.tsx', {
    ...shared,
    'expo-router': { useLocalSearchParams: () => ({ sessionId: 'foreign-session' }) },
    '../context/auth-context': { useAuth: () => ({ user: { uid: 'as1', role: 'asprak' } }) },
    '../hooks/use-sesi': { useAsprakSessions: () => ({ sessions: [{ id: 'assigned-session' }], loading: false, error: null }) },
    '../hooks/use-keterlambatan': { useSessionRecap: () => { rosterReads++; return { session: null }; } },
    '../services/keterlambatan': {},
  });
  const html = renderToStaticMarkup(React.createElement(Recap));
  assert.equal(rosterReads, 0, 'Do not subscribe using an untrusted route parameter');
  assert.match(html, /Sesi tidak tersedia dalam penugasan Anda/);
});

test('AslabScreen shows scoped labs and links to management, bulk insert, and dashboard', () => {
  const { default: AslabScreen } = loadTsx('./aslab-home.tsx', {
    ...shared,
    '../context/auth-context': {
      useAuth: () => ({
        user: { uid: 'al1', name: 'Aslab Koordinator', email: 'aslab@praktikum.test', role: 'aslab', classId: null },
        signOut: async () => {},
      }),
    },
    '../hooks/use-network': { useNetwork: () => ({ isOnline: true }) },
    '../hooks/use-aslab': { useAslabLaboratories: (source, scope) => {
      assert.equal(typeof source, 'function');
      assert.equal(scope, JSON.stringify(['al1', 'al1']));
      return { available: true, loading: false, data: [{ id: 'lab-2', name: 'Lab Basis Data', mataKuliah: 'Basis Data', active: true }] };
    } },
  });

  const html = renderToStaticMarkup(React.createElement(AslabScreen, { subscribeLaboratories: () => () => {}, scopeKey: 'al1' }));
  for (const expected of ['Kelola lab', 'Bulk Insert', 'Peta Lab', 'Dashboard keberlangsungan', 'Lab Basis Data', 'Verifikasi pendaftaran']) {
    assert.ok(html.includes(expected), `Expected AslabScreen to include ${expected}`);
  }
  assert.equal((html.match(/role="tab"/g) || []).length, 4);
  assert.doesNotMatch(html, /Data belum tersedia/);
});

test('TagihanScreen and RiwayatPembayaranScreen render simulation badge, back header, and status pills', () => {
  const mockUsePembayaran = () => ({
    fines: [
      {
        id: 's4_u1',
        uid: 'u1',
        name: 'Andi',
        sessionId: 's4',
        sessionTitle: 'Basis Data — Sesi Demo',
        amount: 20000,
        status: 'pending',
        canceledReason: null,
        createdAt: new Date('2026-11-28T08:15:00Z'),
      },
    ],
    payments: [
      {
        id: 'MOCK-1',
        fineId: 's4_u1',
        uid: 'u1',
        orderId: 'MOCK-1',
        amount: 20000,
        status: 'success',
        paymentType: 'qris',
        transactionTime: new Date('2026-11-28T09:00:00Z'),
        createdAt: new Date('2026-11-28T08:59:00Z'),
      },
    ],
    loadingFines: false,
    loadingPayments: false,
    finesError: null,
    paymentsError: null,
    isOnline: true,
    payFine: async () => ({ token: 'tok', redirectUrl: 'https://app.sandbox.midtrans.com/snap/v2/vtweb/tok' }),
  });

  const role = loadTsx('../components/role-screen.tsx', {
    './presensi-ui': uiMod,
    'expo-router': { Stack: { Screen: () => null }, useFocusEffect: () => {}, useRouter: () => ({ back() {}, canGoBack: () => true }) },
  });
  const { default: TagihanScreen } = loadTsx('./tagihan.tsx', {
    '../components/presensi-ui': uiMod,
    '../components/role-screen': role,
    '../hooks/use-pembayaran': { usePembayaran: mockUsePembayaran },
    '../services/pembayaran': { checkPaymentStatus: async () => 'pending' },
    '../utils/errors': { getErrorMessage: () => 'Gagal' },
  });

  const { default: RiwayatPembayaranScreen } = loadTsx('./riwayat-pembayaran.tsx', {
    '../components/presensi-ui': uiMod,
    '../components/role-screen': role,
    '../hooks/use-pembayaran': { usePembayaran: mockUsePembayaran },
  });

  const user = { uid: 'u1', name: 'Andi', email: 'andi@praktikum.test', role: 'praktikan', classId: 'SI-5B' };
  const tagihanHtml = renderToStaticMarkup(React.createElement(TagihanScreen, { user }));
  const riwayatHtml = renderToStaticMarkup(React.createElement(RiwayatPembayaranScreen, { user }));

  assert.ok(tagihanHtml.includes('SIMULASI — Tidak ada uang nyata yang ditarik'));
  assert.ok(tagihanHtml.includes('aria-label="Kembali"'));
  assert.ok(tagihanHtml.includes('Menunggu pembayaran'));
  assert.ok(tagihanHtml.includes('Bayar Rp20.000'));

  assert.ok(riwayatHtml.includes('Riwayat Pembayaran'));
  assert.ok(riwayatHtml.includes('aria-label="Kembali"'));
  assert.ok(riwayatHtml.includes('Berhasil'));
  assert.ok(riwayatHtml.includes('MOCK-1'));
});

test('Bulk CSV parser supports email primary headers and legacy uid headers for praktikan/asprak, plus 3 templates', () => {
  const aslabMod = loadTsx('../services/aslab.ts', {
    'firebase/firestore': {},
    '@/lib/firebase': { auth: {}, db: {} },
  });
  const labMod = loadTsx('../services/laboratorium.ts', {
    'firebase/firestore': {},
    '@/lib/firebase': { db: {} },
    '@/services/praktikum': { ValidationError: Error },
  });
  const bulkMod = loadTsx('../services/bulk-insert.ts', {
    'expo-document-picker': {},
    'expo-file-system': { File: class {} },
    './aslab': aslabMod,
    './laboratorium': labMod,
  });
  const templateMod = loadTsx('../utils/template.ts', {
    'expo-file-system': { File: class {}, Paths: { cache: '' } },
    'expo-sharing': {},
    '../services/bulk-insert': bulkMod,
  });

  const labTpl = templateMod.buildTemplate('laboratories');
  const praktikanTpl = templateMod.buildTemplate('praktikan');
  const asprakTpl = templateMod.buildTemplate('asprak');
  assert.equal(labTpl.fileName, 'template_laboratorium.csv');
  assert.equal(praktikanTpl.fileName, 'template_praktikan.csv');
  assert.equal(asprakTpl.fileName, 'template_asprak.csv');
  assert.match(praktikanTpl.content, /^(\uFEFF)?email,name,classId\r\n$/);
  assert.match(asprakTpl.content, /^(\uFEFF)?email,name\r\n$/);

  const emailRows = bulkMod.parseAndValidateInsertText(
    'email,name,classId\nandi@praktikum.test,,\nbukan-email,,\n',
    'praktikan',
  );
  assert.equal(emailRows.length, 2);
  assert.equal(emailRows[0].errors.length, 0);
  assert.equal(bulkMod.toMemberInput(emailRows[0], 'praktikan').email, 'andi@praktikum.test');
  assert.match(emailRows[1].errors[0], /Format email tidak valid/);

  const legacyRows = bulkMod.parseAndValidateInsertText(
    'uid,name,classId\nu1,Andi,SI-5B\nu2,Budi,\n',
    'praktikan',
  );
  assert.equal(legacyRows.length, 2);
  assert.equal(legacyRows[0].errors.length, 0);
  assert.match(legacyRows[1].errors[0], /Kelas praktikan wajib diisi/);
  assert.deepEqual(Array.from(bulkMod.getRowEditableFields(legacyRows[0], 'praktikan')), ['uid', 'name', 'classId']);
  assert.deepEqual(Array.from(bulkMod.getRowEditableFields(emailRows[0], 'praktikan')), ['email', 'name', 'classId']);
});

test('buildDashboardStats aggregates schedules, upcomingSessions, and lab items cleanly', () => {
  const dashMod = loadTsx('../hooks/use-dashboard.ts', {
    '../utils/errors': { getErrorMessage: () => 'err' },
  });

  const stats = dashMod.buildDashboardStats({
    laboratories: [
      {
        id: 'lab-1',
        name: 'Lab Basis Data',
        mataKuliah: 'Basis Data',
        latitude: -7.05,
        longitude: 110.44,
        radiusMeters: 50,
        gracePeriodMinutes: 10,
        lateFineAmount: 15000,
        active: true,
        createdAt: null,
        updatedAt: null,
      },
    ],
    sessions: [
      { id: 's-open', classId: 'SI-5A', title: 'Sesi Live', date: '2026-12-07', startTime: '08:00', endTime: '09:40', status: 'dibuka', labId: 'lab-1' },
      { id: 's-next', classId: 'SI-5B', title: 'Sesi Besok', date: '2026-12-08', startTime: '10:00', endTime: '11:40', status: 'belum_dibuka', labId: 'lab-1' },
      { id: 's-done', classId: 'SI-5A', title: 'Sesi Selesai', date: '2026-12-07', startTime: '07:00', endTime: '07:50', status: 'ditutup', labId: 'lab-1' },
    ],
    schedules: [
      { id: 'sch-1', classId: 'SI-5A', course: 'Basis Data', dayOfWeek: 1, startTime: '08:00', endTime: '09:40', room: 'Lab 1', labId: 'lab-1' },
    ],
    memberUidsByLab: new Map([['lab-1', ['u1', 'u2']]]),
    filter: 'hari',
    fines: { totalAmount: 30000, paidAmount: 15000, pendingAmount: 15000, totalCount: 2 },
    now: new Date('2026-12-07T02:00:00Z'),
  });

  assert.equal(stats.totalLaboratories, 1);
  assert.equal(stats.totalPraktikan, 2);
  assert.equal(stats.ongoingSessions, 1);
  assert.equal(stats.upcomingSessions.length, 1);
  assert.equal(stats.upcomingSessions[0].id, 's-next');
  assert.equal(stats.schedules.length, 1);
  assert.equal(stats.laboratories[0].schedules.length, 1);
  assert.equal(stats.activityHistory.length, 1);
  assert.equal(stats.fines.paidAmount, 15000);
});

test('IzinPage renders RoleScreen session picker and clean UTF-8 Ganti Sesi button', () => {
  const izinPageSource = readFileSync(new URL('../app/izin.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(izinPageSource, /â†/);
  assert.match(izinPageSource, /RoleScreen/);

  const { default: IzinPage } = loadTsx('../app/izin.tsx', {
    ...shared,
    '../context/auth-context': {
      useAuth: () => ({
        user: { uid: 'u1', name: 'Andi', email: 'andi@praktikum.test', role: 'praktikan', classId: 'SI-5B' },
        loading: false,
      }),
    },
    '../features/izin-praktikan': { default: () => null },
    '../hooks/use-presensi': {
      usePresensi: () => ({
        sessions: [calendarSession()],
        schedules: [],
        attendance: [],
        loading: false,
        error: null,
      }),
    },
  });

  const html = renderToStaticMarkup(React.createElement(IzinPage));
  assert.match(html, /Pilih Sesi Izin/);
  assert.match(html, /Sesi Basis Data/);
  assert.match(html, /aria-label="Kembali"/);
});

test('IzinPraktikan disables submission and shows offline alert when offline', () => {
  const { default: IzinPraktikan } = loadTsx('./izin-praktikan.tsx', {
    ...shared,
    '../hooks/use-izin': {
      useIzin: () => ({
        permission: null,
        permissions: [],
        loading: false,
        submitting: false,
        isOnline: false,
        error: null,
        loadError: null,
        retry: () => {},
        requestPermission: async () => false,
      }),
    },
  });

  const html = renderToStaticMarkup(
    React.createElement(IzinPraktikan, {
      user: { uid: 'u1', name: 'Andi', email: 'andi@praktikum.test', role: 'praktikan', classId: 'SI-5B' },
      session: calendarSession(),
      onChangeSession: () => {},
    }),
  );

  assert.match(html, /Perangkat sedang offline/);
  assert.match(html, /← Ganti Sesi/);
  assert.match(html, /aria-disabled="true"/);
});
