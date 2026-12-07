/**
 * Kanvas Maps Web (Leaflet + OpenStreetMap via iframe) — SRS-F14 (Moses).
 *
 * Merender peta geografis interaktif Leaflet + OpenStreetMap di browser
 * tanpa API key berbayar, lengkap dengan:
 * - Marker lokasi perangkat (Sky #34B7F1 dengan halo) diperbarui dinamis via postMessage
 * - Marker laboratorium dari Firestore (Orange #FF4F20 terpilih, Navy #1D2A6F aktif lain, #A5AAC5 nonaktif)
 * - Lingkaran radius presensi (`L.circle`) sesuai `lab.radiusMeters`
 * - Interaksi klik marker 2 arah (`postMessage({ type: 'select_lab', labId })`)
 * - Fokus kamera (`map.flyTo`) saat tombol "Pusatkan ke Posisi Saya" / "Pusatkan ke Lab" ditekan
 * - Legenda visual & daftar penanda interaktif sebagai fallback non-blocking saat offline.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Derived, Palette } from '../constants/design';
import { calculateHaversineDistanceMeters } from '../services/attendance-verification';
import type { Laboratorium } from '../services/laboratorium';
import {
  formatCoordinates,
  formatDistanceMeters,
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

export const WEB_MAP_PALETTE = {
  deviceFill: Palette.sky,
  deviceHalo: 'rgba(52, 183, 241, 0.25)',
  selectedLabFill: Palette.orange,
  selectedRadiusFill: 'rgba(255, 79, 32, 0.16)',
  activeLabFill: Palette.navy,
  activeRadiusFill: 'rgba(29, 42, 111, 0.12)',
  inactiveLabFill: Derived.inkDisabled,
  inactiveRadiusFill: 'rgba(165, 170, 197, 0.16)',
} as const;

type SerializedLab = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  active: boolean;
};

type MapStatePayload = {
  labs: SerializedLab[];
  selectedLabId: string | null;
  userLocation: { latitude: number; longitude: number; accuracy: number } | null;
};

function safeJsonForHtml(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/**
 * Menghasilkan dokumen HTML Leaflet + OpenStreetMap mandiri.
 * Mengirimkan `Referrer-Policy: strict-origin-when-cross-origin` agar
 * tile server OpenStreetMap menerima header `Referer` sesuai Tile Usage Policy.
 */
export function buildLeafletMapHtml(initialState: MapStatePayload): string {
  const initialJson = safeJsonForHtml(initialState);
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
    .device-halo { width: 26px; height: 26px; border-radius: 999px; background: rgba(52, 183, 241, 0.28); display: flex; align-items: center; justify-content: center; }
    .device-core { width: 13px; height: 13px; border-radius: 999px; background: ${WEB_MAP_PALETTE.deviceFill}; border: 2.5px solid ${Palette.white}; box-shadow: 0 1px 4px rgba(29, 42, 111, 0.35); }
  </style>
</head>
<body>
  <div id="map"></div>
  <div id="fallback" class="fallback">
    <strong>Peta OpenStreetMap belum dapat dimuat (kemungkinan offline).</strong><br />
    Pilih laboratorium pada daftar di bawah untuk tetap melihat jarak, radius, dan aktivitas.
  </div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    (function () {
      var fallbackEl = document.getElementById('fallback');
      var mapEl = document.getElementById('map');

      function escapeHtml(text) {
        return String(text == null ? '' : text)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }

      function emitToParent(msg) {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify(msg));
        } else if (window.parent && window.parent !== window) {
          window.parent.postMessage(msg, '*');
        }
      }

      if (typeof L === 'undefined') {
        mapEl.style.display = 'none';
        fallbackEl.style.display = 'block';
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
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
        referrerPolicy: 'strict-origin-when-cross-origin'
      }).addTo(map);

      var labLayer = L.layerGroup().addTo(map);
      var deviceMarker = null;

      function emitSelectLab(labId) {
        emitToParent({ type: 'select_lab', labId: labId });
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
          var color = !lab.active ? '${WEB_MAP_PALETTE.inactiveLabFill}' : isSelected ? '${WEB_MAP_PALETTE.selectedLabFill}' : '${WEB_MAP_PALETTE.activeLabFill}';
          var fillOpacity = !lab.active ? 0.14 : isSelected ? 0.18 : 0.12;

          L.circle([lab.latitude, lab.longitude], {
            radius: lab.radiusMeters,
            color: color,
            weight: isSelected ? 2.5 : 1.5,
            fillColor: color,
            fillOpacity: fillOpacity
          }).addTo(labLayer);

          var sizeW = isSelected ? 40 : 34;
          var sizeH = isSelected ? 24 : 20;
          var icon = L.divIcon({
            className: '',
            iconSize: [sizeW, sizeH],
            iconAnchor: [sizeW / 2, sizeH / 2],
            html: '<div class="lab-pin" style="width:' + sizeW + 'px;height:' + sizeH + 'px;background:' + color + ';">LAB</div>'
          });

          var marker = L.marker([lab.latitude, lab.longitude], {
            icon: icon,
            zIndexOffset: isSelected ? 200 : 100
          }).addTo(labLayer);

          marker.bindTooltip(escapeHtml(lab.name) + ' (Radius ' + lab.radiusMeters + ' m)', { direction: 'top' });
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
              iconSize: [26, 26],
              iconAnchor: [13, 13],
              html: '<div class="device-halo"><div class="device-core"></div></div>'
            });
            deviceMarker = L.marker(pos, { icon: devIcon, zIndexOffset: 300 })
              .bindTooltip(deviceTooltip)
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

      window.addEventListener('message', function (event) {
        var data = event.data;
        if (typeof data === 'string') {
          try { data = JSON.parse(data); } catch (e) { return; }
        }
        if (!data || typeof data !== 'object') return;
        if (data.type === 'update_state') {
          renderState(data.payload);
        } else if (data.type === 'focus') {
          window.__focusMap(data.latitude, data.longitude);
        }
      });

      renderState(state);
      emitToParent({ type: 'map_ready' });
    })();
  </script>
</body>
</html>`;
}

type IframeHandle = {
  contentWindow?: { postMessage: (message: unknown, targetOrigin: string) => void } | null;
};

export function MapsCanvas({
  labs,
  selectedLabId,
  userLocation,
  onSelectLab,
  focusTarget,
}: MapsCanvasProps) {
  const iframeRef = useRef<IframeHandle | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const onSelectLabRef = useRef(onSelectLab);
  useEffect(() => {
    onSelectLabRef.current = onSelectLab;
  }, [onSelectLab]);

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

  const [initialHtml] = useState(() =>
    buildLeafletMapHtml({
      labs: configuredLabs,
      selectedLabId,
      userLocation: validUserLocation,
    }),
  );

  useEffect(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win || !mapReady) return;
    win.postMessage(
      {
        type: 'update_state',
        payload: {
          labs: configuredLabs,
          selectedLabId,
          userLocation: validUserLocation,
        },
      },
      '*',
    );
  }, [mapReady, configuredLabs, selectedLabId, validUserLocation]);

  useEffect(() => {
    if (!mapReady || !focusTarget || !isValidCoordinatePair(focusTarget.latitude, focusTarget.longitude)) {
      return;
    }
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(
      {
        type: 'focus',
        latitude: focusTarget.latitude,
        longitude: focusTarget.longitude,
      },
      '*',
    );
  }, [mapReady, focusTarget]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
      return;
    }
    const handleMessage = (event: MessageEvent) => {
      if (iframeRef.current?.contentWindow && event.source !== iframeRef.current.contentWindow) {
        return;
      }
      const data = event.data as { type?: unknown; labId?: unknown } | null;
      if (data && data.type === 'select_lab' && typeof data.labId === 'string') {
        onSelectLabRef.current(data.labId);
      } else if (data && data.type === 'map_ready') {
        setMapReady(true);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
    };
  }, []);

  return (
    <View style={styles.webCard}>
      <View style={styles.mapFrame}>
        {React.createElement('iframe', {
          ref: iframeRef,
          title: 'Peta Laboratorium OpenStreetMap',
          srcDoc: initialHtml,
          referrerPolicy: 'strict-origin-when-cross-origin',
          onLoad: () => setMapReady(true),
          style: {
            width: '100%',
            height: 300,
            border: 0,
            display: 'block',
          },
        })}
      </View>

      <View style={styles.legendBar} accessibilityLabel="Keterangan simbol peta">
        <View style={styles.legendItem}>
          <View style={styles.legendDeviceDot} />
          <Text style={styles.legendText}>Lokasi perangkat</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendLabSquare, { backgroundColor: WEB_MAP_PALETTE.selectedLabFill }]} />
          <Text style={styles.legendText}>Lab terpilih</Text>
        </View>
        {hasOtherActiveLabs && (
          <View style={styles.legendItem}>
            <View style={[styles.legendLabSquare, { backgroundColor: WEB_MAP_PALETTE.activeLabFill }]} />
            <Text style={styles.legendText}>Lab aktif lain</Text>
          </View>
        )}
        {hasInactiveLabs && (
          <View style={styles.legendItem}>
            <View style={[styles.legendLabSquare, { backgroundColor: WEB_MAP_PALETTE.inactiveLabFill }]} />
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

      <View style={styles.userBox}>
        <View style={styles.userRow}>
          <View style={styles.legendDeviceDot} />
          <Text style={styles.userLabel}>Posisi Perangkat</Text>
        </View>
        <Text style={styles.userCoords}>
          {userLocation
            ? `${formatCoordinates(userLocation.latitude, userLocation.longitude)} · Akurasi ±${Math.round(userLocation.accuracy)} m`
            : 'Lokasi perangkat belum tersedia'}
        </Text>
      </View>

      {labs.length === 0 ? (
        <Text style={styles.emptyText}>Belum ada marker laboratorium yang tersedia.</Text>
      ) : (
        <View style={styles.pinList}>
          {labs.map((lab) => {
            const selected = lab.id === selectedLabId;
            const configured = isLabLocationConfigured(lab);
            const distance =
              userLocation && configured
                ? calculateHaversineDistanceMeters(
                    userLocation.latitude,
                    userLocation.longitude,
                    lab.latitude,
                    lab.longitude,
                  )
                : null;
            const withinRadius = distance !== null && lab.active && distance <= lab.radiusMeters;

            return (
              <Pressable
                key={lab.id}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={[styles.pinItem, selected && styles.pinItemSelected]}
                onPress={() => onSelectLab(lab.id)}
              >
                <View style={styles.pinHeader}>
                  <View
                    style={[
                      styles.pinBadge,
                      {
                        backgroundColor: !lab.active
                          ? WEB_MAP_PALETTE.inactiveLabFill
                          : selected
                            ? WEB_MAP_PALETTE.selectedLabFill
                            : WEB_MAP_PALETTE.activeLabFill,
                      },
                    ]}
                  >
                    <Text style={styles.pinBadgeText}>LAB</Text>
                  </View>
                  <Text style={styles.pinName}>
                    {lab.name} ({lab.active ? 'Aktif' : 'Nonaktif'})
                  </Text>
                </View>

                <Text style={styles.pinMeta}>
                  {configured
                    ? `Koordinat: ${formatCoordinates(lab.latitude, lab.longitude)} · Radius: ${lab.radiusMeters} m`
                    : 'Koordinat dan radius belum diatur Aslab'}
                </Text>

                {!configured ? (
                  <Text style={styles.statusWarn}>⚠ Radius belum diatur</Text>
                ) : !lab.active ? (
                  <Text style={styles.statusMuted}>■ Laboratorium nonaktif</Text>
                ) : distance === null ? (
                  <Text style={styles.statusMuted}>○ Menunggu lokasi perangkat</Text>
                ) : (
                  <Text style={withinRadius ? styles.statusInside : styles.statusOutside}>
                    {withinRadius
                      ? `✓ Di dalam radius · Jarak ${formatDistanceMeters(distance)}`
                      : `✕ Di luar radius · Jarak ${formatDistanceMeters(distance)} (batas ${lab.radiusMeters} m)`}
                  </Text>
                )}
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  webCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Derived.navyTint,
    backgroundColor: Palette.white,
    padding: 12,
    gap: 10,
  },
  mapFrame: {
    height: 300,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Derived.borderTint,
    backgroundColor: Derived.surfaceAlt,
  },
  legendBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    backgroundColor: Derived.surfaceAlt,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Derived.navyTint,
    paddingHorizontal: 10,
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
    backgroundColor: WEB_MAP_PALETTE.deviceFill,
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
    borderColor: WEB_MAP_PALETTE.selectedLabFill,
    backgroundColor: WEB_MAP_PALETTE.selectedRadiusFill,
  },
  legendText: {
    fontSize: 12,
    fontWeight: '600',
    color: Palette.navy,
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
  userBox: {
    backgroundColor: Derived.skyTint,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Derived.skyBorder,
    padding: 10,
    gap: 3,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  userLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Palette.navy,
  },
  userCoords: {
    fontSize: 12,
    color: Derived.inkSecondary,
  },
  emptyText: {
    fontSize: 13,
    color: Derived.inkSecondary,
  },
  pinList: {
    gap: 8,
  },
  pinItem: {
    backgroundColor: Palette.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Derived.navyTint,
    padding: 10,
    gap: 4,
  },
  pinItemSelected: {
    borderColor: Palette.orange,
    borderWidth: 2,
    backgroundColor: Derived.orangeTint,
  },
  pinHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pinBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  pinBadgeText: {
    color: Palette.white,
    fontSize: 10,
    fontWeight: '800',
  },
  pinName: {
    fontSize: 14,
    fontWeight: '700',
    color: Palette.navy,
    flex: 1,
    minWidth: 0,
  },
  pinMeta: {
    fontSize: 12,
    color: Derived.inkSecondary,
  },
  statusInside: {
    fontSize: 12,
    fontWeight: '700',
    color: Derived.orangeDark,
  },
  statusOutside: {
    fontSize: 12,
    fontWeight: '700',
    color: Palette.navy,
  },
  statusWarn: {
    fontSize: 12,
    fontWeight: '700',
    color: Palette.navy,
  },
  statusMuted: {
    fontSize: 12,
    fontWeight: '600',
    color: Derived.inkSecondary,
  },
});
