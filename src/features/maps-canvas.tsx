/**
 * Kanvas Maps Native (Android/iOS) — Sprint 3 & 4, SRS-04 (Moses).
 *
 * Menampilkan `<MapView>` dengan pembeda visual yang tegas antara:
 * 1. Penanda lokasi perangkat (titik bulat biru dengan ring putih),
 * 2. Penanda laboratorium (lencana kotak oranye untuk lab terpilih, hijau
 *    untuk lab aktif lainnya, abu-abu untuk lab nonaktif), dan
 * 3. Lingkaran radius presensi (`<Circle>` — hanya visualisasi area, bukan
 *    mekanisme otorisasi atau bukti presensi berhasil).
 *
 * Dilengkapi legenda ringkas dan Error Boundary agar gagal muat peta tetap
 * menampilkan status yang jelas.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import MapView, { Circle, Marker, type Region } from 'react-native-maps';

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

const FALLBACK_REGION: Region = {
  latitude: -6.2,
  longitude: 106.816666,
  latitudeDelta: 0.015,
  longitudeDelta: 0.015,
};

export const MAP_MARKER_PALETTE = {
  deviceFill: '#34B7F1',
  deviceHalo: 'rgba(52, 183, 241, 0.26)',
  selectedLabFill: '#FF4F20',
  selectedRadiusStroke: 'rgba(255, 79, 32, 0.92)',
  selectedRadiusFill: 'rgba(255, 79, 32, 0.16)',
  activeLabFill: '#1D2A6F',
  activeRadiusStroke: 'rgba(29, 42, 111, 0.78)',
  activeRadiusFill: 'rgba(29, 42, 111, 0.12)',
  inactiveLabFill: '#A5AAC5',
  inactiveRadiusStroke: 'rgba(165, 170, 197, 0.7)',
  inactiveRadiusFill: 'rgba(165, 170, 197, 0.14)',
} as const;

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
        <View style={styles.fallbackBox}>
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
  const mapRef = useRef<MapView | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const configuredLabs = useMemo(
    () => labs.filter((lab) => isLabLocationConfigured(lab)),
    [labs],
  );
  const unconfiguredCount = labs.length - configuredLabs.length;
  const hasOtherActiveLabs = useMemo(
    () => configuredLabs.some((lab) => lab.id !== selectedLabId && lab.active),
    [configuredLabs, selectedLabId],
  );
  const hasValidUserLocation = Boolean(
    userLocation && isValidCoordinatePair(userLocation.latitude, userLocation.longitude),
  );

  const initialRegion = useMemo<Region>(() => {
    const selected = configuredLabs.find((lab) => lab.id === selectedLabId);
    if (selected) {
      return {
        latitude: selected.latitude,
        longitude: selected.longitude,
        latitudeDelta: 0.005,
        longitudeDelta: 0.005,
      };
    }
    const firstActive = configuredLabs.find((lab) => lab.active) ?? configuredLabs[0];
    if (firstActive) {
      return {
        latitude: firstActive.latitude,
        longitude: firstActive.longitude,
        latitudeDelta: 0.008,
        longitudeDelta: 0.008,
      };
    }
    if (userLocation && isValidCoordinatePair(userLocation.latitude, userLocation.longitude)) {
      return {
        latitude: userLocation.latitude,
        longitude: userLocation.longitude,
        latitudeDelta: 0.008,
        longitudeDelta: 0.008,
      };
    }
    return FALLBACK_REGION;
  }, [configuredLabs, selectedLabId, userLocation]);

  useEffect(() => {
    if (!mapReady || !focusTarget || !mapRef.current) {
      return;
    }
    if (!isValidCoordinatePair(focusTarget.latitude, focusTarget.longitude)) {
      return;
    }
    mapRef.current.animateToRegion(
      {
        latitude: focusTarget.latitude,
        longitude: focusTarget.longitude,
        latitudeDelta: 0.004,
        longitudeDelta: 0.004,
      },
      450,
    );
  }, [mapReady, focusTarget]);

  return (
    <MapErrorBoundary>
      <View style={styles.wrapper}>
        <View style={styles.mapFrame}>
          <MapView
            ref={mapRef}
            style={styles.map}
            initialRegion={initialRegion}
            showsUserLocation={false}
            showsMyLocationButton={false}
            showsCompass
            onMapReady={() => setMapReady(true)}
          >
            {hasValidUserLocation && userLocation && (
              <Marker
                identifier="user-current-location"
                coordinate={{
                  latitude: userLocation.latitude,
                  longitude: userLocation.longitude,
                }}
                title="Lokasi Perangkat Anda"
                description={`Akurasi GPS ±${Math.round(userLocation.accuracy)} m`}
                anchor={{ x: 0.5, y: 0.5 }}
                zIndex={3}
                pinColor={MAP_MARKER_PALETTE.deviceFill}
                tracksViewChanges={!mapReady}
              >
                <View style={styles.deviceMarkerHalo} accessible accessibilityLabel="Penanda lokasi perangkat Anda">
                  <View style={styles.deviceMarkerCore} />
                </View>
              </Marker>
            )}

            {configuredLabs.map((lab) => {
              const isSelected = lab.id === selectedLabId;
              const markerBg = !lab.active
                ? MAP_MARKER_PALETTE.inactiveLabFill
                : isSelected
                  ? MAP_MARKER_PALETTE.selectedLabFill
                  : MAP_MARKER_PALETTE.activeLabFill;
              const strokeColor = !lab.active
                ? MAP_MARKER_PALETTE.inactiveRadiusStroke
                : isSelected
                  ? MAP_MARKER_PALETTE.selectedRadiusStroke
                  : MAP_MARKER_PALETTE.activeRadiusStroke;
              const fillColor = !lab.active
                ? MAP_MARKER_PALETTE.inactiveRadiusFill
                : isSelected
                  ? MAP_MARKER_PALETTE.selectedRadiusFill
                  : MAP_MARKER_PALETTE.activeRadiusFill;

              return (
                <React.Fragment key={lab.id}>
                  <Marker
                    identifier={lab.id}
                    coordinate={{
                      latitude: lab.latitude,
                      longitude: lab.longitude,
                    }}
                    title={lab.name}
                    description={`${lab.active ? 'Aktif' : 'Nonaktif'} · Radius ${lab.radiusMeters} m`}
                    pinColor={markerBg}
                    zIndex={isSelected ? 2 : 1}
                    tracksViewChanges={!mapReady}
                    onPress={() => onSelectLab(lab.id)}
                  >
                    <View
                      style={[
                        styles.labMarkerBadge,
                        { backgroundColor: markerBg },
                        isSelected && styles.labMarkerSelected,
                      ]}
                      accessible
                      accessibilityLabel={`Penanda laboratorium ${lab.name}`}
                    >
                      <Text style={styles.labMarkerText}>LAB</Text>
                    </View>
                  </Marker>
                  <Circle
                    center={{
                      latitude: lab.latitude,
                      longitude: lab.longitude,
                    }}
                    radius={lab.radiusMeters}
                    strokeWidth={isSelected ? 2.5 : 1.5}
                    strokeColor={strokeColor}
                    fillColor={fillColor}
                  />
                </React.Fragment>
              );
            })}
          </MapView>

          {!mapReady && (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="small" color="#1D2A6F" />
              <Text style={styles.loadingText}>Memuat peta interaktif...</Text>
            </View>
          )}
        </View>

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
    borderColor: '#DDE0EE',
    backgroundColor: '#EDEEF3',
  },
  map: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  deviceMarkerHalo: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: MAP_MARKER_PALETTE.deviceHalo,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deviceMarkerCore: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: MAP_MARKER_PALETTE.deviceFill,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
  },
  labMarkerBadge: {
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  labMarkerSelected: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderWidth: 2.5,
  },
  labMarkerText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  legendBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#EDEEF3',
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
    borderColor: '#C2E9FF',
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
    color: '#1D2A6F',
    fontWeight: '600',
  },
  unconfiguredNote: {
    fontSize: 12,
    color: '#1D2A6F',
    backgroundColor: '#FCF3D9',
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
    color: '#1D2A6F',
  },
  fallbackBox: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FFD3C7',
    backgroundColor: '#FFEDE9',
    padding: 16,
    gap: 6,
  },
  fallbackTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1D2A6F',
  },
  fallbackText: {
    fontSize: 13,
    color: '#6A72A0',
    lineHeight: 19,
  },
});
