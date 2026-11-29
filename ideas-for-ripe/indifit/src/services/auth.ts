import { NativeModules } from 'react-native';

export interface AuthUser {
  uid: string;
  getIdToken?: () => Promise<string>;
}

// Detect if native Firebase modules are linked (only in custom dev client / production build)
const hasNativeFirebase = !!(
  NativeModules.RNFBAppModule ||
  NativeModules.RNFBAuthModule
);

let nativeAuthModule: any = null;
if (hasNativeFirebase) {
  try {
    nativeAuthModule = require('@react-native-firebase/auth').default;
  } catch (err) {
    console.log('Native Firebase Auth could not be loaded:', err);
    nativeAuthModule = null;
  }
}

// Persistent fallback session for Expo Go
let fallbackUser: AuthUser | null = null;
const listeners: Array<(user: AuthUser | null) => void> = [];

export async function signInAnonymously(): Promise<AuthUser> {
  if (nativeAuthModule) {
    try {
      const userCredential = await nativeAuthModule().signInAnonymously();
      return userCredential.user;
    } catch (error) {
      console.log('Native Auth error, falling back to simulated session:', error);
    }
  }

  if (!fallbackUser) {
    const randomSuffix = Math.random().toString(36).substring(2, 9);
    fallbackUser = {
      uid: `usr_${Date.now().toString(36)}_${randomSuffix}`,
      getIdToken: async () => `token_${Date.now().toString(36)}`
    };
  }

  listeners.forEach((fn) => fn(fallbackUser));
  return fallbackUser;
}

export function getCurrentUser(): AuthUser | null {
  if (nativeAuthModule) {
    try {
      return nativeAuthModule().currentUser;
    } catch {
      // Fallback
    }
  }
  return fallbackUser;
}

export async function getIdToken(): Promise<string> {
  const user = getCurrentUser();
  if (user) {
    if (typeof user.getIdToken === 'function') {
      return await user.getIdToken();
    }
    return `token_${user.uid}`;
  }

  const anonUser = await signInAnonymously();
  return (anonUser.getIdToken && (await anonUser.getIdToken())) || `token_${anonUser.uid}`;
}

export function onAuthStateChanged(
  listener: (user: AuthUser | null) => void
): () => void {
  if (nativeAuthModule) {
    try {
      return nativeAuthModule().onAuthStateChanged(listener);
    } catch {
      // Fallback
    }
  }

  listeners.push(listener);
  if (fallbackUser) {
    setTimeout(() => listener(fallbackUser), 0);
  }

  return () => {
    const idx = listeners.indexOf(listener);
    if (idx !== -1) listeners.splice(idx, 1);
  };
}
