import { StyleSheet } from "react-native";
import { ProUpgradeBanner } from "@/components/pricing/ProUpgradeBanner";
import ErrorBanner from "@/components/ui/ErrorBanner";
import Skeleton from "@/components/ui/Skeleton";
import Surface from "@/components/ui/Surface";
import type { RecipeMakerState } from "@/lib/mealPlan/useRecipeMaker";
import { space } from "@/lib/ui/tokens";

type Props = { state: RecipeMakerState; onRetry: () => void };

/** A recipe on its way, or why it didn't come. */
export default function RecipeMakerStatus({ state, onRetry }: Props) {
  if (state.status === "loading") {
    return (
      <Surface style={styles.card} accessibilityLabel="Finding a recipe" accessibilityRole="progressbar" accessible>
        <Skeleton style={{ height: 12, width: "36%" }} />
        <Skeleton style={{ height: 22, width: "74%" }} />
        <Skeleton style={{ height: 56, width: "100%" }} />
        <Skeleton style={{ height: 14, width: "88%" }} />
      </Surface>
    );
  }
  if (state.status !== "error") return null;
  if (state.reason === "pro") return <ProUpgradeBanner message={state.message} feature="craving" reason="quota" />;
  // Asking again for something that isn't a dish gets the same answer.
  if (state.reason === "not_food") return <ErrorBanner message={state.message} />;
  return <ErrorBanner message={state.message} actionLabel="Try again" onAction={onRetry} />;
}

const styles = StyleSheet.create({ card: { gap: space.md } });
