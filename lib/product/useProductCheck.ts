import { useEffect, useMemo, useState } from "react";
import { OCR_ENGLISH, useOCR } from "react-native-executorch";

import type { BarcodeProduct } from "@/shared/barcode";
import type { ProductSwap } from "@/shared/nutrition/productSwaps";
import {
  productFactsFromBarcode,
  productFactsFromLabel,
  type ProductFacts,
  type ProductVerdict,
} from "@/shared/nutrition/productVerdict";
import type { NutritionLabel } from "@/shared/nutritionLabel";
import * as api from "../api/client";
import { ApiRequestError, isOfflineError } from "../api/errors";
import { useProfile } from "../db/hooks";
import { lookupBarcodeWithCache, productFromLabel, rememberBarcodeProduct } from "../nutrition/barcodeCache";
import { readNutritionLabel } from "../nutrition/readNutritionLabel";
import "../ocr/initOcr";
import { storage } from "../storage/mmkv";
import { getUserLocaleInfo } from "../units/localization";
import logError from "../utils/logError";
import { evaluateProductCheck } from "./loadProductSwaps";
import { verdictProfileOf } from "./verdictProfile";

/** Remembers a product scanned from its nutrition label so future barcode scans hit the local cache. */
export function rememberScannedLabelProduct(barcode: string, name: string, label: NutritionLabel): void {
  rememberBarcodeProduct(storage, productFromLabel(barcode, name, label, Date.now()));
}

/** What was scanned: a barcode, or a photo of the nutrition table. */
export type ProductSource = { kind: "barcode"; barcode: string } | { kind: "label"; photoUri: string };

/** Why there's no verdict. */
export type ProductCheckFailure =
  /** Found by barcode, but listed with no nutrition: the label is the way in. */
  | { reason: "no_nutrition"; productName: string }
  | { reason: "unreadable_label" }
  /** No list has this barcode: its label can teach us. */
  | { reason: "unknown_product"; barcode: string }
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
      requiresAuth?: boolean;
      recheck: () => void;
      product?: BarcodeProduct;
      label?: NutritionLabel;
    };

type Found = { facts: ProductFacts; product?: BarcodeProduct; label?: NutritionLabel };

const LABEL_NAME = "Packaged food (label)";

function lookupMessage(error: unknown): string {
  if (isOfflineError(error)) return "You're offline, so this product can't be looked up. Scan the label instead.";
  return "Couldn't look this product up. Try again, or scan the label.";
}

/**
 * Reads a scanned product, evaluates its verdict and swaps on the server
 * (with minimal diet/allergy safety fallback offline).
 */
export default function useProductCheck(source: ProductSource): ProductCheck {
  const profileData = useProfile().data;
  const profile = useMemo(() => verdictProfileOf(profileData), [profileData]);
  // The OCR model loads only for a label; a barcode never needs it.
  const ocr = useOCR({ model: OCR_ENGLISH, preventLoad: source.kind !== "label" });

  const [found, setFound] = useState<Found | null>(null);
  const [failure, setFailure] = useState<ProductCheckFailure | null>(null);
  const [verdict, setVerdict] = useState<ProductVerdict | null>(null);
  const [swaps, setSwaps] = useState<ProductSwap[] | null>(null);
  const [requiresAuth, setRequiresAuth] = useState(false);
  const [recheckSeq, setRecheckSeq] = useState(0);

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
        // Not in the lists: an answer, not an error.
        if (!photoUri && barcode && error instanceof ApiRequestError && error.code === "not_found") {
          setFailure({ reason: "unknown_product", barcode });
          return;
        }
        logError("Product check error", error);
        setFailure(
          photoUri ? { reason: "unreadable_label" } : { reason: "lookup_failed", message: lookupMessage(error) }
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

  useEffect(() => {
    if (!found) return;
    let cancelled = false;
    // Barcode scans keep AI disabled (deterministic server swaps only).
    const includeAiSwaps = !barcode;
    void evaluateProductCheck(found.facts, profile, includeAiSwaps, api.checkProduct).then((evaluated) => {
      if (cancelled) return;
      setVerdict(evaluated.verdict);
      setSwaps(evaluated.swaps);
      setRequiresAuth(Boolean(evaluated.requiresAuth));
    });
    return () => {
      cancelled = true;
    };
  }, [barcode, found, profile, recheckSeq]);

  if (failure) return { status: "failed", failure };
  if (!found || !verdict) return { status: "loading" };
  return {
    status: "ready",
    facts: found.facts,
    verdict,
    swaps,
    requiresAuth,
    recheck: () => {
      setSwaps(null);
      setRequiresAuth(false);
      setRecheckSeq((n) => n + 1);
    },
    product: found.product,
    label: found.label,
  };
}
