import { barcodeProductToFood, type BarcodeProduct } from "@/shared/barcode";
import type { Food } from "@/shared/domain";
import * as api from "../api/client";
import { storage } from "../storage/mmkv";
import { getCachedBarcodeProducts, lookupBarcodeWithCache } from "./barcodeCache";

/**
 * Barcode lookups. The server resolves products (and caches them for every
 * user); this device keeps its own recent scans so they can be re-logged
 * offline in one tap.
 */

export type OpenFoodFactsProduct = BarcodeProduct;

/** Resolves a barcode: this device's recent scans first, then the server. Throws when not found. */
export async function lookupBarcodeProduct(barcode: string, locale = "en-US"): Promise<BarcodeProduct> {
  return lookupBarcodeWithCache(storage, api.lookupBarcode, barcode, locale);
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
  return getCachedBarcodeProducts(storage);
}

export function openFoodFactsProductToFood(product: BarcodeProduct): Food {
  return barcodeProductToFood(product);
}
