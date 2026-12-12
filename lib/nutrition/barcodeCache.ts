import type { BarcodeProduct } from "@/shared/barcode";

/**
 * Pure local barcode cache helpers, isolated from MMKV so unit tests can run
 * in Node without React Native native bindings.
 */
export type BarcodeStore = {
  getString: (key: string) => string | undefined;
  set: (key: string, value: string) => void;
};

export const BARCODE_CACHE_PREFIX = "off_product_";
export const BARCODE_RECENT_KEY = "off_cached_barcodes_index";
export const MAX_RECENT_BARCODES = 100;

/** Strips non-digits from a scanned barcode. */
export function cleanBarcode(barcode: string): string {
  return barcode.trim().replace(/[^0-9]/g, "");
}

export function readCachedBarcode(store: BarcodeStore, barcode: string): BarcodeProduct | null {
  if (!barcode) return null;
  const raw = store.getString(`${BARCODE_CACHE_PREFIX}${barcode}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as BarcodeProduct;
  } catch {
    return null;
  }
}

export function rememberBarcodeProduct(store: BarcodeStore, product: BarcodeProduct): void {
  store.set(`${BARCODE_CACHE_PREFIX}${product.barcode}`, JSON.stringify(product));
  const raw = store.getString(BARCODE_RECENT_KEY);
  let recent: string[] = [];
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        recent = parsed.filter((item): item is string => typeof item === "string");
      }
    } catch {
      recent = [];
    }
  }
  store.set(
    BARCODE_RECENT_KEY,
    JSON.stringify(
      [product.barcode, ...recent.filter((b) => b !== product.barcode)].slice(0, MAX_RECENT_BARCODES)
    )
  );
}

export function getCachedBarcodeProducts(store: BarcodeStore): BarcodeProduct[] {
  const raw = store.getString(BARCODE_RECENT_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === "string")
      .map((code) => readCachedBarcode(store, code))
      .filter((product): product is BarcodeProduct => product !== null);
  } catch {
    return [];
  }
}

export async function lookupBarcodeWithCache(
  store: BarcodeStore,
  fetchProduct: (code: string, locale: string) => Promise<BarcodeProduct>,
  barcode: string,
  locale = "en-US"
): Promise<BarcodeProduct> {
  const clean = cleanBarcode(barcode);
  const local = readCachedBarcode(store, clean);
  if (local) return local;
  const product = await fetchProduct(clean, locale);
  if (product.barcode) rememberBarcodeProduct(store, product);
  return product;
}
