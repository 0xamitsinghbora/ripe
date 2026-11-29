import { barcodeProductToFood, type BarcodeProduct } from "@/shared/barcode";
import type { Food } from "@/shared/domain";
import * as api from "../api/client";
import { storage } from "../storage/mmkv";

/**
 * Barcode lookups. The server resolves products (and caches them for every
 * user); this device keeps its own recent scans so they can be re-logged
 * offline in one tap.
 */

export type OpenFoodFactsProduct = BarcodeProduct;

const CACHE_PREFIX = "off_product_";
const RECENT_KEY = "off_cached_barcodes_index";
const MAX_RECENT = 100;

function cached(barcode: string): BarcodeProduct | null {
  const raw = storage.getString(`${CACHE_PREFIX}${barcode}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as BarcodeProduct;
  } catch {
    return null;
  }
}

function remember(product: BarcodeProduct): void {
  storage.set(`${CACHE_PREFIX}${product.barcode}`, JSON.stringify(product));
  const raw = storage.getString(RECENT_KEY);
  const recent = raw ? (JSON.parse(raw) as string[]) : [];
  storage.set(
    RECENT_KEY,
    JSON.stringify([product.barcode, ...recent.filter((b) => b !== product.barcode)].slice(0, MAX_RECENT))
  );
}

/** Resolves a barcode: this device's recent scans first, then the server. Throws when not found. */
export async function lookupBarcodeProduct(barcode: string, locale = "en-US"): Promise<BarcodeProduct> {
  const clean = barcode.trim().replace(/[^0-9]/g, "");
  const local = cached(clean);
  if (local) return local;
  const product = await api.lookupBarcode(clean, locale);
  remember(product);
  return product;
}

/** Like `lookupBarcodeProduct`, but null when the product is unknown or the server unreachable. */
export async function fetchOpenFoodFactsProduct(
  barcode: string,
  locale = "en-US"
): Promise<BarcodeProduct | null> {
  try {
    return await lookupBarcodeProduct(barcode, locale);
  } catch {
    return null;
  }
}

/** Recently scanned products on this device, newest first. */
export function getAllCachedBarcodeProducts(): BarcodeProduct[] {
  const raw = storage.getString(RECENT_KEY);
  if (!raw) return [];
  try {
    return (JSON.parse(raw) as string[])
      .map(cached)
      .filter((product): product is BarcodeProduct => product !== null);
  } catch {
    return [];
  }
}

export function openFoodFactsProductToFood(product: BarcodeProduct): Food {
  return barcodeProductToFood(product);
}
