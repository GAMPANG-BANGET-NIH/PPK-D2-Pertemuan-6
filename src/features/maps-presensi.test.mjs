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
      usePathname: () => '/maps',
      useFocusEffect: () => {},
      router: { push: () => {}, back: () => {}, replace: () => {}, canGoBack: () => true },
      useRouter: () => ({ push: () => {}, back: () => {}, replace: () => {}, canGoBack: () => true }),
      useLocalSearchParams: () => ({}),
    },
    ...mocks,
  };

  const module = { exports: {} };
  runInNewContext(code, {
    module,
    exports: module.exports,
    setInterval: () => 0,
    clearInterval: () => {},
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
const labDiagramMod = loadTsx('../components/lab-radius-diagram.tsx', { './presensi-ui': uiMod });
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
const lokasiMod = loadTsx('../services/lokasi.ts', {
  'expo-location': { Accuracy: { High: 4 } },
  'react-native': { Platform: { OS: 'android' }, Linking: { openSettings: async () => {} } },
  './attendance-verification': attendanceVerifMod,
});
const mapsCanvasWebMod = loadTsx('./maps-canvas.web.tsx', {
  '../constants/design': designMod,
  '../services/attendance-verification': attendanceVerifMod,
  '../services/lokasi': lokasiMod,
});

const praktikanUser = {
  uid: 'u-andi',
  name: 'Andi',
  email: 'andi@praktikum.test',
  role: 'praktikan',
  classId: 'SI-5B',
};

const labA = {
  id: 'lab-a',
  name: 'Lab Basis Data',
  latitude: -6.2,
  longitude: 106.816666,
  radiusMeters: 50,
  active: true,
  createdAt: null,
  updatedAt: null,
};

const labB = {
  id: 'lab-b',
  name: 'Lab Jaringan',
  latitude: -6.202,
  longitude: 106.818,
  radiusMeters: 60,
  active: true,
  createdAt: null,
  updatedAt: null,
};

const unconfiguredLab = {
  id: 'lab-unconf',
  name: 'Lab Baru Bulk',
  latitude: 0,
  longitude: 0,
  radiusMeters: 0,
  active: true,
  createdAt: null,
  updatedAt: null,
};

const insideReading = {
  latitude: -6.20005,
  longitude: 106.816666,
  accuracy: 12,
  timestamp: Date.now(),
};

const outsideReading = {
  latitude: -6.2015,
  longitude: 106.816666,
  accuracy: 15,
  timestamp: Date.now(),
};

const lowAccuracyReading = {
  latitude: -6.20005,
  longitude: 106.816666,
  accuracy: 650,
  timestamp: Date.now(),
};

const inactiveLab = {
  id: 'lab-off',
  name: 'Lab Arsip',
  latitude: -6.203,
  longitude: 106.819,
  radiusMeters: 40,
  active: false,
  createdAt: null,
  updatedAt: null,
};

function createNativeCanvasHarness(initialProps) {
  let stateIndex = 0;
  let effectIndex = 0;
  let refIndex = 0;
  const states = [];
  const refs = [];
  const effectDeps = [];
  const effects = [];
  const injectedScripts = [];
  const captured = { webViewProps: null, renderCount: 0 };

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
        effects.push(fn);
      }
    },
  };

  const webViewHandle = {
    injectJavaScript: (script) => {
      injectedScripts.push(script);
    },
  };

  const WebViewMock = React.forwardRef((props, ref) => {
    captured.renderCount += 1;
    captured.webViewProps = props;
    if (ref && typeof ref === 'object') {
      ref.current = webViewHandle;
    } else if (typeof ref === 'function') {
      ref(webViewHandle);
    }
    return React.createElement(native.View, { testID: 'mock-leaflet-webview' });
  });
  WebViewMock.displayName = 'WebViewMock';

  const mod = loadTsx('./maps-canvas.tsx', {
    react: reactHarness,
    'react-native-webview': {
      __esModule: true,
      default: WebViewMock,
      WebView: WebViewMock,
    },
    '../constants/design': designMod,
    '../services/lokasi': lokasiMod,
  });

  let currentProps = initialProps;

  function render(nextProps = currentProps) {
    currentProps = nextProps;
    stateIndex = 0;
    effectIndex = 0;
    refIndex = 0;
    effects.length = 0;
    captured.webViewProps = null;
    const element = mod.MapsCanvas(currentProps);
    const html = renderToStaticMarkup(element);
    for (const fx of effects.splice(0)) fx();
    return { element, html };
  }

  return { mod, render, captured, injectedScripts };
}

test('Native MapsCanvas renders Leaflet+OSM WebView, DESIGN.md palette, legend, skips unconfigured labs, and forwards select_lab via onMessage', () => {
  const selectedIds = [];
  const { mod, render, captured } = createNativeCanvasHarness({
    labs: [labA, labB, inactiveLab, unconfiguredLab],
    selectedLabId: labA.id,
    userLocation: insideReading,
    onSelectLab: (id) => selectedIds.push(id),
    focusTarget: null,
  });

  const { html } = render();
  const { MAP_MARKER_PALETTE } = mod;

  assert.equal(MAP_MARKER_PALETTE.deviceFill, '#34B7F1');
  assert.equal(MAP_MARKER_PALETTE.selectedLabFill, '#FF4F20');
  assert.equal(MAP_MARKER_PALETTE.activeLabFill, '#1D2A6F');
  assert.equal(MAP_MARKER_PALETTE.inactiveLabFill, '#A5AAC5');
  assert.notEqual(MAP_MARKER_PALETTE.deviceFill, MAP_MARKER_PALETTE.selectedLabFill);

  assert.ok(captured.webViewProps, 'WebView should be rendered');
  assert.equal(captured.webViewProps.javaScriptEnabled, true);
  assert.deepEqual(Array.from(captured.webViewProps.originWhitelist), ['*']);

  const mapHtml = captured.webViewProps.source.html;
  assert.match(mapHtml, /leaflet@1\.9\.4\/dist\/leaflet\.js/);
  assert.match(mapHtml, /tile\.openstreetmap\.org/);
  assert.match(mapHtml, /L\.circle\(/);
  assert.match(mapHtml, /L\.marker\(/);
  assert.match(mapHtml, /map\.flyTo\(/);
  assert.match(mapHtml, /ReactNativeWebView\.postMessage/);
  assert.match(mapHtml, /#34B7F1/);
  assert.match(mapHtml, /#FF4F20/);
  assert.match(mapHtml, /#1D2A6F/);
  assert.match(mapHtml, /#A5AAC5/);
  assert.match(mapHtml, /Lab Basis Data/);
  assert.match(mapHtml, /Lab Jaringan/);
  assert.match(mapHtml, /Lab Arsip/);
  assert.doesNotMatch(mapHtml, /lab-unconf/);
  assert.doesNotMatch(mapHtml, /Lab Baru Bulk/);

  // 2-way marker click messaging via onMessage
  captured.webViewProps.onMessage({
    nativeEvent: { data: JSON.stringify({ type: 'select_lab', labId: labB.id }) },
  });
  captured.webViewProps.onMessage({ nativeEvent: { data: 'invalid-json' } });
  captured.webViewProps.onMessage({ nativeEvent: { data: JSON.stringify({ type: 'unknown' }) } });
  assert.deepEqual(selectedIds, [labB.id]);

  // Loading indicator, legend, and unconfigured lab note
  assert.match(html, /Memuat peta interaktif/);
  assert.match(html, /Lokasi perangkat/);
  assert.match(html, /Lab terpilih/);
  assert.match(html, /Lab aktif lain/);
  assert.match(html, /Lab nonaktif/);
  assert.match(html, /Radius presensi/);
  assert.match(html, /1 laboratorium belum memiliki koordinat\/radius/);
});

test('Native MapsCanvas pushes dynamic state updates and focusTarget flyTo via injectJavaScript without reloading HTML', () => {
  const { render, captured, injectedScripts } = createNativeCanvasHarness({
    labs: [labA, labB, unconfiguredLab],
    selectedLabId: labA.id,
    userLocation: insideReading,
    onSelectLab: () => {},
    focusTarget: null,
  });

  render();
  const initialHtml = captured.webViewProps.source.html;
  assert.equal(injectedScripts.length, 0, 'Should wait until WebView map is ready before injecting');

  // Simulate WebView load complete
  captured.webViewProps.onLoad();
  const afterLoad = render();
  assert.doesNotMatch(afterLoad.html, /Memuat peta interaktif/);
  assert.equal(captured.webViewProps.source.html, initialHtml, 'HTML source must remain stable without reload');
  assert.equal(injectedScripts.length, 1);
  assert.match(injectedScripts[0], /window\.__updateMapState\(/);
  assert.match(injectedScripts[0], /"selectedLabId":"lab-a"/);
  assert.doesNotMatch(injectedScripts[0], /lab-unconf/);

  // Update selectedLabId, userLocation, and focusTarget dynamically
  render({
    labs: [labA, labB, unconfiguredLab],
    selectedLabId: labB.id,
    userLocation: outsideReading,
    onSelectLab: () => {},
    focusTarget: { latitude: labB.latitude, longitude: labB.longitude, nonce: 1 },
  });

  assert.equal(captured.webViewProps.source.html, initialHtml, 'Prop updates must not regenerate initial HTML');
  assert.ok(
    injectedScripts.some(
      (s) => s.includes('window.__updateMapState(') && s.includes('"selectedLabId":"lab-b"') && s.includes(String(outsideReading.latitude)),
    ),
    'Should inject updated state with new selectedLabId and userLocation',
  );
  assert.ok(
    injectedScripts.some((s) => s.includes(`window.__focusMap(${labB.latitude},${labB.longitude})`)),
    'Should inject focusTarget flyTo script',
  );
});

test('Native MapsCanvas renders non-blocking fallback on WebView onError, onHttpError, and offline map_error while keeping legend', () => {
  const { render, captured } = createNativeCanvasHarness({
    labs: [labA, labB],
    selectedLabId: labA.id,
    userLocation: insideReading,
    onSelectLab: () => {},
    focusTarget: null,
  });

  render();
  // Benign favicon 404 should be ignored
  captured.webViewProps.onHttpError({
    nativeEvent: { statusCode: 404, url: 'https://presensi-praktikum.app/favicon.ico' },
  });
  const afterFavicon = render();
  assert.doesNotMatch(afterFavicon.html, /Peta Gagal Dimuat/);

  // Real HTTP error triggers non-blocking fallback
  captured.webViewProps.onHttpError({
    nativeEvent: { statusCode: 503, url: 'https://presensi-praktikum.app/' },
  });
  const afterHttpErr = render();
  assert.match(afterHttpErr.html, /Peta Gagal Dimuat/);
  assert.match(afterHttpErr.html, /HTTP 503/);
  assert.match(afterHttpErr.html, /Muat Ulang Peta/);
  assert.match(afterHttpErr.html, /Lokasi perangkat/);
  assert.match(afterHttpErr.html, /Radius presensi/);

  // Fresh instance to verify onError and offline map_error
  const errHarness = createNativeCanvasHarness({
    labs: [labA],
    selectedLabId: labA.id,
    userLocation: null,
    onSelectLab: () => {},
    focusTarget: null,
  });
  errHarness.render();
  errHarness.captured.webViewProps.onError({});
  const afterOnError = errHarness.render();
  assert.match(afterOnError.html, /Peta Gagal Dimuat/);
  assert.match(afterOnError.html, /Muat Ulang Peta/);

  const offlineHarness = createNativeCanvasHarness({
    labs: [labA],
    selectedLabId: labA.id,
    userLocation: null,
    onSelectLab: () => {},
    focusTarget: null,
  });
  offlineHarness.render();
  offlineHarness.captured.webViewProps.onMessage({
    nativeEvent: { data: JSON.stringify({ type: 'map_error', message: 'Offline map gagal dimuat.' }) },
  });
  const afterOfflineMsg = offlineHarness.render();
  assert.match(afterOfflineMsg.html, /Peta Gagal Dimuat/);
  assert.match(afterOfflineMsg.html, /Offline map gagal dimuat\./);
});

test('Generated Leaflet HTML script executes cleanly with injected update/focus scripts and offline fallback', () => {
  const { mod } = createNativeCanvasHarness({
    labs: [labA, labB],
    selectedLabId: labA.id,
    userLocation: insideReading,
    onSelectLab: () => {},
    focusTarget: null,
  });

  const html = mod.buildLeafletMapHtml({
    labs: [
      { id: labA.id, name: labA.name, latitude: labA.latitude, longitude: labA.longitude, radiusMeters: labA.radiusMeters, active: true },
      { id: labB.id, name: labB.name, latitude: labB.latitude, longitude: labB.longitude, radiusMeters: labB.radiusMeters, active: true },
    ],
    selectedLabId: labA.id,
    userLocation: { latitude: insideReading.latitude, longitude: insideReading.longitude, accuracy: insideReading.accuracy },
  });

  const scriptMatches = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scriptMatches.length, 1, 'Expected one inline script block in Leaflet HTML');
  const inlineScript = scriptMatches[0][1];

  // 1) Online path with mocked Leaflet
  const posted = [];
  const circles = [];
  const markers = [];
  const flyCalls = [];
  const mockMap = {
    attributionControl: { setPrefix: () => {} },
    setView: () => mockMap,
    flyTo: (coords, zoom) => flyCalls.push({ coords, zoom }),
    removeLayer: () => {},
  };
  const mockLayerGroup = {
    addTo: () => mockLayerGroup,
    clearLayers: () => {
      circles.length = 0;
      markers.length = 0;
    },
  };
  const mockWindow = {
    ReactNativeWebView: { postMessage: (raw) => posted.push(JSON.parse(raw)) },
  };
  const leafletMock = {
    map: () => mockMap,
    tileLayer: () => ({ addTo: () => {} }),
    layerGroup: () => mockLayerGroup,
    circle: (coords, opts) => {
      circles.push({ coords, opts });
      return { addTo: () => {} };
    },
    divIcon: (opts) => opts,
    marker: (coords, opts) => {
      const m = {
        coords,
        opts,
        handlers: {},
        tooltip: '',
        addTo: () => m,
        bindTooltip: (text) => {
          m.tooltip = text;
          return m;
        },
        setTooltipContent: (text) => {
          m.tooltip = text;
          return m;
        },
        setLatLng: (next) => {
          m.coords = next;
        },
        on: (ev, cb) => {
          m.handlers[ev] = cb;
        },
      };
      if (opts.zIndexOffset !== 300) {
        markers.push(m);
      }
      return m;
    },
  };

  const ctx = {
    window: mockWindow,
    document: {
      getElementById: () => ({ style: {} }),
    },
    L: leafletMock,
  };

  runInNewContext(inlineScript, ctx);
  assert.ok(posted.some((m) => m.type === 'map_ready'), 'Should emit map_ready after initialization');
  assert.equal(circles.length, 2);
  assert.equal(circles[0].opts.fillColor, '#FF4F20');
  assert.equal(circles[1].opts.fillColor, '#1D2A6F');
  assert.equal(markers.length, 2);

  // Trigger marker click -> select_lab message
  markers[1].handlers.click();
  assert.ok(
    posted.some((m) => m.type === 'select_lab' && m.labId === labB.id),
    'Clicking second lab marker should post select_lab message',
  );

  // Execute injected state update + focus scripts against the live WebView window
  const updateScript = mod.buildMapStateUpdateScript({
    labs: [
      { id: labA.id, name: labA.name, latitude: labA.latitude, longitude: labA.longitude, radiusMeters: labA.radiusMeters, active: true },
      { id: labB.id, name: labB.name, latitude: labB.latitude, longitude: labB.longitude, radiusMeters: labB.radiusMeters, active: true },
    ],
    selectedLabId: labB.id,
    userLocation: { latitude: outsideReading.latitude, longitude: outsideReading.longitude, accuracy: outsideReading.accuracy },
  });
  runInNewContext(updateScript, ctx);
  assert.equal(circles[0].opts.fillColor, '#1D2A6F');
  assert.equal(circles[1].opts.fillColor, '#FF4F20');

  const focusScript = mod.buildMapFocusScript(labB.latitude, labB.longitude);
  runInNewContext(focusScript, ctx);
  assert.equal(flyCalls.length, 1);
  assert.equal(flyCalls[0].zoom, 17);
  assert.equal(flyCalls[0].coords[0], labB.latitude);
  assert.equal(flyCalls[0].coords[1], labB.longitude);

  // 2) Offline path when Leaflet CDN fails to load (L is undefined)
  const offlinePosted = [];
  const mapEl = { style: {} };
  const fallbackEl = { style: {} };
  runInNewContext(inlineScript, {
    window: { ReactNativeWebView: { postMessage: (raw) => offlinePosted.push(JSON.parse(raw)) } },
    document: {
      getElementById: (id) => (id === 'map' ? mapEl : fallbackEl),
    },
  });
  assert.equal(mapEl.style.display, 'none');
  assert.equal(fallbackEl.style.display, 'block');
  assert.ok(offlinePosted.some((m) => m.type === 'map_error'));
});

test('Web MapsCanvas renders Leaflet OSM iframe with valid referrer policy, legend, device coordinates, lab distance, and in/out radius status', () => {
  const html = renderToStaticMarkup(
    React.createElement(mapsCanvasWebMod.MapsCanvas, {
      labs: [labA, labB, unconfiguredLab],
      selectedLabId: labA.id,
      userLocation: insideReading,
      onSelectLab: () => {},
      focusTarget: null,
    }),
  );

  assert.match(html, /<iframe/);
  assert.match(html, /Peta Laboratorium OpenStreetMap/);
  assert.match(html, /tile\.openstreetmap\.org/);
  assert.doesNotMatch(
    html,
    /\bsandbox="allow-scripts"/,
    'Opaque sandbox="allow-scripts" strips Referer and triggers OSM HTTP 403',
  );
  assert.match(html, /referrerpolicy="strict-origin-when-cross-origin"/i);
  assert.match(html, /Lokasi perangkat/);
  assert.match(html, /Lab terpilih/);
  assert.match(html, /Lab aktif lain/);
  assert.match(html, /Radius presensi/);
  assert.match(html, /Lab Basis Data/);
  assert.match(html, /Di dalam radius/);
  assert.match(html, /Di luar radius/);
  assert.match(html, /Radius belum diatur/);

  const iframeDoc = mapsCanvasWebMod.buildLeafletMapHtml({
    labs: [
      { id: labA.id, name: labA.name, latitude: labA.latitude, longitude: labA.longitude, radiusMeters: labA.radiusMeters, active: true },
    ],
    selectedLabId: labA.id,
    userLocation: { latitude: insideReading.latitude, longitude: insideReading.longitude, accuracy: insideReading.accuracy },
  });
  assert.match(iframeDoc, /<meta name="referrer" content="strict-origin-when-cross-origin"/);
  assert.match(iframeDoc, /referrerPolicy:\s*'strict-origin-when-cross-origin'/);
  assert.match(iframeDoc, /escapeHtml\(lab\.name\)/);
});

function renderMapsScreen({
  user = praktikanUser,
  labs = [labA],
  aslabScopedLabs = [{ ...labA, mataKuliah: 'Basis Data', gracePeriodMinutes: 10, lateFineAmount: 15000 }],
  mySessions = [],
  labActivity = { labId: labA.id, berlangsung: [], berikutnya: null },
  locationState = {},
  isOnline = true,
  initialLabId = labA.id,
  platform = 'android',
  spies = {},
} = {}) {
  // Use a lightweight stateful wrapper to exercise effects synchronously
  let stateIndex = 0;
  let effectIndex = 0;
  const states = [];
  const effectDeps = [];
  const effects = [];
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
    useRef: (initial) => ({ current: initial }),
    useEffect: (fn, deps) => {
      const idx = effectIndex++;
      const prev = effectDeps[idx];
      if (!prev || !deps || deps.length !== prev.length || deps.some((d, i) => d !== prev[i])) {
        effectDeps[idx] = deps;
        effects.push(fn);
      }
    },
  };

  const platformNative = {
    ...native,
    Platform: { ...native.Platform, OS: platform },
  };

  const { default: MapsScreen } = loadTsx('./maps.tsx', {
    react: reactHarness,
    'react-native': platformNative,
    '../constants/design': designMod,
    '../components/role-screen': roleScreenMod,
    '../components/lab-radius-diagram': labDiagramMod,
    '../components/presensi-ui': uiMod,
    '../hooks/use-lokasi': {
      useWatchLocation: () => ({
        reading: insideReading,
        loading: false,
        watching: true,
        error: null,
        errorCode: null,
        lastUpdatedAt: new Date('2026-12-04T09:00:00Z'),
        retry: () => {},
        ...locationState,
      }),
    },
    '../hooks/use-network': { useNetwork: () => ({ isOnline }) },
    '../services/aslab-sources': {
      aslabLaboratories: (uid) => (cb) => {
        spies.aslabLabsCalls = (spies.aslabLabsCalls ?? 0) + 1;
        spies.aslabUid = uid;
        cb(aslabScopedLabs);
        return () => {};
      },
    },
    '../services/attendance-verification': attendanceVerifMod,
    '../services/laboratorium': {
      subscribeLaboratories: (cb) => {
        spies.allLabsCalls = (spies.allLabsCalls ?? 0) + 1;
        cb(labs);
        return () => {};
      },
      subscribeLabActivity: (_labId, cb) => {
        spies.labActivityCalls = (spies.labActivityCalls ?? 0) + 1;
        cb(labActivity);
        return () => {};
      },
      todayInLabTimezone: () => '2026-12-04',
    },
    '../services/lokasi': lokasiMod,
    '../services/presensi': {
      subscribeMySessions: (_classId, cb) => {
        spies.mySessionsCalls = (spies.mySessionsCalls ?? 0) + 1;
        cb(mySessions);
        return () => {};
      },
    },
    '../utils/errors': errorsMod,
    './maps-canvas': {
      MapsCanvas: (props) =>
        React.createElement(
          native.View,
          { testID: 'maps-canvas-stub' },
          React.createElement(native.Text, null, `Canvas labs:${props.labs.length}`),
        ),
    },
  });

  // Pass 1: mount labs listener -> Pass 2: mount activity listener for selected lab -> Pass 3: render
  for (let pass = 0; pass < 2; pass++) {
    stateIndex = 0;
    effectIndex = 0;
    effects.length = 0;
    MapsScreen({ user, initialLabId });
    for (const fx of effects.splice(0)) fx();
  }
  stateIndex = 0;
  effectIndex = 0;
  const el = MapsScreen({ user, initialLabId });
  return renderToStaticMarkup(el);
}

test('MapsScreen shows lab name, distance, inside/outside radius status, and backend validation disclaimer', () => {
  const insideHtml = renderMapsScreen({ labs: [labA], locationState: { reading: insideReading } });
  assert.match(insideHtml, /Lab Basis Data/);
  assert.match(insideHtml, /Jarak 6 m/);
  assert.match(insideHtml, /Di dalam radius/);
  assert.match(insideHtml, /bukan bukti presensi berhasil/);
  assert.match(insideHtml, /Validasi presensi tetap dilakukan oleh backend/);

  const outsideHtml = renderMapsScreen({ labs: [labA], locationState: { reading: outsideReading } });
  assert.match(outsideHtml, /Lab Basis Data/);
  assert.match(outsideHtml, /Di luar radius/);
  assert.match(outsideHtml, /Jarak 167 m/);

  const deniedHtml = renderMapsScreen({
    labs: [labA],
    locationState: {
      reading: null,
      watching: false,
      error: 'Izin lokasi ditolak permanen.',
      errorCode: 'permission_blocked',
    },
  });
  assert.match(deniedHtml, /Menunggu lokasi/);
  assert.match(deniedHtml, /Lokasi Perangkat Tidak Tersedia/);
  assert.match(deniedHtml, /Buka Pengaturan/);

  const unconfHtml = renderMapsScreen({
    labs: [unconfiguredLab],
    initialLabId: unconfiguredLab.id,
    locationState: { reading: insideReading },
  });
  assert.match(unconfHtml, /Lab Baru Bulk/);
  assert.match(unconfHtml, /Radius belum diatur/);
  assert.match(unconfHtml, /Belum diatur Aslab/);

  const offlineHtml = renderMapsScreen({ labs: [labA], isOnline: false });
  assert.match(offlineHtml, /Mode Offline/);
});

test('MapsScreen supports praktikan (class-scoped, no noisy lab activity query), asprak, and aslab (course-scoped labs)', () => {
  const praktikanSpies = {};
  const praktikanHtml = renderMapsScreen({
    user: praktikanUser,
    labs: [labA],
    mySessions: [
      {
        id: 's-open',
        classId: 'SI-5B',
        scheduleId: null,
        labId: labA.id,
        title: 'Basis Data — Sesi Live',
        date: '2026-12-04',
        startTime: '08:00',
        endTime: '10:00',
        status: 'dibuka',
        openedAt: null,
        closedAt: null,
      },
    ],
    spies: praktikanSpies,
  });
  assert.equal(praktikanSpies.labActivityCalls ?? 0, 0, 'Praktikan should not trigger unscoped subscribeLabActivity');
  assert.equal(praktikanSpies.mySessionsCalls, 1);
  assert.match(praktikanHtml, /Basis Data — Sesi Live/);
  assert.match(praktikanHtml, /Buka Presensi Sesi Ini/);
  assert.doesNotMatch(praktikanHtml, /Ubah Konfigurasi Lab/);

  const asprakSpies = {};
  const asprakHtml = renderMapsScreen({
    user: { uid: 'as1', name: 'Asprak Rina', email: 'rina@praktikum.test', role: 'asprak', classId: null },
    labs: [labA],
    labActivity: {
      labId: labA.id,
      berlangsung: [
        {
          id: 's-asprak',
          classId: 'SI-5B',
          className: 'SI-5B',
          title: 'Sesi Pemantauan Asprak',
          date: '2026-12-04',
          startTime: '08:00',
          endTime: '10:00',
          status: 'dibuka',
        },
      ],
      berikutnya: null,
    },
    spies: asprakSpies,
  });
  assert.equal(asprakSpies.labActivityCalls, 1);
  assert.match(asprakHtml, /Sesi Pemantauan Asprak/);
  assert.match(asprakHtml, /Kelola Sesi &amp; Rekap/);
  assert.doesNotMatch(asprakHtml, /Buka Presensi Sesi Ini|Ubah Konfigurasi Lab/);

  const aslabSpies = {};
  const aslabHtml = renderMapsScreen({
    user: { uid: 'al1', name: 'Aslab Budi', email: 'budi@praktikum.test', role: 'aslab', classId: null },
    aslabScopedLabs: [{ ...labA, mataKuliah: 'Basis Data', gracePeriodMinutes: 10, lateFineAmount: 15000 }],
    spies: aslabSpies,
  });
  assert.equal(aslabSpies.aslabLabsCalls, 1);
  assert.equal(aslabSpies.allLabsCalls ?? 0, 0, 'Aslab must use scoped course labs');
  assert.equal(aslabSpies.aslabUid, 'al1');
  assert.match(aslabHtml, /Lab Basis Data/);
  assert.match(aslabHtml, /Ubah Konfigurasi Lab/);
  assert.doesNotMatch(aslabHtml, /Buka Presensi Sesi Ini/);
});

function renderPresensiLokasiScreen({
  session = {
    id: 's2',
    classId: 'SI-5B',
    scheduleId: 'sch2',
    title: 'Basis Data',
    date: '2026-12-04',
    startTime: '10:00',
    endTime: '11:40',
    status: 'dibuka',
    labId: labA.id,
    openedAt: null,
    closedAt: null,
  },
  lab = labA,
  attendance = null,
  locationState = {},
  isOnline = true,
} = {}) {
  let stateIndex = 0;
  let effectIndex = 0;
  const states = [];
  const effectDeps = [];
  const effects = [];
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
    useRef: (initial) => ({ current: initial }),
    useEffect: (fn, deps) => {
      const idx = effectIndex++;
      const prev = effectDeps[idx];
      if (!prev || !deps || deps.length !== prev.length || deps.some((d, i) => d !== prev[i])) {
        effectDeps[idx] = deps;
        effects.push(fn);
      }
    },
  };

  const { default: PresensiLokasiScreen } = loadTsx('./presensi-lokasi.tsx', {
    react: reactHarness,
    'react-native': { ...native, Platform: { ...native.Platform, OS: 'android' } },
    '../constants/design': designMod,
    '../components/user-header': { UserHeader: () => null },
    '../components/role-screen': roleScreenMod,
    '../components/lab-radius-diagram': labDiagramMod,
    '../components/presensi-ui': uiMod,
    './maps-canvas': {
      MapsCanvas: (props) =>
        React.createElement(
          native.View,
          { testID: 'presensi-map-stub' },
          React.createElement(native.Text, null, `PresensiMap labs:${props.labs.length}`),
        ),
    },
    '../hooks/use-lokasi': {
      useCurrentLocation: () => ({
        reading: insideReading,
        loading: false,
        error: null,
        errorCode: null,
        lastUpdatedAt: new Date('2026-12-04T09:00:00Z'),
        refresh: async () => insideReading,
        ...locationState,
      }),
    },
    '../hooks/use-network': { useNetwork: () => ({ isOnline }) },
    '../services/lokasi': lokasiMod,
    '../services/presensi': {
      mapAttendanceError: (e) => (e instanceof Error ? e.message : String(e)),
      markAttendanceWithLocation: async () => ({
        success: true,
        distanceMeters: 6,
        message: 'ok',
        onTime: true,
        lateMinutes: 0,
      }),
      subscribeLaboratoryById: (_id, cb) => {
        cb(lab);
        return () => {};
      },
      subscribeMySessionAttendance: (_sid, _uid, cb) => {
        cb(attendance);
        return () => {};
      },
      subscribeMySessions: (_cid, cb) => {
        cb(session ? [session] : []);
        return () => {};
      },
      subscribeSessionById: (_id, cb) => {
        cb(session);
        return () => {};
      },
    },
  });

  // Pass 1: mount session + attendance listeners -> Pass 2: mount lab listener -> Pass 3: render
  for (let pass = 0; pass < 2; pass++) {
    stateIndex = 0;
    effectIndex = 0;
    effects.length = 0;
    PresensiLokasiScreen({ user: praktikanUser, initialSessionId: session.id });
    for (const fx of effects.splice(0)) fx();
  }
  stateIndex = 0;
  effectIndex = 0;
  return renderToStaticMarkup(
    PresensiLokasiScreen({ user: praktikanUser, initialSessionId: session.id }),
  );
}

test('PresensiLokasiScreen handles inside/outside radius, low accuracy, denied GPS, offline, unconfigured lab, and late attendance', () => {
  const insideHtml = renderPresensiLokasiScreen({ locationState: { reading: insideReading } });
  assert.match(insideHtml, /Lab Basis Data/);
  assert.match(insideHtml, /Di dalam radius/);
  assert.match(insideHtml, /Jarak 6 m/);
  assert.match(insideHtml, /Konfirmasi presensi/);
  assert.match(insideHtml, /bukan bukti presensi berhasil/);

  const outsideHtml = renderPresensiLokasiScreen({ locationState: { reading: outsideReading } });
  assert.match(outsideHtml, /Di luar radius/);
  assert.match(outsideHtml, /aria-disabled="true"/);

  const lowAccHtml = renderPresensiLokasiScreen({ locationState: { reading: lowAccuracyReading } });
  assert.match(lowAccHtml, /Akurasi GPS kurang/);
  assert.match(lowAccHtml, /Akurasi GPS Terlalu Rendah/);

  const deniedHtml = renderPresensiLokasiScreen({
    locationState: {
      reading: null,
      error: 'Izin lokasi ditolak.',
      errorCode: 'permission_blocked',
    },
  });
  assert.match(deniedHtml, /Lokasi Belum Tersedia/);
  assert.match(deniedHtml, /Coba Ambil Lokasi Lagi/);
  assert.match(deniedHtml, /Buka Pengaturan/);

  const offlineHtml = renderPresensiLokasiScreen({ isOnline: false });
  assert.match(offlineHtml, /Perangkat Sedang Offline/);
  assert.match(offlineHtml, /tidak akan dinyatakan berhasil sebelum server mengonfirmasi/);

  const unconfHtml = renderPresensiLokasiScreen({
    lab: unconfiguredLab,
    session: {
      id: 's2',
      classId: 'SI-5B',
      scheduleId: 'sch2',
      title: 'Basis Data',
      date: '2026-12-04',
      startTime: '10:00',
      endTime: '11:40',
      status: 'dibuka',
      labId: unconfiguredLab.id,
      openedAt: null,
      closedAt: null,
    },
  });
  assert.match(unconfHtml, /Radius belum diatur/);
  assert.match(unconfHtml, /belum dilengkapi oleh Aslab/);
  assert.doesNotMatch(unconfHtml, /PresensiMap labs:/);

  const lateHtml = renderPresensiLokasiScreen({
    attendance: {
      uid: 'u-andi',
      name: 'Andi',
      classId: 'SI-5B',
      attendedAt: new Date('2026-12-04T03:20:00Z'),
      verificationMethod: 'geolocation',
      distanceMeters: 14,
      onTime: false,
      lateMinutes: 7,
    },
  });
  assert.match(lateHtml, /Terlambat 7 menit/);
  assert.match(lateHtml, /Lihat Tagihan Denda/);
});

test('maps.tsx and presensi-lokasi.tsx use DESIGN.md tokens with zero hard-coded hex literals and safe null-coord handling', () => {
  const mapsSource = readFileSync(new URL('./maps.tsx', import.meta.url), 'utf8');
  const presensiSource = readFileSync(new URL('./presensi-lokasi.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(mapsSource, /#[0-9A-Fa-f]{3,8}/, 'maps.tsx should not contain hard-coded hex colors');
  assert.doesNotMatch(
    presensiSource,
    /#[0-9A-Fa-f]{3,8}/,
    'presensi-lokasi.tsx should not contain hard-coded hex colors',
  );

  // Lab with null latitude/longitude but non-zero radius must stay unconfigured (never plotted at 0,0)
  const nullCoordAslabHtml = renderMapsScreen({
    user: { uid: 'al1', name: 'Aslab Budi', email: 'budi@praktikum.test', role: 'aslab', classId: null },
    initialLabId: 'lab-null-coords',
    aslabScopedLabs: [
      {
        id: 'lab-null-coords',
        name: 'Lab Tanpa Koordinat',
        mataKuliah: 'Basis Data',
        latitude: null,
        longitude: null,
        radiusMeters: 50,
        gracePeriodMinutes: 10,
        lateFineAmount: 15000,
        active: true,
        createdAt: null,
        updatedAt: null,
      },
    ],
  });
  assert.match(nullCoordAslabHtml, /Lab Tanpa Koordinat/);
  assert.match(nullCoordAslabHtml, /Radius belum diatur/);
  assert.match(nullCoordAslabHtml, /Belum diatur Aslab/);

  // Web MapsCanvas legend displays Lab nonaktif when inactive configured labs exist
  const webInactiveHtml = renderToStaticMarkup(
    React.createElement(mapsCanvasWebMod.MapsCanvas, {
      labs: [labA, inactiveLab],
      selectedLabId: labA.id,
      userLocation: insideReading,
      onSelectLab: () => {},
      focusTarget: null,
    }),
  );
  assert.match(webInactiveHtml, /Lab nonaktif/);
});
