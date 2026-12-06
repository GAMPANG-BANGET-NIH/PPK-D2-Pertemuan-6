/**
 * Kanvas Maps Fallback Web — Sprint 3 & 4, SRS-04 (Moses).
 *
 * `react-native-maps` adalah modul native Android/iOS. Pada target Web, file
 * platform `.web.tsx` ini menjaga bundel Expo Web tetap bersih tanpa crash
 * sambil menampilkan legenda simbol, posisi perangkat, daftar marker lab
 * interaktif, jarak, serta status apakah perangkat berada di dalam radius.
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { calculateHaversineDistanceMeters } from '../services/attendance-verification';
import type { Laboratorium } from '../services/laboratorium';
import {
  formatCoordinates,
  formatDistanceMeters,
  isLabLocationConfigured,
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

export function MapsCanvas({
  labs,
  selectedLabId,
  userLocation,
  onSelectLab,
}: MapsCanvasProps) {
  return (
    <View style={styles.webCard}>
      <Text style={styles.webTitle}>Mode Web — Daftar Penanda Laboratorium</Text>
      <Text style={styles.webSubtitle}>
        Peta native interaktif (penanda lokasi perangkat, penanda lab, dan lingkaran radius) berjalan
        penuh pada perangkat Android/iOS. Di browser, pilih laboratorium di bawah untuk melihat
        jarak dan status radius lokal.
      </Text>

      <View style={styles.legendBar}>
        <View style={styles.legendItem}>
          <View style={styles.legendDeviceDot} />
          <Text style={styles.legendText}>Lokasi perangkat</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={styles.legendLabSquare} />
          <Text style={styles.legendText}>Lab terpilih</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={styles.legendRadiusRing} />
          <Text style={styles.legendText}>Radius presensi</Text>
        </View>
      </View>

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
                          ? '#64748B'
                          : selected
                            ? '#EA580C'
                            : '#15803D',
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
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#DCE5F3',
    backgroundColor: '#F8FAFF',
    padding: 14,
    gap: 10,
  },
  webTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#122441',
  },
  webSubtitle: {
    fontSize: 12,
    color: '#465D7B',
    lineHeight: 18,
  },
  legendBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#DCE5F3',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDeviceDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#2563EB',
    borderWidth: 2,
    borderColor: '#BFDBFE',
  },
  legendLabSquare: {
    width: 10,
    height: 10,
    borderRadius: 3,
    backgroundColor: '#EA580C',
  },
  legendRadiusRing: {
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#EA580C',
    backgroundColor: 'rgba(234, 88, 12, 0.16)',
  },
  legendText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  userBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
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
    color: '#122441',
  },
  userCoords: {
    fontSize: 12,
    color: '#334155',
  },
  emptyText: {
    fontSize: 13,
    color: '#475569',
  },
  pinList: {
    gap: 8,
  },
  pinItem: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 10,
    gap: 4,
  },
  pinItemSelected: {
    borderColor: '#EA580C',
    borderWidth: 2,
    backgroundColor: '#FFF7ED',
  },
  pinHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pinBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  pinBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  pinName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    flex: 1,
  },
  pinMeta: {
    fontSize: 12,
    color: '#475569',
  },
  statusInside: {
    fontSize: 12,
    fontWeight: '700',
    color: '#166534',
  },
  statusOutside: {
    fontSize: 12,
    fontWeight: '700',
    color: '#991B1B',
  },
  statusWarn: {
    fontSize: 12,
    fontWeight: '700',
    color: '#92400E',
  },
  statusMuted: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
});
