import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp } from 'firebase/app';
import * as FirebaseAuth from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions } from 'firebase/functions';
import { Platform } from 'react-native';

const useEmulator = process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATOR === 'true';
const emulatorProjectId = process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_PROJECT_ID?.trim() ?? '';

const config = useEmulator
  ? {
      apiKey: 'demo-api-key',
      authDomain: `${emulatorProjectId}.firebaseapp.com`,
      projectId: emulatorProjectId,
      storageBucket: `${emulatorProjectId}.appspot.com`,
      messagingSenderId: '000000000000',
      appId: '1:000000000000:web:demo',
    }
  : {
      apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
      authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
      projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
      storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
      appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
    };

export const firebaseConfigurationMessage = 'Konfigurasi Firebase belum lengkap. Isi .env.local lalu mulai ulang aplikasi.';
if (useEmulator ? !emulatorProjectId : Object.values(config).some((value) => !value?.trim())) {
  throw new Error(firebaseConfigurationMessage);
}

export function isFirebaseEmulatorEnabled(): boolean {
  return useEmulator;
}

export function getFirebaseEmulatorHost(): string {
  const configured = process.env.EXPO_PUBLIC_FIREBASE_EMULATOR_HOST?.trim();
  if (configured) return configured;
  return Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1';
}

export const app = getApps().length ? getApp() : initializeApp(config);
function initializePersistentAuth() {
  // Firebase 12 exposes this in its React Native runtime, but not its public types.
  const nativeAuth = FirebaseAuth as typeof FirebaseAuth & {
    getReactNativePersistence(storage: typeof AsyncStorage): FirebaseAuth.Persistence;
  };
  try {
    return FirebaseAuth.initializeAuth(app, {
      persistence: Platform.OS === 'web'
        ? FirebaseAuth.browserLocalPersistence
        : nativeAuth.getReactNativePersistence(AsyncStorage),
    });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'auth/already-initialized') {
      return FirebaseAuth.getAuth(app);
    }
    throw error;
  }
}
export const auth = initializePersistentAuth();
export const db = getFirestore(app);
export const functions = getFunctions(
  app,
  process.env.EXPO_PUBLIC_FIREBASE_FUNCTIONS_REGION || 'asia-southeast2',
);

const globalEmulatorState = globalThis as typeof globalThis & {
  __FIREBASE_EMULATORS_CONNECTED__?: boolean;
};

if (useEmulator && !globalEmulatorState.__FIREBASE_EMULATORS_CONNECTED__) {
  const emulatorHost = getFirebaseEmulatorHost();
  FirebaseAuth.connectAuthEmulator(auth, `http://${emulatorHost}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, emulatorHost, 8080);
  connectFunctionsEmulator(functions, emulatorHost, 5001);
  globalEmulatorState.__FIREBASE_EMULATORS_CONNECTED__ = true;
}
