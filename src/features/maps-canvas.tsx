/**
 * Kanvas Maps Native (Android/iOS) — Leaflet + OpenStreetMap via react-native-webview (SRS-F14, Moses).
 *
 * Merender peta geografis interaktif Leaflet + OpenStreetMap di Android/iOS tanpa
 * membutuhkan API key Google Maps, dengan pembeda visual tegas mengikuti palet `DESIGN.md`:
 * 1. Marker lokasi perangkat (titik bulat Sky `#34B7F1` dengan halo & ring putih),
 * 2. Marker laboratorium dari Firestore (Orange `#FF4F20` untuk lab terpilih,
 *    Navy `#1D2A6F` untuk lab aktif lain, `#A5AAC5` untuk lab nonaktif), dan
 * 3. Lingkaran radius presensi (`L.circle` — hanya visualisasi area, bukan
 *    mekanisme otorisasi atau bukti presensi berhasil).
 *
 * HTML awal dibuat sekali melalui `useState`; pembaruan `labs`, `selectedLabId`,
 * `userLocation`, dan `focusTarget` dikirim dinamis lewat `injectJavaScript` tanpa
 * memuat ulang WebView. Klik marker lab dikirim 2 arah lewat `onMessage`.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { Derived, Palette } from '../constants/design';
import type { Laboratorium } from '../services/laboratorium';
import {
  isLabLocationConfigured,
  isValidCoordinatePair,
  type LocationReading,
} from '../services/lokasi';

export type MapFocusTarget = {
  latitude: number;
  longitude: number;
  nonce: number;
};

export type MapsCanvasProps = {
  labs: Laboratorium[];
  selectedLabId: string | null;
  userLocation: LocationReading | null;
  onSelectLab: (labId: string) => void;
  focusTarget: MapFocusTarget | null;
};

export const MAP_MARKER_PALETTE = {
  deviceFill: Palette.sky,
  deviceHalo: 'rgba(52, 183, 241, 0.26)',
  selectedLabFill: Palette.orange,
  selectedRadiusStroke: 'rgba(255, 79, 32, 0.92)',
  selectedRadiusFill: 'rgba(255, 79, 32, 0.16)',
  activeLabFill: Palette.navy,
  activeRadiusStroke: 'rgba(29, 42, 111, 0.78)',
  activeRadiusFill: 'rgba(29, 42, 111, 0.12)',
  inactiveLabFill: Derived.inkDisabled,
  inactiveRadiusStroke: 'rgba(165, 170, 197, 0.7)',
  inactiveRadiusFill: 'rgba(165, 170, 197, 0.14)',
} as const;

type SerializedLab = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  active: boolean;
};

export type MapWebViewStatePayload = {
  labs: SerializedLab[];
  selectedLabId: string | null;
  userLocation: { latitude: number; longitude: number; accuracy: number } | null;
};

export type MapWebViewIncomingMessage =
  | { type: 'select_lab'; labId: string }
  | { type: 'map_ready' }
  | { type: 'map_error'; message: string };

const MAP_BASE_URL = 'https://presensi-praktikum.app/';

function safeJsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/**
 * Menghasilkan dokumen HTML Leaflet + OpenStreetMap mandiri untuk `react-native-webview`.
 */
export function buildLeafletMapHtml(initialState: MapWebViewStatePayload): string {
  const initialJson = safeJsonForScript(initialState);
  const paletteJson = safeJsonForScript(MAP_MARKER_PALETTE);
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
  <meta name="referrer" content="strict-origin-when-cross-origin" />
  <link rel="icon" href="data:," />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: ${Derived.surfaceAlt}; font-family: system-ui, -apple-system, sans-serif; }
    .fallback { display: none; padding: 16px; color: ${Palette.navy}; font-size: 13px; line-height: 1.5; }
    .lab-pin { display: flex; align-items: center; justify-content: center; border-radius: 8px; border: 2px solid ${Palette.white}; color: ${Palette.white}; font-size: 10px; font-weight: 800; letter-spacing: 0.4px; box-shadow: 0 2px 6px rgba(29, 42, 111, 0.35); }
    .lab-pin-selected { border-width: 2.5px; }
    .device-halo { width: 28px; height: 28px; border-radius: 999px; background: ${MAP_MARKER_PALETTE.deviceHalo}; display: flex; align-items: center; justify-content: center; }
    .device-core { width: 14px; height: 14px; border-radius: 999px; background: ${MAP_MARKER_PALETTE.deviceFill}; border: 2.5px solid ${Palette.white}; box-shadow: 0 1px 4px rgba(29, 42, 111, 0.35); }
  </style>
</head>
<body>
  <div id="map"></div>
  <div id="fallback" class="fallback">
    <strong>Peta OpenStreetMap belum dapat dimuat (kemungkinan offline).</strong><br />
    Pilih laboratorium pada daftar di bawah untuk tetap melihat jarak, radius, dan aktivitas realtime.
  </div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    (function () {
      var fallbackEl = document.getElementById('fallback');
      var mapEl = document.getElementById('map');
      var palette = ${paletteJson};

      function postToNative(msg) {
        if (window.ReactNativeWebView && typeof window.ReactNativeWebView.postMessage === 'function') {
          window.ReactNativeWebView.postMessage(JSON.stringify(msg));
        }
      }

      function escapeHtml(text) {
        return String(text == null ? '' : text)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }

      if (typeof L === 'undefined') {
        mapEl.style.display = 'none';
        fallbackEl.style.display = 'block';
        postToNative({
          type: 'map_error',
          message: 'Peta OpenStreetMap belum dapat dimuat (kemungkinan perangkat sedang offline).'
        });
        return;
      }

      var state = ${initialJson};
      var fallbackCenter = [-6.2, 106.816666];

      function resolveCenter(src) {
        var labs = (src && src.labs) || [];
        var selected = labs.find(function (l) { return l.id === src.selectedLabId; });
        if (selected) return [selected.latitude, selected.longitude];
        var firstActive = labs.find(function (l) { return l.active; }) || labs[0];
        if (firstActive) return [firstActive.latitude, firstActive.longitude];
        if (src && src.userLocation) return [src.userLocation.latitude, src.userLocation.longitude];
        return null;
      }

      var initialCenter = resolveCenter(state);
      var hasInitialCenter = initialCenter !== null;
      var map = L.map('map', { zoomControl: true }).setView(initialCenter || fallbackCenter, 17);
      if (map.attributionControl && typeof map.attributionControl.setPrefix === 'function') {
        map.attributionControl.setPrefix(false);
      }

      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap',
        referrerPolicy: 'strict-origin-when-cross-origin'
      }).addTo(map);

      var labLayer = L.layerGroup().addTo(map);
      var deviceMarker = null;

      function emitSelectLab(labId) {
        postToNative({ type: 'select_lab', labId: labId });
      }

      function renderState(next) {
        state = next || state;
        labLayer.clearLayers();

        if (!hasInitialCenter) {
          var nextCenter = resolveCenter(state);
          if (nextCenter) {
            hasInitialCenter = true;
            map.setView(nextCenter, 17);
          }
        }

        (state.labs || []).forEach(function (lab) {
          var isSelected = lab.id === state.selectedLabId;
          var color = !lab.active
            ? palette.inactiveLabFill
            : isSelected
              ? palette.selectedLabFill
              : palette.activeLabFill;
          var strokeColor = !lab.active
            ? palette.inactiveRadiusStroke
            : isSelected
              ? palette.selectedRadiusStroke
              : palette.activeRadiusStroke;
          var fillOpacity = !lab.active ? 0.14 : isSelected ? 0.16 : 0.12;

          L.circle([lab.latitude, lab.longitude], {
            radius: lab.radiusMeters,
            color: strokeColor,
            weight: isSelected ? 2.5 : 1.5,
            fillColor: color,
            fillOpacity: fillOpacity
          }).addTo(labLayer);

          var sizeW = isSelected ? 40 : 34;
          var sizeH = isSelected ? 24 : 20;
          var pinClass = isSelected ? 'lab-pin lab-pin-selected' : 'lab-pin';
          var icon = L.divIcon({
            className: '',
            iconSize: [sizeW, sizeH],
            iconAnchor: [sizeW / 2, sizeH / 2],
            html: '<div class="' + pinClass + '" style="width:' + sizeW + 'px;height:' + sizeH + 'px;background:' + color + ';">LAB</div>'
          });

          var marker = L.marker([lab.latitude, lab.longitude], {
            icon: icon,
            zIndexOffset: isSelected ? 200 : 100
          }).addTo(labLayer);

          var statusLabel = lab.active ? 'Aktif' : 'Nonaktif';
          marker.bindTooltip(
            escapeHtml(lab.name) + ' · ' + statusLabel + ' (Radius ' + lab.radiusMeters + ' m)',
            { direction: 'top' }
          );
          marker.on('click', function () {
            emitSelectLab(lab.id);
          });
        });

        if (state.userLocation) {
          var pos = [state.userLocation.latitude, state.userLocation.longitude];
          var accText = typeof state.userLocation.accuracy === 'number' && isFinite(state.userLocation.accuracy)
            ? ' (±' + Math.round(state.userLocation.accuracy) + ' m)'
            : '';
          var deviceTooltip = 'Lokasi Perangkat Anda' + accText;
          if (!deviceMarker) {
            var devIcon = L.divIcon({
              className: '',
              iconSize: [28, 28],
              iconAnchor: [14, 14],
              html: '<div class="device-halo"><div class="device-core"></div></div>'
            });
            deviceMarker = L.marker(pos, { icon: devIcon, zIndexOffset: 300 })
              .bindTooltip(deviceTooltip, { direction: 'top' })
              .addTo(map);
          } else {
            deviceMarker.setLatLng(pos);
            deviceMarker.setTooltipContent(deviceTooltip);
          }
        } else if (deviceMarker) {
          map.removeLayer(deviceMarker);
          deviceMarker = null;
        }
      }

      window.__updateMapState = renderState;
      window.__focusMap = function (lat, lon) {
        if (typeof lat === 'number' && typeof lon === 'number' && isFinite(lat) && isFinite(lon)) {
          map.flyTo([lat, lon], 17, { duration: 0.45 });
        }
      };

      renderState(state);
      postToNative({ type: 'map_ready' });
    })();
  </script>
</body>
</html>`;
}

/**
 * Menghasilkan skrip `injectJavaScript` untuk memperbarui marker lab, radius, dan lokasi
 * perangkat secara dinamis tanpa memuat ulang WebView.
 */
export function buildMapStateUpdateScript(payload: MapWebViewStatePayload): string {
  const payloadJson = safeJsonForScript(payload);
  return `(function(){if(typeof window.__updateMapState==='function'){window.__updateMapState(${payloadJson});}})();true;`;
}

/**
 * Menghasilkan skrip `injectJavaScript` untuk menggerakkan kamera peta (`map.flyTo`).
 */
export function buildMapFocusScript(latitude: number, longitude: number): string {
  return `(function(){if(typeof window.__focusMap==='function'){window.__focusMap(${Number(latitude)},${Number(longitude)});}})();true;`;
}

/** Mem-parsing payload JSON pesan `onMessage` dari WebView secara aman. */
export function parseMapWebViewMessage(rawData: unknown): MapWebViewIncomingMessage | null {
  if (typeof rawData !== 'string' || !rawData.trim()) {
    return null;
  }
  try {
    const parsed = JSON.parse(rawData) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }
    if (parsed.type === 'select_lab' && typeof parsed.labId === 'string' && parsed.labId.trim()) {
      return { type: 'select_lab', labId: parsed.labId };
    }
    if (parsed.type === 'map_ready') {
      return { type: 'map_ready' };
    }
    if (parsed.type === 'map_error') {
      return {
        type: 'map_error',
        message:
          typeof parsed.message === 'string' && parsed.message.trim()
            ? parsed.message.trim()
            : 'Peta OpenStreetMap belum dapat dimuat (kemungkinan perangkat sedang offline).',
      };
    }
    return null;
  } catch {
    return null;
  }
}

type BoundaryState = { hasError: boolean };

class MapErrorBoundary extends React.Component<
  { children: React.ReactNode },
  BoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): BoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.fallbackBox} accessibilityRole="alert">
          <Text style={styles.fallbackTitle}>⚠ Peta Gagal Dimuat</Text>
          <Text style={styles.fallbackText}>
            Komponen peta tidak dapat dirender pada perangkat/build ini. Anda tetap dapat memilih
            laboratorium dari daftar di bawah untuk melihat detail dan aktivitas realtime.
          </Text>
        </View>
      );
    }
    return this.props.children;
  }
}

export function MapsCanvas({
  labs,
  selectedLabId,
  userLocation,
  onSelectLab,
  focusTarget,
}: MapsCanvasProps) {
  const webViewRef = useRef<WebView | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const configuredLabs = useMemo<SerializedLab[]>(
    () =>
      labs
        .filter((lab) => isLabLocationConfigured(lab))
        .map((lab) => ({
          id: lab.id,
          name: lab.name,
          latitude: lab.latitude,
          longitude: lab.longitude,
          radiusMeters: lab.radiusMeters,
          active: lab.active,
        })),
    [labs],
  );
  const unconfiguredCount = labs.length - configuredLabs.length;
  const hasOtherActiveLabs = useMemo(
    () => configuredLabs.some((lab) => lab.id !== selectedLabId && lab.active),
    [configuredLabs, selectedLabId],
  );
  const hasInactiveLabs = useMemo(
    () => configuredLabs.some((lab) => !lab.active),
    [configuredLabs],
  );

  const validUserLocation = useMemo(
    () =>
      userLocation && isValidCoordinatePair(userLocation.latitude, userLocation.longitude)
        ? {
            latitude: userLocation.latitude,
            longitude: userLocation.longitude,
            accuracy: userLocation.accuracy,
          }
        : null,
    [userLocation],
  );

  const [initialHtml, setInitialHtml] = useState(() =>
    buildLeafletMapHtml({
      labs: configuredLabs,
      selectedLabId,
      userLocation: validUserLocation,
    }),
  );

  const webViewSource = useMemo(
    () => ({ html: initialHtml, baseUrl: MAP_BASE_URL }),
    [initialHtml],
  );

  useEffect(() => {
    if (!mapReady || loadError || !webViewRef.current) {
      return;
    }
    webViewRef.current.injectJavaScript(
      buildMapStateUpdateScript({
        labs: configuredLabs,
        selectedLabId,
        userLocation: validUserLocation,
      }),
    );
  }, [mapReady, loadError, configuredLabs, selectedLabId, validUserLocation]);

  useEffect(() => {
    if (!mapReady || loadError || !focusTarget || !webViewRef.current) {
      return;
    }
    if (!isValidCoordinatePair(focusTarget.latitude, focusTarget.longitude)) {
      return;
    }
    webViewRef.current.injectJavaScript(
      buildMapFocusScript(focusTarget.latitude, focusTarget.longitude),
    );
  }, [mapReady, loadError, focusTarget]);

  function handleMessage(event: WebViewMessageEvent) {
    const parsed = parseMapWebViewMessage(event?.nativeEvent?.data);
    if (!parsed) {
      return;
    }
    if (parsed.type === 'select_lab') {
      onSelectLab(parsed.labId);
    } else if (parsed.type === 'map_ready') {
      setLoadError(null);
      setMapReady(true);
    } else if (parsed.type === 'map_error') {
      setMapReady(false);
      setLoadError(parsed.message);
    }
  }

  function handleRetryLoad() {
    setInitialHtml(
      buildLeafletMapHtml({
        labs: configuredLabs,
        selectedLabId,
        userLocation: validUserLocation,
      }),
    );
    setLoadError(null);
    setMapReady(false);
    setReloadNonce((n) => n + 1);
  }

  return (
    <MapErrorBoundary>
      <View style={styles.wrapper}>
        {loadError ? (
          <View style={styles.fallbackBox} accessibilityRole="alert">
            <Text style={styles.fallbackTitle}>⚠ Peta Gagal Dimuat</Text>
            <Text style={styles.fallbackText}>{loadError}</Text>
            <Text style={styles.fallbackHint}>
              Anda tetap dapat memilih laboratorium dari daftar di bawah untuk melihat jarak,
              status radius, dan aktivitas praktikum realtime.
            </Text>
            <Pressable
              accessibilityRole="button"
              style={styles.retryButton}
              onPress={handleRetryLoad}
            >
              <Text style={styles.retryButtonText}>Muat Ulang Peta</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.mapFrame}>
            <WebView
              key={reloadNonce}
              ref={webViewRef}
              source={webViewSource}
              style={styles.map}
              originWhitelist={['*']}
              javaScriptEnabled
              domStorageEnabled
              nestedScrollEnabled
              scrollEnabled={false}
              bounces={false}
              overScrollMode="never"
              showsHorizontalScrollIndicator={false}
              showsVerticalScrollIndicator={false}
              setBuiltInZoomControls={false}
              setDisplayZoomControls={false}
              mixedContentMode="compatibility"
              applicationNameForUserAgent="PresensiPraktikum/1.0"
              onLoad={() => setMapReady(true)}
              onMessage={handleMessage}
              onShouldStartLoadWithRequest={(req) =>
                req.url === 'about:blank' || req.url.startsWith(MAP_BASE_URL)
              }
              onError={() => {
                setMapReady(false);
                setLoadError(
                  'Peta OpenStreetMap gagal dimuat (kemungkinan perangkat sedang offline atau koneksi terputus).',
                );
              }}
              onHttpError={(event) => {
                const statusCode = event?.nativeEvent?.statusCode ?? 0;
                const url = event?.nativeEvent?.url ?? '';
                if (statusCode < 400 || url.endsWith('/favicon.ico')) {
                  return;
                }
                setMapReady(false);
                setLoadError(
                  `Peta OpenStreetMap mengembalikan kesalahan jaringan (HTTP ${statusCode}).`,
                );
              }}
            />

            {!mapReady && (
              <View style={styles.loadingOverlay}>
                <ActivityIndicator size="small" color={Palette.navy} />
                <Text style={styles.loadingText}>Memuat peta interaktif...</Text>
              </View>
            )}
          </View>
        )}

        {/* Legenda visual pembeda lokasi perangkat, penanda lab, dan radius */}
        <View style={styles.legendBar} accessibilityLabel="Keterangan simbol peta">
          <View style={styles.legendItem}>
            <View style={styles.legendDeviceDot} />
            <Text style={styles.legendText}>Lokasi perangkat</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendLabSquare, { backgroundColor: MAP_MARKER_PALETTE.selectedLabFill }]} />
            <Text style={styles.legendText}>Lab terpilih</Text>
          </View>
          {hasOtherActiveLabs && (
            <View style={styles.legendItem}>
              <View style={[styles.legendLabSquare, { backgroundColor: MAP_MARKER_PALETTE.activeLabFill }]} />
              <Text style={styles.legendText}>Lab aktif lain</Text>
            </View>
          )}
          {hasInactiveLabs && (
            <View style={styles.legendItem}>
              <View style={[styles.legendLabSquare, { backgroundColor: MAP_MARKER_PALETTE.inactiveLabFill }]} />
              <Text style={styles.legendText}>Lab nonaktif</Text>
            </View>
          )}
          <View style={styles.legendItem}>
            <View style={styles.legendRadiusRing} />
            <Text style={styles.legendText}>Radius presensi</Text>
          </View>
        </View>

        {unconfiguredCount > 0 && (
          <Text style={styles.unconfiguredNote}>
            Info: {unconfiguredCount} laboratorium belum memiliki koordinat/radius dari Aslab sehingga
            tidak ditampilkan di peta.
          </Text>
        )}
      </View>
    </MapErrorBoundary>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 8,
  },
  mapFrame: {
    height: 300,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Derived.borderTint,
    backgroundColor: Derived.navyTint,
  },
  map: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: Derived.surfaceAlt,
  },
  legendBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    backgroundColor: Palette.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Derived.navyTint,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDeviceDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: MAP_MARKER_PALETTE.deviceFill,
    borderWidth: 2,
    borderColor: Derived.skyBorder,
  },
  legendLabSquare: {
    width: 11,
    height: 11,
    borderRadius: 3,
  },
  legendRadiusRing: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: MAP_MARKER_PALETTE.selectedLabFill,
    backgroundColor: MAP_MARKER_PALETTE.selectedRadiusFill,
  },
  legendText: {
    fontSize: 12,
    color: Palette.navy,
    fontWeight: '600',
  },
  unconfiguredNote: {
    fontSize: 12,
    color: Palette.navy,
    backgroundColor: Derived.yellowTint,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    lineHeight: 17,
  },
  loadingOverlay: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  loadingText: {
    fontSize: 12,
    fontWeight: '600',
    color: Palette.navy,
  },
  fallbackBox: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Derived.orangeBorder,
    backgroundColor: Derived.orangeTint,
    padding: 16,
    gap: 8,
  },
  fallbackTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Palette.navy,
  },
  fallbackText: {
    fontSize: 13,
    color: Palette.navy,
    lineHeight: 19,
  },
  fallbackHint: {
    fontSize: 12,
    color: Derived.inkSecondary,
    lineHeight: 18,
  },
  retryButton: {
    alignSelf: 'flex-start',
    marginTop: 4,
    backgroundColor: Palette.navy,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
    minHeight: 44,
    justifyContent: 'center',
  },
  retryButtonText: {
    color: Palette.white,
    fontSize: 13,
    fontWeight: '700',
  },
});
