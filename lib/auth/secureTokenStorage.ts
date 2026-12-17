import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { setDefaultSecretStore, type SecretStoreLike } from "./sessionStore";

const isNative = Platform.OS === "ios" || Platform.OS === "android";

/**
 * Synchronous Keychain / EncryptedSharedPreferences wrapper via `expo-secure-store`
 * on native iOS & Android. Returns `null` on web where SecureStore is unavailable.
 */
export const secureTokenStore: SecretStoreLike | null = isNative
  ? {
      getItem: (key: string): string | null => {
        try {
          return SecureStore.getItem(key);
        } catch {
          return null;
        }
      },
      setItem: (key: string, value: string): void => {
        SecureStore.setItem(key, value);
      },
      deleteItem: (key: string): void => {
        void SecureStore.deleteItemAsync(key).catch(() => undefined);
      },
    }
  : null;

setDefaultSecretStore(secureTokenStore);
