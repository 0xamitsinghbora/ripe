import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import * as api from "@/lib/api/client";
import { storage } from "@/lib/storage/mmkv";
import { currentAppVersion } from "@/lib/updates/minVersion";

/** Sync bookkeeping, not the user's data. Tokens live in SecureStore and never get here. */
const INTERNAL_KEY = /^(shadow:|outbox$|sync_)/;

/** Everything stored on this device, by storage key; JSON values parsed. */
export function localSnapshot(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of storage.getAllKeys().sort()) {
    if (INTERNAL_KEY.test(key)) continue;
    const text = storage.getString(key);
    if (text !== undefined) {
      try {
        out[key] = JSON.parse(text);
      } catch {
        out[key] = text;
      }
      continue;
    }
    out[key] = storage.getNumber(key) ?? storage.getBoolean(key) ?? null;
  }
  return out;
}

/**
 * Settings > Export my data (data portability, DPDP / GDPR). One JSON file
 * with what's on this device and what the server holds (when reachable),
 * handed to the share sheet so the user can save or send it.
 * Returns false when sharing isn't available on the device.
 */
export async function exportMyData(): Promise<boolean> {
  let server: unknown = null;
  let serverError: string | undefined;
  try {
    server = await api.exportMyData();
  } catch (error) {
    // Offline or never synced: the device copy is still the user's data.
    serverError = error instanceof Error ? error.message : "unavailable";
  }
  const payload = {
    app: "Ripe",
    appVersion: currentAppVersion(),
    exportedAt: new Date().toISOString(),
    device: localSnapshot(),
    server,
    ...(serverError ? { serverError } : {}),
  };

  const file = new File(Paths.cache, `ripe-export-${new Date().toISOString().slice(0, 10)}.json`);
  if (file.exists) file.delete();
  file.create();
  file.write(JSON.stringify(payload, null, 2));
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(file.uri, { mimeType: "application/json", dialogTitle: "Ripe data", UTI: "public.json" });
  return true;
}
