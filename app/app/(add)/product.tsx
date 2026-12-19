import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";

import AnalysingStatus from "@/components/meal/AnalysingStatus";
import ProductNotFound from "@/components/product/ProductNotFound";
import ProductPortion from "@/components/product/ProductPortion";
import ProductSwaps from "@/components/product/ProductSwaps";
import ProductVerdictCard from "@/components/product/ProductVerdictCard";
import { Toast } from "@/components/ui/Toast";
import { trackEvent } from "@/lib/analytics";
import { ScreenFooter, ScreenFooterButton } from "@/components/ui/screen/ScreenFooter";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import typeInstead from "@/lib/capture/typeInstead";
import { logBarcodeProduct, logNutritionLabel } from "@/lib/meal/analyzeMeal";
import { currentSlot, showMealLogged } from "@/lib/meal/mealLogged";
import { MEAL_TYPE_OPTIONS, mealTypeLabel } from "@/lib/meal/mealTypes";
import { productFromLabel, rememberBarcodeProduct } from "@/lib/nutrition/barcodeCache";
import { portionChoices, type PortionChoice } from "@/lib/product/portions";
import { storage } from "@/lib/storage/mmkv";
import { parseLocaleFloat } from "@/shared/math";
import useProductCheck, { type ProductSource } from "@/lib/product/useProductCheck";
import safeGoBack from "@/lib/ui/safeGoBack";
import { space } from "@/lib/ui/tokens";
import logError from "@/lib/utils/logError";

const LABEL_STAGES = ["Reading the label…", "Checking it for you…"] as const;
const BARCODE_STAGES = ["Looking up the product…", "Checking it for you…"] as const;

/** Is this pack good for me? The verdict and better picks, before anything is logged. */
export default function ProductScreen() {
  const router = useRouter();
  // A photo with a barcode is the label of a pack nobody knows yet.
  const { barcode, photoUri, slot: slotParam } = useLocalSearchParams<{ barcode?: string; photoUri?: string; slot?: string }>();
  const slot = MEAL_TYPE_OPTIONS.find((option) => option.value === slotParam)?.value ?? currentSlot();
  const source = useMemo<ProductSource>(
    () => (barcode && !photoUri ? { kind: "barcode", barcode } : { kind: "label", photoUri: photoUri ?? "" }),
    [barcode, photoUri]
  );
  const check = useProductCheck(source);

  // A failure goes back to the camera (in label mode when the label is the way in).
  const handledFailure = useRef(false);
  const trackedReady = useRef(false);
  useEffect(() => {
    if (check.status === "ready" && !trackedReady.current) {
      trackedReady.current = true;
      trackEvent("product_scanned", {
        kind: source.kind,
        verdict_grade: check.verdict.level,
        has_swaps: Boolean(check.swaps?.length),
        requires_auth: check.requiresAuth,
      });
    }
  }, [check, source.kind]);
  // Only what another try can fix goes back to the camera; an unknown pack has its own screen.
  useEffect(() => {
    if (check.status !== "failed" || handledFailure.current) return;
    const { failure } = check;
    if (failure.reason === "lookup_failed") {
      handledFailure.current = true;
      Toast.show({ text: failure.message, variant: "error" });
      safeGoBack(router);
    } else if (failure.reason === "unreadable_label") {
      handledFailure.current = true;
      Toast.show({
        text: "Couldn't read the nutrition table. Fill the frame with it, flat and in good light.",
        variant: "error",
      });
      router.replace({ pathname: "/app/(add)/camera", params: { mode: "label", barcode } });
    }
  }, [barcode, check, router]);

  const [portionKey, setPortionKey] = useState<PortionChoice["key"]>();
  const [customText, setCustomText] = useState("");
  const [name, setName] = useState("");

  if (check.status === "failed" && barcode) {
    const { failure } = check;
    if (failure.reason === "unknown_product" || failure.reason === "no_nutrition") {
      return (
        <ScreenMain edges={[]}>
          <ProductNotFound
            barcode={barcode}
            productName={failure.reason === "no_nutrition" ? failure.productName : undefined}
            onSnapLabel={() => {
              router.replace({ pathname: "/app/(add)/camera", params: { mode: "label", barcode } });
            }}
            onType={() => {
              typeInstead(router);
            }}
            onScanAgain={() => {
              router.replace({ pathname: "/app/(add)/camera", params: { mode: "barcode" } });
            }}
          />
        </ScreenMain>
      );
    }
  }

  if (check.status !== "ready") {
    return (
      <ScreenMain edges={["left", "right"]} style={styles.loading}>
        {check.status === "loading" ? (
          <AnalysingStatus
            stages={source.kind === "label" ? LABEL_STAGES : BARCODE_STAGES}
            hint={source.kind === "label" ? "The first label read downloads the reader once." : "This takes a moment."}
          />
        ) : null}
      </ScreenMain>
    );
  }

  const { facts, product, label } = check;
  const choices = portionChoices(product?.servingGrams ?? label?.servingGrams ?? 0, facts.liquid ? "ml" : "g");
  const selected = choices.find((choice) => choice.key === portionKey) ?? choices[0];
  const custom = parseLocaleFloat(customText);
  const grams = selected.grams ?? (Number.isFinite(custom) && custom > 0 ? custom : 0);
  const trimmedName = name.trim();

  const logIt = () => {
    if (grams <= 0) {
      Toast.show({ text: "Enter how much you had." });
      return;
    }
    try {
      const mealId = product
        ? logBarcodeProduct(product, { grams, mealType: slot })
        : label
          ? logNutritionLabel(label, { grams, mealType: slot, name: trimmedName || undefined })
          : undefined;
      if (!mealId) return;
      // Learned: the next scan of this pack finds it.
      if (label && barcode) {
        rememberBarcodeProduct(storage, productFromLabel(barcode, trimmedName || facts.name, label, Date.now()));
      }
      router.dismissTo("/app");
      showMealLogged(mealId, slot);
    } catch (error) {
      logError("Log product error", error);
      Toast.show({ text: "Couldn't log this. Try again.", variant: "error" });
    }
  };

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right"] }}>
        <View style={styles.content}>
          <ProductPortion
            facts={facts}
            choices={choices}
            selected={selected}
            onSelect={(choice) => {
              setPortionKey(choice.key);
            }}
            customText={customText}
            onCustomText={setCustomText}
            grams={grams}
            nameInput={label ? { value: name, onChange: setName } : undefined}
          />
          <ProductVerdictCard verdict={check.verdict} />
          <ProductSwaps swaps={check.swaps} requiresAuth={check.requiresAuth} onSignedIn={check.recheck} />
        </View>
      </ScreenMainScrollView>
      <ScreenFooter shadow={false}>
        <ScreenFooterButton size="lg" onPress={logIt}>
          {`Log as ${mealTypeLabel(slot).toLowerCase()}`}
        </ScreenFooterButton>
      </ScreenFooter>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: space["2xl"],
  },
  content: {
    gap: 14,
  },
});

// A crash on this screen shows a retry instead of taking the app down.
export { default as ErrorBoundary } from "@/components/errors/ScreenErrorBoundary";
