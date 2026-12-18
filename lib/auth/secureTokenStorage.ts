import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import {
  createAsyncDeleteSecretStore,
  setDefaultSecretStore,
  type SecretStoreLike,
} from "./sessionStore";

const isNative = Platform.OS === "ios" || Platform.OS === "android";

type WebSessionStorageLike = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
};

function createWebSessionTokenStore(): SecretStoreLike | null {
  if (Platform.OS !== "web") return null;
  const sessionStore = (globalThis as { sessionStorage?: WebSessionStorageLike }).sessionStorage;
  if (!sessionStore) return null;
  return {
    getItem: (key) => {
      try {
        return sessionStore.getItem(key);
      } catch {
        return null;
      }
    },
    setItem: (key, value) => {
      sessionStore.setItem(key, value);
    },
    deleteItem: (key) => {
      try {
        sessionStore.removeItem(key);
      } catch {
        // Ignore storage errors on sign-out.
      }
    },
  };
}

/**
 * Synchronous Keychain / EncryptedSharedPreferences wrapper via `expo-secure-store`
 * on native iOS & Android (race-guarded against async `deleteItemAsync`), or
 * `sessionStorage` on web so Bearer tokens are never kept in persistent `localStorage`.
 */
export const secureTokenStore: SecretStoreLike | null = isNative
  ? createAsyncDeleteSecretStore({
      getItem: (key: string) => SecureStore.getItem(key),
      setItem: (key: string, value: string) => {
        SecureStore.setItem(key, value);
      },
      deleteItemAsync: (key: string) => SecureStore.deleteItemAsync(key),
    })
  : createWebSessionTokenStore();

setDefaultSecretStore(secureTokenStore);
