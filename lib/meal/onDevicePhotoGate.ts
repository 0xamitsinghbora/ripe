import { barcodeProductToFood, type BarcodeProduct } from "@/shared/barcode";
import type { MealItemInput } from "@/shared/domain";
import buildMealItemInput from "@/shared/nutrition/buildMealItemInput";
import { nutritionLabelToFood, ocrBoxesToLines, parseNutritionLabel, type NutritionLabel, type OcrBox } from "@/shared/nutritionLabel";
import { cleanBarcode, lookupBarcodeWithCache } from "../nutrition/barcodeCache";

const RETAIL_BARCODE_TYPES = ["ean13", "ean8", "upc_a", "upc_e", "code128", "itf14"] as const;

export type OnDevicePhotoMatch =
  | { kind: "barcode"; name: string; items: MealItemInput[] }
  | { kind: "label"; name: string; items: MealItemInput[] };

export type OnDevicePhotoGateDeps = {
  /** Scans a local photo URI for retail barcodes without hitting the server. */
  scanBarcodes?: (uri: string) => Promise<string[]>;
  /** Runs on-device OCR on a local photo URI to read printed nutrition tables. */
  runOcr?: (uri: string) => Promise<OcrBox[]>;
  /** Looks up a scanned barcode via local cache + free barcode catalog endpoint. */
  lookupBarcode?: (barcode: string, locale: string) => Promise<BarcodeProduct>;
  /** Id generator for local label food entries (defaults to MMKV-independent id helper). */
  newId?: () => string;
};

let ocrModulePromise: Promise<{ forward: (uri: string) => Promise<OcrBox[]> } | null> | null = null;

async function defaultScanBarcodes(uri: string): Promise<string[]> {
  try {
    const camera = await import("expo-camera");
    if (typeof camera.scanFromURLAsync !== "function") return [];
    const results = await camera.scanFromURLAsync(uri, [...RETAIL_BARCODE_TYPES]);
    return results.map((r) => r.data).filter((value): value is string => typeof value === "string" && value.length > 0);
  } catch {
    return [];
  }
}

async function getSharedOcrModule(): Promise<{ forward: (uri: string) => Promise<OcrBox[]> } | null> {
  ocrModulePromise ??= (async () => {
    try {
      await import("../ocr/initOcr");
      const exec = await import("react-native-executorch");
      if (!exec.isAvailable) return null;
      return await exec.OCRModule.fromModelName(exec.OCR_ENGLISH);
    } catch {
      return null;
    }
  })();
  return ocrModulePromise;
}

async function defaultRunOcr(uri: string): Promise<OcrBox[]> {
  const mod = await getSharedOcrModule();
  if (!mod) return [];
  try {
    return await mod.forward(uri);
  } catch {
    return [];
  }
}

async function defaultLookupBarcode(code: string, locale: string): Promise<BarcodeProduct> {
  const [{ storage }, api] = await Promise.all([import("../storage/mmkv"), import("../api/client")]);
  return lookupBarcodeWithCache(storage, api.lookupBarcode, code, locale);
}

/**
 * Tries to resolve a meal photo completely on-device before compressing/uploading
 * bytes to Gemini Vision:
 * 1. Scan for a retail barcode in the image -> cached/free barcode DB lookup.
 * 2. Run on-device ExecuTorch OCR -> deterministic nutrition-table parser.
 *
 * Returns `null` when the image appears to be plated food so the caller can
 * fall back to server recognition.
 */
export async function tryOnDevicePhotoAnalysis(
  photoUri: string,
  locale: string,
  deps: OnDevicePhotoGateDeps = {},
): Promise<OnDevicePhotoMatch | null> {
  const scanBarcodes = deps.scanBarcodes ?? defaultScanBarcodes;
  const runOcr = deps.runOcr ?? defaultRunOcr;
  const lookupBarcode = deps.lookupBarcode ?? defaultLookupBarcode;
  const newId = deps.newId ?? (() => `label-${Date.now()}`);

  let barcodeProductName: string | undefined;

  const rawCodes = await scanBarcodes(photoUri).catch((): string[] => []);
  for (const raw of rawCodes) {
    const code = cleanBarcode(raw);
    if (!code) continue;
    try {
      const product = await lookupBarcode(code, locale);
      if (product.noNutrition) {
        barcodeProductName ??= product.name;
        continue;
      }
      const grams = product.servingGrams > 0 ? product.servingGrams : 100;
      const item = buildMealItemInput(barcodeProductToFood(product), grams);
      return {
        kind: "barcode",
        name: product.name,
        items: [item],
      };
    } catch {
      // Unlisted barcode: continue to OCR table detection or server fallback.
    }
  }

  let label: NutritionLabel | null = null;
  try {
    label = parseNutritionLabel(ocrBoxesToLines(await runOcr(photoUri)));
  } catch {
    label = null;
  }
  if (!label) return null;

  const food = nutritionLabelToFood(label, barcodeProductName ?? "Packaged food (label)", newId());
  const labelItem = buildMealItemInput(food, label.servingGrams ?? 100);
  return {
    kind: "label",
    name: labelItem.name,
    items: [labelItem],
  };
}
