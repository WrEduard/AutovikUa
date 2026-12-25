import {
  configurePlatform,
  createMemoryStorage,
  initFirebase,
} from '@autovikua/core';

/**
 * Replace createMemoryStorage() with react-native-mmkv (synchronous) or a
 * pre-hydrated AsyncStorage wrapper once installed in apps/mobile.
 */
const mobileStorage = createMemoryStorage();

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? '',
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? '',
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ?? '',
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? '',
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? '',
  measurementId: process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID ?? '',
};

const firestoreDatabaseId = process.env.EXPO_PUBLIC_FIREBASE_FIRESTORE_DATABASE_ID || undefined;

if (firebaseConfig.apiKey && firebaseConfig.projectId) {
  initFirebase(firebaseConfig, firestoreDatabaseId);
}

configurePlatform({
  storage: mobileStorage,
  applyTheme: () => {
    // Wire to Expo StatusBar / NativeWind color scheme when added
  },
  signInWithGoogle: async () => {
    // Wire to @react-native-google-signin/google-signin + signInWithCredential
    // or expo-auth-session when configuring native OAuth locally.
    throw new Error('Налаштуйте нативний Google Sign-In у apps/mobile/src/bootstrap.mobile.ts');
  },
  getHostLabel: () => 'mobile',
});
