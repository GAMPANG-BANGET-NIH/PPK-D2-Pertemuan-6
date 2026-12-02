import { httpsCallable } from 'firebase/functions';

import { functions } from '../lib/firebase';
import { AppUser } from '../types';
import { getErrorMessage } from '../utils/errors';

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
 * Memanggil backend Cloud Function `recordAttendance` untuk validasi radius,
 * keanggotaan lab, status sesi, timestamp server, dan pencatatan presensi atomik.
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

  const callable = httpsCallable<
    { sessionId: string; latitude: number; longitude: number; accuracy: number },
    RecordAttendanceResult
  >(functions, 'recordAttendance');

  try {
    const response = await callable({
      sessionId: trimmedSessionId,
      latitude: userLocation.latitude,
      longitude: userLocation.longitude,
      accuracy: userLocation.accuracy,
    });
    const data = response.data;
    if (!data?.success) {
      throw new Error(data?.message || 'Gagal mencatat presensi.');
    }
    return data;
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
        ? error.code
        : '';
    if (
      code.startsWith('functions/') &&
      error instanceof Error &&
      error.message.trim().length > 0 &&
      !/internal|deadline-exceeded|unavailable/i.test(code)
    ) {
      throw new Error(error.message);
    }
    throw new Error(getErrorMessage(error));
  }
}
