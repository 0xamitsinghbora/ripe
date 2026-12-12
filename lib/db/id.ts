import * as Crypto from "expo-crypto";

/** Generates a locally-unique identifier (UUID v4) for meals, items, etc. */
export default function generateId(): string {
  return Crypto.randomUUID();
}
