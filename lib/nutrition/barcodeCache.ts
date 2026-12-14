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
