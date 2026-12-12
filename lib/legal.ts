import { Linking } from "react-native";
import { apiConfig } from "@/lib/api/config";

/** Public pages served by the API (server/src/legal.ts), also linked from the store listings. */
export const LEGAL_URLS = {
  privacy: `${apiConfig.baseUrl}/legal/privacy`,
  terms: `${apiConfig.baseUrl}/legal/terms`,
} as const;

export function openLegalPage(page: keyof typeof LEGAL_URLS): void {
  void Linking.openURL(LEGAL_URLS[page]);
}
