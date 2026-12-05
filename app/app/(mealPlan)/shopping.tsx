import { useMemo } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { type Href, useRouter } from "expo-router";
import { useMMKVString } from "react-native-mmkv";
import { CheckIcon, ShoppingBasketIcon } from "lucide-react-native";
import EmptyState from "@/components/ui/EmptyState";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import Button from "@/components/ui/Button";
import {
  ScreenHeader,
  ScreenHeaderBackButton,
  ScreenHeaderTitle,
} from "@/components/ui/screen/ScreenHeader";
import { useMealPlan } from "@/lib/db/hooks";
import { buildShoppingList, SHOPPING_DAYS } from "@/lib/mealPlan/shoppingList";
import { clearChecked, readChecked, setChecked, SHOPPING_CHECKED_KEY } from "@/lib/mealPlan/shoppingChecked";
import { storage } from "@/lib/storage/mmkv";
import { useTranslation } from "@/lib/i18n";
import { formatAmount } from "@/lib/food/formatAmount";
import { haptic } from "@/lib/ui/haptics";
import { gutter, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

const PLAN = "/app/(mealPlan)" as Href;

/** A week of groceries for the meal plan, by aisle, with items to tick off. */
export default function ShoppingListScreen() {
  const router = useRouter();
  const plan = useMealPlan();
  const { color } = useColors();
  const { t } = useTranslation();
  const [checkedRaw] = useMMKVString(SHOPPING_CHECKED_KEY, storage);

  const sections = useMemo(() => (plan ? buildShoppingList(plan) : []), [plan]);
  const checked = useMemo(() => (plan ? readChecked(checkedRaw, plan) : new Set<string>()), [plan, checkedRaw]);
  const total = sections.reduce((n, s) => n + s.items.length, 0);
  const done = sections.reduce((n, s) => n + s.items.filter((i) => checked.has(i.key)).length, 0);

  return (
    <View style={[styles.screen, { backgroundColor: color("bg") }]}>
      <ScreenHeader>
        <ScreenHeaderBackButton fallbackHref={PLAN} />
        <ScreenHeaderTitle title={t("shopping.title")} />
        <View style={styles.headerSpacer} />
      </ScreenHeader>

      {!plan || total === 0 ? (
        <View style={styles.empty}>
          <EmptyState
            icon={ShoppingBasketIcon}
            title={t("shopping.emptyTitle")}
            message={t("shopping.emptyMsg")}
            actionLabel={t("dietPlan.generate")}
            onAction={() => {
              router.replace("/app/(mealPlan)/generate" as Href);
            }}
          />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.summary}>
            <Text variant="subhead" tone="textSecondary" style={styles.flex}>
              {t("shopping.summary", { days: SHOPPING_DAYS, count: total })}
            </Text>
            {done > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                onPress={() => {
                  clearChecked();
                }}
              >
                {t("shopping.untickAll")}
              </Button>
            ) : null}
          </View>

          {sections.map((section) => (
            <View key={section.aisle} style={styles.section}>
              <Text variant="caption" tone="textSecondary">
                {t(`shopping.aisle.${section.aisle}`).toUpperCase()}
              </Text>
              <Surface padding="none" style={styles.list}>
                {section.items.map((item, i) => {
                  const isChecked = checked.has(item.key);
                  return (
                    <PressableScale
                      key={item.key}
                      onPress={() => {
                        haptic.selection();
                        setChecked(plan, item.key, !isChecked);
                      }}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: isChecked }}
                      style={[
                        styles.row,
                        i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: color("border") },
                      ]}
                    >
                      <View
                        style={[
                          styles.box,
                          isChecked
                            ? { backgroundColor: color("accent"), borderColor: color("accent") }
                            : { borderColor: color("textTertiary") },
                        ]}
                      >
                        {isChecked ? <CheckIcon size={14} strokeWidth={3} color={color("onAccent")} /> : null}
                      </View>
                      <Text
                        variant="body"
                        tone={isChecked ? "textTertiary" : "text"}
                        style={[styles.flex, isChecked && styles.struck]}
                      >
                        {item.name}
                      </Text>
                      <Text variant="subhead" tone="textSecondary" numeric>
                        {formatAmount(item.name, item.grams, t)}
                      </Text>
                    </PressableScale>
                  );
                })}
              </Surface>
            </View>
          ))}

          {plan.budgetAnalysis?.costSavingTips?.length ? (
            <View style={styles.section}>
              <Text variant="title2">{t("dietPlan.budgetTips")}</Text>
              <View style={styles.tips}>
                {plan.budgetAnalysis.costSavingTips.map((tip, idx) => (
                  <View key={`tip-${idx}`} style={styles.tip}>
                    <Text variant="body" tone="textTertiary" numeric style={styles.tipNumber}>
                      {idx + 1}
                    </Text>
                    <Text variant="body" tone="textSecondary" style={styles.flex}>
                      {tip}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          <Text variant="caption" tone="textTertiary">
            {t("shopping.footnote")}
          </Text>
        </ScrollView>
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
  content: {
    paddingHorizontal: gutter,
    paddingBottom: space["2xl"],
    gap: space.xl,
  },
  summary: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  section: {
    gap: space.sm,
  },
  list: {
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 48,
  },
  box: {
    width: 22,
    height: 22,
    borderRadius: radius.sm,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  tips: {
    gap: space.md,
  },
  tip: {
    flexDirection: "row",
    gap: space.md,
    alignItems: "flex-start",
  },
  tipNumber: {
    minWidth: space.lg,
  },
  struck: {
    textDecorationLine: "line-through",
  },
  flex: {
    flex: 1,
  },
  empty: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: gutter,
  },
});
