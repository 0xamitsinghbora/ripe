import { Href, useRouter } from "expo-router";
import { RefreshCwIcon, ShoppingBasketIcon, SparklesIcon } from "lucide-react-native";
import { ScrollView, StyleSheet, View } from "react-native";
import DietPlanView from "@/components/diet/DietPlanView";
import EmptyState from "@/components/ui/EmptyState";
import {
  ScreenHeader,
  ScreenHeaderBackButton,
  ScreenHeaderButton,
  ScreenHeaderTitle,
} from "@/components/ui/screen/ScreenHeader";
import { useMealPlan } from "@/lib/db/hooks";
import { gutter, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { useTranslation } from "@/lib/i18n";

const GENERATE = "/app/(mealPlan)/generate" as Href;
const HOME = "/app/(tabs)" as Href;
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
    <View style={[styles.screen, { backgroundColor: color("bg") }]}>
      <ScreenHeader>
        <ScreenHeaderBackButton
          fallbackHref={HOME}
          onPress={() => {
            router.replace(HOME);
          }}
        />
        <ScreenHeaderTitle title={t("addMenu.mealPlan")} />
        {plan ? (
          <View style={styles.headerActions}>
            <ScreenHeaderButton
              accessibilityLabel={t("shopping.title")}
              Icon={ShoppingBasketIcon}
              onPress={() => {
                router.push(SHOPPING);
              }}
            />
            <ScreenHeaderButton accessibilityLabel={t("dietPlan.regenerate")} Icon={RefreshCwIcon} onPress={openGenerate} />
          </View>
        ) : (
          <View style={styles.headerSpacer} />
        )}
      </ScreenHeader>

      {plan ? (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <DietPlanView plan={plan} />
        </ScrollView>
      ) : (
        <View style={styles.empty}>
          <EmptyState
            icon={SparklesIcon}
            title={t("dietGen.emptyTitle")}
            message={t("dietGen.emptyMsg")}
            actionLabel={t("dietPlan.generate")}
            onAction={openGenerate}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  headerSpacer: {
    width: 40,
  },
  headerActions: {
    flexDirection: "row",
    gap: space.sm,
  },
  content: {
    paddingHorizontal: gutter,
    paddingBottom: space["2xl"],
    gap: space.xl,
  },
  empty: {
    flex: 1,
    justifyContent: "center",
  },
});
