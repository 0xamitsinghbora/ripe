import { useEffect, useMemo, useState } from "react";
import { OCR_ENGLISH, useOCR } from "react-native-executorch";

import type { BarcodeProduct } from "@/shared/barcode";
import type { ProductSwap } from "@/shared/nutrition/productSwaps";
import {
  productFactsFromBarcode,
  productFactsFromLabel,
  productVerdict,
  type ProductFacts,
  type ProductVerdict,
} from "@/shared/nutrition/productVerdict";
import type { NutritionLabel } from "@/shared/nutritionLabel";
import * as api from "../api/client";
import { ApiRequestError, isOfflineError } from "../api/errors";
import { useProfile } from "../db/hooks";
import { lookupBarcodeWithCache } from "../nutrition/barcodeCache";
import { readNutritionLabel } from "../nutrition/readNutritionLabel";
import "../ocr/initOcr";
import { storage } from "../storage/mmkv";
import { getUserLocaleInfo } from "../units/localization";
import logError from "../utils/logError";
import { loadProductSwaps } from "./loadProductSwaps";
import { verdictProfileOf } from "./verdictProfile";

/** What was scanned: a barcode, or a photo of the nutrition table. */
export type ProductSource = { kind: "barcode"; barcode: string } | { kind: "label"; photoUri: string };

/** Why there's no verdict. */
export type ProductCheckFailure =
  /** Found by barcode, but listed with no nutrition: the label is the way in. */
  | { reason: "no_nutrition"; productName: string }
  | { reason: "unreadable_label" }
  | { reason: "lookup_failed"; message: string };

export type ProductCheck =
  | { status: "loading" }
  | { status: "failed"; failure: ProductCheckFailure }
  | {
      status: "ready";
      facts: ProductFacts;
      verdict: ProductVerdict;
      /** Null while the swaps load. */
      swaps: ProductSwap[] | null;
      product?: BarcodeProduct;
      label?: NutritionLabel;
    };

type Found = { facts: ProductFacts; product?: BarcodeProduct; label?: NutritionLabel };

const LABEL_NAME = "Packaged food (label)";

/** The server's own words for a barcode it doesn't know; a plain line for anything else. */
function lookupMessage(error: unknown): string {
  if (error instanceof ApiRequestError && error.code === "not_found") return error.message;
  if (isOfflineError(error)) return "You're offline, so this product can't be looked up. Scan the label instead.";
  return "Couldn't look this product up. Try again, or scan the label.";
}

/**
 * Reads a scanned product, rates it for this person on the phone, then fetches
 * swaps. The verdict shows as soon as the pack is read; swaps follow.
 */
export default function useProductCheck(source: ProductSource): ProductCheck {
  const profileData = useProfile().data;
  const profile = useMemo(() => verdictProfileOf(profileData), [profileData]);
  // The OCR model loads only for a label; a barcode never needs it.
  const ocr = useOCR({ model: OCR_ENGLISH, preventLoad: source.kind !== "label" });

  const [found, setFound] = useState<Found | null>(null);
  const [failure, setFailure] = useState<ProductCheckFailure | null>(null);
  const [swaps, setSwaps] = useState<ProductSwap[] | null>(null);

  const barcode = source.kind === "barcode" ? source.barcode : undefined;
  const photoUri = source.kind === "label" ? source.photoUri : undefined;
  const { isReady: ocrReady, forward: runOcr, error: ocrError } = ocr;

  // Read the pack once per source (a label waits for the OCR model).
  useEffect(() => {
    if (found || failure) return;
    if (photoUri && !ocrReady) return;
    let cancelled = false;
    const read = async (): Promise<Found | ProductCheckFailure> => {
      if (barcode) {
        const locale = `en-${getUserLocaleInfo().countryCode}`;
        const product = await lookupBarcodeWithCache(storage, api.lookupBarcode, barcode, locale);
        if (product.noNutrition) return { reason: "no_nutrition", productName: product.name };
        return { facts: productFactsFromBarcode(product), product };
      }
      if (!photoUri) return { reason: "unreadable_label" };
      const label = await readNutritionLabel(photoUri, (uri) => runOcr(uri));
      if (!label) return { reason: "unreadable_label" };
      return { facts: productFactsFromLabel(label, LABEL_NAME), label };
    };
    read()
      .then((result) => {
        if (cancelled) return;
        if ("facts" in result) setFound(result);
        else setFailure(result);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        logError("Product check error", error);
        setFailure(
          photoUri
            ? { reason: "unreadable_label" }
            : { reason: "lookup_failed", message: lookupMessage(error) }
        );
      });
    return () => {
      cancelled = true;
    };
  }, [barcode, photoUri, ocrReady, runOcr, found, failure]);

  // OCR model failed to download or load.
  useEffect(() => {
    if (photoUri && ocrError && !failure && !found) {
      logError("Label OCR load error", ocrError);
      setFailure({ reason: "unreadable_label" });
    }
  }, [photoUri, ocrError, failure, found]);

  const verdict = useMemo(() => (found ? productVerdict(found.facts, profile) : null), [found, profile]);

  useEffect(() => {
    if (!found || !verdict) return;
    let cancelled = false;
    // Barcode scans stay completely off Gemini: verdict and swaps run deterministically on-device.
    const fetchSwaps = barcode ? undefined : api.suggestProductSwaps;
    void loadProductSwaps(found.facts, verdict, profile, fetchSwaps).then((list) => {
      if (!cancelled) setSwaps(list);
    });
    return () => {
      cancelled = true;
    };
  }, [barcode, found, verdict, profile]);

  if (failure) return { status: "failed", failure };
  if (!found || !verdict) return { status: "loading" };
  return { status: "ready", facts: found.facts, verdict, swaps, product: found.product, label: found.label };
}
