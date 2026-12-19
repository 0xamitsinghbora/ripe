import { useEffect, useMemo, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";

import AnalysingStatus from "@/components/meal/AnalysingStatus";
import ProductSwaps from "@/components/product/ProductSwaps";
import ProductVerdictCard from "@/components/product/ProductVerdictCard";
import Button from "@/components/ui/Button";
import { Toast } from "@/components/ui/Toast";
import { trackEvent } from "@/lib/analytics";
import { ScreenFooter, ScreenFooterButton } from "@/components/ui/screen/ScreenFooter";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import { logNutritionLabel } from "@/lib/meal/analyzeMeal";
import useProductCheck, { type ProductCheckFailure, type ProductSource } from "@/lib/product/useProductCheck";
import safeGoBack from "@/lib/ui/safeGoBack";
import { space } from "@/lib/ui/tokens";
import logError from "@/lib/utils/logError";

const LABEL_STAGES = ["Reading the label…", "Checking it for you…"] as const;
const BARCODE_STAGES = ["Looking up the product…", "Checking it for you…"] as const;

function failureText(failure: ProductCheckFailure): string {
  switch (failure.reason) {
    case "no_nutrition":
      return `Found ${failure.productName}, but its nutrition isn't on file. Scan the label on the pack instead.`;
    case "unreadable_label":
      return "Couldn't read the nutrition table. Fill the frame with it, flat and in good light.";
    case "lookup_failed":
      return failure.message;
  }
}

/** Is this pack good for me? The verdict and better picks, before anything is logged. */
export default function ProductScreen() {
  const router = useRouter();
  const { barcode, photoUri } = useLocalSearchParams<{ barcode?: string; photoUri?: string }>();
  const source = useMemo<ProductSource>(
    () => (barcode ? { kind: "barcode", barcode } : { kind: "label", photoUri: photoUri ?? "" }),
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
  useEffect(() => {
    if (check.status !== "failed" || handledFailure.current) return;
    handledFailure.current = true;
    Toast.show({ text: failureText(check.failure), variant: "error" });
    if (check.failure.reason === "lookup_failed") safeGoBack(router);
    else router.replace({ pathname: "/app/(add)/camera", params: { mode: "label" } });
  }, [check, router]);

  const logIt = () => {
    if (check.status !== "ready") return;
    try {
      if (check.label) {
        router.replace({ pathname: "/app/(meal)/meal", params: { mealId: logNutritionLabel(check.label) } });
      } else if (check.product) {
        // The meal screen logs it from the barcode; the product is cached by now.
        router.replace({ pathname: "/app/(meal)/meal", params: { barcode: check.product.barcode, source: "camera" } });
      }
    } catch (error) {
      logError("Log product error", error);
      Toast.show({ text: "Couldn't log this. Try again.", variant: "error" });
    }
  };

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

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right"] }}>
        <View style={styles.content}>
          <ProductVerdictCard name={check.product?.fullName ?? check.facts.name} verdict={check.verdict} />
          <ProductSwaps
            swaps={check.swaps}
            requiresAuth={check.requiresAuth}
            onSignedIn={check.recheck}
          />
        </View>
      </ScreenMainScrollView>
      <ScreenFooter shadow={false}>
        <View style={styles.actions}>
          <ScreenFooterButton onPress={logIt}>Log it</ScreenFooterButton>
          <Button variant="ghost" onPress={() => { safeGoBack(router); }}>
            Not now
          </Button>
        </View>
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
    gap: space["2xl"],
  },
  actions: {
    gap: space.sm,
  },
});

// A crash on this screen shows a retry instead of taking the app down.
export { default as ErrorBoundary } from "@/components/errors/ScreenErrorBoundary";
