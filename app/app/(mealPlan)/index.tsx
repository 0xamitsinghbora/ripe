import { Href, Stack, useRouter } from "expo-router";
import { RefreshCwIcon, ShoppingBasketIcon, UtensilsIcon } from "lucide-react-native";
import { ScrollView, StyleSheet, View } from "react-native";
import DietPlanView from "@/components/diet/DietPlanView";
import EmptyState from "@/components/ui/EmptyState";
import PressableScale from "@/components/ui/PressableScale";
import SafeArea from "@/components/ui/SafeArea";
import { useMealPlan } from "@/lib/db/hooks";
import { gutter, minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { useTranslation } from "@/lib/i18n";

const GENERATE = "/app/(mealPlan)/generate" as Href;
const SHOPPING = "/app/(mealPlan)/shopping" as Href;

/** The active meal plan (same view as the Diet tab); regenerating opens the preferences flow. */
export default function MealPlanScreen() {
  const router = useRouter();
  const plan = useMealPlan();
  const { color } = useColors();
  const { t } = useTranslation();

  const openGenerate = () => {
    router.push(GENERATE);
  };

  return (
    <SafeArea edges={["left", "right", "bottom"]} style={styles.screen}>
      <Stack.Screen
        options={{
          headerRight: plan
            ? () => (
                <View style={styles.headerActions}>
                  <PressableScale
                    feedback="light"
                    accessibilityRole="button"
                    accessibilityLabel={t("shopping.title")}
                    onPress={() => {
                      router.push(SHOPPING);
                    }}
                    style={[styles.headerBtn, { backgroundColor: color("surface") }]}
                  >
                    <ShoppingBasketIcon size={20} strokeWidth={1.75} color={color("text")} />
                  </PressableScale>
                  <PressableScale
                    feedback="light"
                    accessibilityRole="button"
                    accessibilityLabel={t("dietPlan.regenerate")}
                    onPress={openGenerate}
                    style={[styles.headerBtn, { backgroundColor: color("surface") }]}
                  >
                    <RefreshCwIcon size={20} strokeWidth={1.75} color={color("text")} />
                  </PressableScale>
                </View>
              )
            : undefined,
        }}
      />

      {plan ? (
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <DietPlanView plan={plan} />
        </ScrollView>
      ) : (
        <View style={styles.empty}>
          <EmptyState
            icon={UtensilsIcon}
            title={t("dietGen.emptyTitle")}
            message={t("dietGen.emptyMsg")}
            actionLabel={t("dietPlan.generate")}
            onAction={openGenerate}
          />
        </View>
      )}
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 0,
  },
  headerActions: {
    flexDirection: "row",
    gap: space.sm,
  },
  headerBtn: {
    width: minTouch,
    height: minTouch,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    paddingHorizontal: gutter,
    paddingTop: space.md,
    paddingBottom: space["2xl"],
    gap: space.xl,
  },
  empty: {
    flex: 1,
    justifyContent: "center",
  },
});
