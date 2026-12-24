import * as ImagePicker from "expo-image-picker";
import { useCallback, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { analyzeSkinIngredientsPhoto } from "@/lib/api/client";
import { ApiRequestError } from "@/lib/api/errors";
import { manipulateImageToJpeg } from "@/lib/image/manipulateImage";
import {
  analyzeIngredients,
  type SkinIngredientAnalysisResponse,
} from "@/shared/skin/ingredients";
import type { SkinConcern } from "@/shared/domain";

/**
 * Offline-first INCI ingredient scanner hook.
 * Pasted text runs 100% locally via `analyzeIngredients()`. Bottle photo scans
 * call `/v1/skin/analyze/ingredients` strictly for OCR, then apply the same
 * deterministic safety and conflict rules.
 */
export default function useSkinScan(params: {
  concerns: readonly SkinConcern[];
  maternity?: boolean;
  fragranceFree?: boolean;
  routineActiveKeys?: readonly string[];
}) {
  const { concerns, maternity, fragranceFree, routineActiveKeys } = params;
  const [rawText, setRawText] = useState("");
  const [isScanning, setIsScanning] = useState(false);
  const [result, setResult] = useState<SkinIngredientAnalysisResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const analyzeText = useCallback(
    (overrideText?: string) => {
      const source = (overrideText ?? rawText).trim();
      if (!source) {
        setError("Paste an ingredient list from the product label first.");
        setResult(null);
        return null;
      }
      setError(null);
      const analyzed = analyzeIngredients({
        rawText: source,
        method: "rules",
        concerns,
        maternity,
        fragranceFree,
        routineActiveKeys,
      });
      if (analyzed.items.length === 0) {
        setError("We couldn't split any ingredients from that text. Separate items with commas.");
        setResult(null);
        return null;
      }
      setResult(analyzed);
      trackEvent("skin_product_scanned", {
        method: analyzed.method,
        recognized_count: analyzed.recognizedCount,
        caution_level: analyzed.overallCaution,
        has_maternity_flag: analyzed.items.some((i) => i.flags.includes("maternity_caution")),
        has_conflict: analyzed.items.some((i) => i.flags.includes("active_conflict")),
      });
      return analyzed;
    },
    [concerns, fragranceFree, maternity, rawText, routineActiveKeys],
  );

  const scanBottlePhoto = useCallback(
    async (source: "camera" | "library") => {
      setError(null);
      if (source === "camera") {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          setError("Camera access is needed to photograph the ingredient label.");
          return null;
        }
      }
      const picked =
        source === "camera"
          ? await ImagePicker.launchCameraAsync({ mediaTypes: "images", quality: 0.9 })
          : await ImagePicker.launchImageLibraryAsync({ mediaTypes: "images", quality: 0.9 });
      const uri = picked.canceled ? undefined : picked.assets.at(0)?.uri;
      if (!uri) return null;

      setIsScanning(true);
      try {
        const compressedUri = await manipulateImageToJpeg(uri, {
          label: "skin-inci-scan",
          compress: 0.8,
          transform: (base, ctx) => {
            if (base.width <= 1280) return true;
            ctx.resize({ width: 1280 });
            return true;
          },
        });
        const analyzed = await analyzeSkinIngredientsPhoto({
          photoUri: compressedUri,
          concerns,
          maternity,
          fragranceFree,
          routineActiveKeys,
        });
        setResult(analyzed);
        trackEvent("skin_product_scanned", {
          method: analyzed.method,
          recognized_count: analyzed.recognizedCount,
          caution_level: analyzed.overallCaution,
          has_maternity_flag: analyzed.items.some((i) => i.flags.includes("maternity_caution")),
          has_conflict: analyzed.items.some((i) => i.flags.includes("active_conflict")),
        });
        return analyzed;
      } catch (err) {
        if (err instanceof ApiRequestError && (err.code === "offline" || err.code === "timeout")) {
          setError("You're offline. Paste the ingredient list below to check it without internet.");
        } else if (err instanceof ApiRequestError && err.code === "rate_limited") {
          setError("You've reached today's scan limit. You can still paste ingredient text offline.");
        } else {
          setError(err instanceof Error ? err.message : "Couldn't read that label photo.");
        }
        return null;
      } finally {
        setIsScanning(false);
      }
    },
    [concerns, fragranceFree, maternity, routineActiveKeys],
  );

  const clear = useCallback(() => {
    setRawText("");
    setResult(null);
    setError(null);
  }, []);

  return {
    rawText,
    setRawText,
    isScanning,
    result,
    error,
    analyzeText,
    scanBottlePhoto,
    clear,
  };
}
