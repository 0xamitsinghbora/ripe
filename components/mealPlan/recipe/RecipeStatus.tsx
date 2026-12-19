import { StyleSheet, View } from "react-native";
import ErrorBanner from "@/components/ui/ErrorBanner";
import Skeleton from "@/components/ui/Skeleton";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { openAuthSheet } from "@/lib/auth/authModalBus";
import { space } from "@/lib/ui/tokens";

const SIGN_IN = "Sign in to get the recipe.";
const BUSY_CODES = ["ai_unavailable", "rate_limited", "upstream_failed"];

/** The recipe being written. */
export function RecipeLoading() {
  return (
    <View style={styles.wrap} accessibilityLiveRegion="polite">
      <Text variant="subhead" tone="textSecondary">
        Writing the recipe for your portion…
      </Text>
      <Surface style={styles.card}>
        {[58, 46, 64, 40, 52].map((width) => (
          <Skeleton key={width} style={{ height: 16, width: `${width}%` }} />
        ))}
      </Surface>
    </View>
  );
}

/** Why there is no recipe, and what to do about it. */
export function RecipeError({ code, onRetry }: { code: string | undefined; onRetry: () => void }) {
  if (code === "unauthorized") {
    return (
      <ErrorBanner
        message={SIGN_IN}
        actionLabel="Sign in"
        onAction={() => {
          openAuthSheet({ reason: SIGN_IN, onSignedIn: onRetry });
        }}
      />
    );
  }
  return (
    <ErrorBanner
      message={
        code !== undefined && BUSY_CODES.includes(code)
          ? "Recipes are busy right now. Try again in a minute."
          : "Couldn't get the recipe. Check your connection and try again."
      }
      actionLabel="Try again"
      onAction={onRetry}
    />
  );
}

const styles = StyleSheet.create({ wrap: { gap: space.sm }, card: { gap: space.lg } });
