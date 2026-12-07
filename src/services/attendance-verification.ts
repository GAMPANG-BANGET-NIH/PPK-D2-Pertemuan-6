import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';

import { db } from '../lib/firebase';
import { AppUser } from '../types';

export interface GeolocationCoords {
  latitude: number;
  longitude: number;
  accuracy: number;
}

export interface GeolocationValidationInput {
  userLat: number;
  userLon: number;
  userAccuracy: number;
  labLat: number;
  labLon: number;
  labRadiusMeters: number;
  maxAccuracyThresholdMeters?: number;
}

export interface GeolocationValidationResult {
  valid: boolean;
  distanceMeters: number;
  reason: 'within_radius' | 'outside_radius' | 'accuracy_too_low';
  message: string;
}

export interface RecordAttendanceResult {
  success: boolean;
  distanceMeters: number;
  message: string;
  onTime?: boolean;
  lateMinutes?: number;
}

/**
 * Menghitung jarak antara dua koordinat koordinat bumi menggunakan formula Haversine (dalam meter).
 */
export function calculateHaversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const EARTH_RADIUS_METERS = 6371000;
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c * 10) / 10;
}

/**
 * Memvalidasi apakah posisi pengguna berada di dalam radius laboratorium dan memiliki akurasi GPS yang memadai.
 */
export function validateGeolocation(input: GeolocationValidationInput): GeolocationValidationResult {
  const maxAccuracy = input.maxAccuracyThresholdMeters ?? 500;

  if (input.userAccuracy > maxAccuracy) {
    return {
      valid: false,
      distanceMeters: -1,
      reason: 'accuracy_too_low',
      message: `Akurasi sinyal GPS perangkat Anda (${Math.round(input.userAccuracy)}m) terlalu rendah. Diperlukan akurasi ≤ ${maxAccuracy}m.`,
    };
  }

  const distance = calculateHaversineDistanceMeters(
    input.userLat,
    input.userLon,
    input.labLat,
    input.labLon
  );

  if (distance > input.labRadiusMeters) {
    return {
      valid: false,
      distanceMeters: distance,
      reason: 'outside_radius',
      message: `Anda berada di luar area laboratorium (${Math.round(distance)}m dari lab, batas maksimal ${input.labRadiusMeters}m).`,
    };
  }

  return {
    valid: true,
    distanceMeters: distance,
    reason: 'within_radius',
    message: `Posisi valid (${Math.round(distance)}m dari titik pusat lab).`,
  };
}

/**
 * Mencatat presensi langsung ke `sessions/{id}/attendance/{uid}`.
 * Radius, status sesi, dan keanggotaan kelas ditegakkan Security Rules (level C);
 * `onTime`/`lateMinutes` diisi server lewat Admin SDK.
 * Catatan batas: validasi koordinat di server tidak membuktikan GPS perangkat bebas spoof.
 */
export async function verifyAndRecordAttendance(
  user: AppUser,
  sessionId: string,
  userLocation: GeolocationCoords
): Promise<RecordAttendanceResult> {
  if (user.role !== 'praktikan') {
    throw new Error('Hanya praktikan yang dapat melakukan presensi.');
  }

  if (!user.classId) {
    throw new Error('Pengguna belum terdaftar di kelas praktikum manapun.');
  }

  const trimmedSessionId = sessionId.trim();
  if (!trimmedSessionId) {
    throw new Error('Sesi praktikum tidak valid.');
  }

  if (!user.uid) {
    throw new Error('Sesi login berakhir. Silakan login ulang.');
  }

  try {
    const [profileSnap, sessionSnap] = await Promise.all([
      getDoc(doc(db, 'users', user.uid)),
      getDoc(doc(db, 'sessions', trimmedSessionId)).catch(() => null),
    ]);

    const profile = profileSnap.data() ?? {};
    const name = typeof profile.name === 'string' ? profile.name.trim() : '';
    const classId = typeof profile.classId === 'string' ? profile.classId.trim() : '';
    if (!name || !classId) {
      throw new Error('Profil akun belum lengkap. Hubungi Aslab.');
    }

    // Pratinjau jarak lokal supaya pesan penolakan ramah; penentu tetap Security Rules.
    const labId = typeof sessionSnap?.data()?.labId === 'string' ? (sessionSnap.data()?.labId as string).trim() : '';
    const lab = labId ? (await getDoc(doc(db, 'laboratories', labId)).catch(() => null))?.data() : null;
    const labLat = typeof lab?.latitude === 'number' ? lab.latitude : null;
    const labLon = typeof lab?.longitude === 'number' ? lab.longitude : null;
    const labRadius = typeof lab?.radiusMeters === 'number' ? lab.radiusMeters : null;
    const validation = labLat !== null && labLon !== null && labRadius !== null
      ? validateGeolocation({
          userLat: userLocation.latitude,
          userLon: userLocation.longitude,
          userAccuracy: userLocation.accuracy,
          labLat,
          labLon,
          labRadiusMeters: labRadius,
        })
      : null;
    if (validation && !validation.valid) {
      throw new Error(validation.message);
    }

    await setDoc(doc(db, 'sessions', trimmedSessionId, 'attendance', user.uid), {
      uid: user.uid,
      name,
      classId,
      attendedAt: serverTimestamp(),
      latitude: userLocation.latitude,
      longitude: userLocation.longitude,
      accuracy: userLocation.accuracy,
    });

    return {
      success: true,
      distanceMeters: validation?.distanceMeters ?? 0,
      message: validation?.message ?? 'Presensi tercatat.',
    };
  } catch (error) {
    if (error instanceof Error && !('code' in error)) throw error;
    const code =
      error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
        ? error.code
        : '';
    if (code === 'permission-denied') {
      throw new Error('Presensi ditolak sistem. Pastikan sesi masih dibuka, Anda berada di dalam radius lab, dan belum presensi.');
    }
    if (code === 'unavailable' || code === 'deadline-exceeded') {
      throw new Error('Koneksi ke server bermasalah. Periksa jaringan Anda lalu coba lagi.');
    }
    throw new Error('Gagal mencatat presensi. Silakan coba lagi.');
  }
}
