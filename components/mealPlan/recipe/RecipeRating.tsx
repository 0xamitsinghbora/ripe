import { StarIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { trackEvent } from "@/lib/analytics";
import { rateCatalogRecipe } from "@/lib/api/client";
import { handleAuthRequiredError } from "@/lib/auth/authModalBus";
import { haptic } from "@/lib/ui/haptics";
import { minTouch, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

const STARS = [1, 2, 3, 4, 5];

/** Stars for a recipe someone has made; good ones are offered to others. */
export default function RecipeRating({ recipeId }: { recipeId: string }) {
  const { color } = useColors();
  const [rating, setRating] = useState(0);

  const rate = async (stars: number) => {
    const before = rating;
    setRating(stars);
    try {
      await rateCatalogRecipe({ recipeId, rating: stars });
      trackEvent("recipe_rated", { rating: stars });
      haptic.selection();
    } catch (error) {
      setRating(before);
      if (handleAuthRequiredError(error, "Sign in to rate recipes.")) return;
      Toast.show({ text: "Couldn’t save your rating. Try again.", variant: "error" });
    }
  };

  return (
    <View style={styles.row}>
      <Text variant="subhead" weight="600" tone="textSecondary" style={styles.label}>
        Tried it?
      </Text>
      {STARS.map((star) => (
        <PressableScale
          key={star}
          accessibilityRole="button"
          accessibilityState={{ selected: rating >= star }}
          accessibilityLabel={star === 1 ? "Rate 1 star" : `Rate ${star} stars`}
          onPress={() => void rate(star)}
          style={styles.star}
        >
          <StarIcon size={22} strokeWidth={1.75} color={color("text")} fill={rating >= star ? color("text") : "transparent"} />
        </PressableScale>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", paddingLeft: space.xs },
  label: { flex: 1 },
  star: { width: 40, height: minTouch, alignItems: "center", justifyContent: "center" },
});
