import { useRouter } from "expo-router";
import type { LucideIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import EmptyState from "@/components/ui/EmptyState";
import { space } from "@/lib/ui/tokens";

type Props = {
  icon: LucideIcon;
  replace?: boolean;
};

/** Shared empty-state card shown across meal-plan sub-screens before a plan exists. */
export default function EmptyMealPlan({ icon, replace = true }: Props) {
  const router = useRouter();
  return (
    <View style={styles.empty}>
      <EmptyState
        icon={icon}
        title="No meal plan yet"
        message="Get daily meals built around your calorie target, diet, allergies and grocery budget."
        actionLabel="Generate meal plan"
        onAction={() => {
          if (replace) router.replace("/app/(mealPlan)/generate");
          else router.push("/app/(mealPlan)/generate");
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  empty: {
    flex: 1,
    justifyContent: "center",
    padding: space["2xl"],
  },
});
