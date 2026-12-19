import { memo, useCallback, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import type { LegendListRenderItemProps } from "@legendapp/list/react-native";
import { AnimatedLegendList } from "@legendapp/list/reanimated";
import Animated from "react-native-reanimated";
import { useRouter } from "expo-router";
import { useMMKVString } from "react-native-mmkv";
import { CheckIcon, ShoppingBasketIcon } from "lucide-react-native";
import EmptyState from "@/components/ui/EmptyState";
import PressableScale from "@/components/ui/PressableScale";
import SafeArea from "@/components/ui/SafeArea";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import Button from "@/components/ui/Button";
import { useMealPlan, useProfile } from "@/lib/db/hooks";
import { buildShoppingList, SHOPPING_DAYS } from "@/lib/mealPlan/shoppingList";
import {
  clearChecked,
  readChecked,
  setChecked,
  setCheckedKeys,
  SHOPPING_CHECKED_KEY,
} from "@/lib/mealPlan/shoppingChecked";
import { disableTravelMode } from "@/lib/travel/travelMode";
import { storage } from "@/lib/storage/mmkv";
import { formatAmount } from "@/lib/food/formatAmount";
import { haptic } from "@/lib/ui/haptics";
import { listExiting, listLayout } from "@/lib/ui/motion";
import { continuousCurve, gutter, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import useFoodName from "@/lib/mealPlan/useFoodName";

type ShoppingRow =
  | { kind: "aisle"; key: string; aisle: string; firstSection: boolean }
  | {
      kind: "item";
      key: string;
      name: string;
      grams: number;
      atHome: boolean;
      isChecked: boolean;
      firstInSection: boolean;
      lastInSection: boolean;
    };

const keyExtractor = (item: ShoppingRow) => item.key;
const getItemType = (item: ShoppingRow) => item.kind;

const AISLE_LABELS: Record<string, string> = {
  veg: "Vegetables",
  fruit: "Fruit",
  protein: "Protein",
  dairy: "Dairy",
  grain: "Grains & breads",
  fat: "Oils, nuts & seeds",
  other: "Other",
};

const ShoppingAisleRow = memo(function ShoppingAisleRow({
  aisle,
  firstSection,
}: {
  aisle: string;
  firstSection: boolean;
}) {
  return (
    <Animated.View exiting={listExiting}>
      <Text
        variant="overline"
        tone="textSecondary"
        style={[styles.aisleHeader, !firstSection && styles.sectionTop]}
      >
        {AISLE_LABELS[aisle] ?? aisle}
      </Text>
    </Animated.View>
  );
});

const ShoppingItemRow = memo(function ShoppingItemRow({
  itemKey,
  name,
  grams,
  atHome,
  isChecked,
  firstInSection,
  lastInSection,
  onToggle,
}: {
  itemKey: string;
  name: string;
  grams: number;
  atHome: boolean;
  isChecked: boolean;
  firstInSection: boolean;
  lastInSection: boolean;
  onToggle: (key: string, nextChecked: boolean) => void;
}) {
  const { color, scheme } = useColors();
  const foodName = useFoodName();

  return (
    <Animated.View exiting={listExiting}>
      <PressableScale
        onPress={() => {
          onToggle(itemKey, !isChecked);
        }}
        scaleTo={0.985}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: isChecked }}
        style={[
          styles.row,
          continuousCurve,
          { backgroundColor: color("surface"), overflow: "hidden" },
          scheme === "dark" && {
            borderLeftWidth: StyleSheet.hairlineWidth,
            borderRightWidth: StyleSheet.hairlineWidth,
            borderColor: color("border", 0.65),
          },
          firstInSection && styles.cardTop,
          firstInSection && scheme === "dark" && { borderTopWidth: StyleSheet.hairlineWidth },
          lastInSection && styles.cardBottom,
          lastInSection && scheme === "dark" && { borderBottomWidth: StyleSheet.hairlineWidth },
          !firstInSection && {
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: color("border"),
          },
        ]}
      >
        <View
          style={[
            styles.box,
            isChecked
              ? {
                  backgroundColor: color("diet"),
                  borderColor: color("diet"),
                }
              : { borderColor: color("textTertiary") },
          ]}
        >
          {isChecked ? (
            <CheckIcon size={14} strokeWidth={3} color={color("onAccent")} />
          ) : null}
        </View>
        <View style={styles.nameWrap}>
          <Text
            variant="body"
            tone={isChecked ? "textTertiary" : "text"}
            numberOfLines={2}
            ellipsizeMode="tail"
            style={[styles.itemName, isChecked ? styles.struck : undefined]}
          >
            {foodName(name)}
          </Text>
          {atHome ? (
            <View
              style={[styles.pantryTag, { backgroundColor: color("fill") }]}
            >
              <Text variant="caption" tone="textSecondary">
                At home
              </Text>
            </View>
          ) : null}
        </View>
        <Text
          variant="subhead"
          tone="textSecondary"
          numeric
          numberOfLines={2}
          ellipsizeMode="tail"
          style={styles.itemAmount}
        >
          {formatAmount(name, grams)}
        </Text>
      </PressableScale>
    </Animated.View>
  );
});

/** A week of groceries for the meal plan, by aisle, with items to tick off. */
export default function ShoppingListScreen() {
  const { color } = useColors();
  const router = useRouter();
  const plan = useMealPlan();
  const profile = useProfile();
  const [checkedRaw] = useMMKVString(SHOPPING_CHECKED_KEY, storage);
  const [hideChecked, setHideChecked] = useState(false);

  const travelPaused =
    profile.data?.travel?.active === true &&
    profile.data.travel.foodSetup !== "kitchen";
  const household = !profile.data?.travel?.active
    ? profile.data?.household
    : undefined;

  const sections = useMemo(
    () =>
      plan && !travelPaused
        ? buildShoppingList(
            plan,
            undefined,
            undefined,
            profile.data?.pantryStaples,
            {
              settings: household,
              userDiet: profile.data?.dietaryPreference,
              userAllergies: profile.data?.allergies,
              userCalories: profile.targets.calories,
            },
          )
        : [],
    [
      plan,
      travelPaused,
      profile.data?.pantryStaples,
      household,
      profile.data?.dietaryPreference,
      profile.data?.allergies,
      profile.targets.calories,
    ],
  );
  const checked = useMemo(
    () => (plan ? readChecked(checkedRaw, plan) : new Set<string>()),
    [plan, checkedRaw],
  );
  const total = useMemo(
    () => sections.reduce((n, s) => n + s.items.length, 0),
    [sections],
  );
  const { done, unmarkedPantryKeys } = useMemo(() => {
    let checkedCount = 0;
    const pantryKeys: string[] = [];
    for (const section of sections) {
      for (const item of section.items) {
        const isItemChecked = checked.has(item.key);
        if (isItemChecked) checkedCount += 1;
        else if (item.atHome) pantryKeys.push(item.key);
      }
    }
    return { done: checkedCount, unmarkedPantryKeys: pantryKeys };
  }, [sections, checked]);

  const rows = useMemo<ShoppingRow[]>(() => {
    const out: ShoppingRow[] = [];
    let visibleSectionIdx = 0;
    sections.forEach((section) => {
      const visibleItems = hideChecked
        ? section.items.filter((item) => !checked.has(item.key))
        : section.items;
      if (visibleItems.length === 0) return;

      out.push({
        kind: "aisle",
        key: `aisle-${section.aisle}`,
        aisle: section.aisle,
        firstSection: visibleSectionIdx === 0,
      });
      visibleSectionIdx += 1;

      visibleItems.forEach((item, i) => {
        out.push({
          kind: "item",
          key: item.key,
          name: item.name,
          grams: item.grams,
          atHome: Boolean(item.atHome),
          isChecked: checked.has(item.key),
          firstInSection: i === 0,
          lastInSection: i === visibleItems.length - 1,
        });
      });
    });
    return out;
  }, [sections, hideChecked, checked]);

  const handleToggleItem = useCallback(
    (key: string, nextChecked: boolean) => {
      if (!plan) return;
      haptic.light();
      setChecked(plan, key, nextChecked);
    },
    [plan],
  );

  const listHeader = useMemo(() => {
    if (!plan) return null;
    const progressRatio = total > 0 ? Math.min(1, done / total) : 0;
    return (
      <View style={styles.summaryWrap}>
        <Surface padding="md" style={styles.summaryCard}>
          <View style={styles.summaryTopRow}>
            <View style={[styles.dietPill, continuousCurve, { backgroundColor: color("diet", 0.16) }]}>
              <Text variant="overline" tone="diet">
                Groceries
              </Text>
            </View>
            <Text variant="caption" weight="700" numeric tone="textSecondary">
              {`${done} / ${total} checked`}
            </Text>
          </View>
          <Title variant="title1">Shopping list</Title>
          <Text variant="subhead" tone="textSecondary">
            {household?.enabled && household.partner
              ? `Next ${SHOPPING_DAYS} days · ${total} items (for you & ${household.partner.name})`
              : total === 1
                ? `Next ${SHOPPING_DAYS} days · ${total} item`
                : `Next ${SHOPPING_DAYS} days · ${total} items`}
          </Text>
          <View style={[styles.progressTrack, { backgroundColor: color("fill") }]}>
            <View
              style={[
                styles.progressFill,
                { width: `${Math.round(progressRatio * 100)}%`, backgroundColor: color("diet") },
              ]}
            />
          </View>
          {unmarkedPantryKeys.length > 0 || done > 0 || hideChecked ? (
            <View style={styles.summaryActions}>
              {unmarkedPantryKeys.length > 0 ? (
                <Button
                  variant="secondary"
                  size="sm"
                  haptics={false}
                  onPress={() => {
                    haptic.light();
                    setCheckedKeys(plan, unmarkedPantryKeys, true);
                  }}
                >
                  Mark at home
                </Button>
              ) : null}
              {done > 0 || hideChecked ? (
                <Button
                  variant="ghost"
                  size="sm"
                  haptics={false}
                  onPress={() => {
                    haptic.light();
                    setHideChecked((prev) => !prev);
                  }}
                >
                  {hideChecked ? "Show checked" : "Hide checked"}
                </Button>
              ) : null}
              {done > 0 ? (
                <Button
                  variant="ghost"
                  size="sm"
                  haptics={false}
                  onPress={() => {
                    haptic.light();
                    setHideChecked(false);
                    clearChecked();
                  }}
                >
                  Untick all
                </Button>
              ) : null}
            </View>
          ) : null}
        </Surface>
      </View>
    );
  }, [color, done, hideChecked, household, plan, total, unmarkedPantryKeys]);

  const listEmpty = useMemo(
    () =>
      hideChecked ? (
        <EmptyState
          icon={CheckIcon}
          title="Everything's ticked off"
          message={`All ${total} items for this plan are checked.`}
          actionLabel="Show checked"
          onAction={() => {
            haptic.light();
            setHideChecked(false);
          }}
        />
      ) : null,
    [hideChecked, total],
  );

  const budgetTips = plan?.budgetAnalysis?.costSavingTips;
  const listFooter = useMemo(
    () => (
      <View style={styles.footerBlock}>
        {budgetTips?.length ? (
          <View style={styles.section}>
            <Text variant="title2">Budget tips</Text>
            <View style={styles.tips}>
              {budgetTips.map((tip, idx) => (
                <View key={`tip-${idx}`} style={styles.tip}>
                  <Text
                    variant="body"
                    tone="textTertiary"
                    numeric
                    style={styles.tipNumber}
                  >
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
          Raw groceries for the dishes in your plan: rice and dal as dry weight, meat and fish before cooking. Salt and pinch-sized spices aren’t listed.
        </Text>
      </View>
    ),
    [budgetTips],
  );

  const renderItem = useCallback(
    ({ item: row }: LegendListRenderItemProps<ShoppingRow>) => {
      if (row.kind === "aisle") {
        return (
          <ShoppingAisleRow aisle={row.aisle} firstSection={row.firstSection} />
        );
      }
      return (
        <ShoppingItemRow
          itemKey={row.key}
          name={row.name}
          grams={row.grams}
          atHome={row.atHome}
          isChecked={row.isChecked}
          firstInSection={row.firstInSection}
          lastInSection={row.lastInSection}
          onToggle={handleToggleItem}
        />
      );
    },
    [handleToggleItem],
  );

  return (
    <SafeArea edges={["left", "right", "bottom"]} style={styles.screen}>
      {travelPaused ? (
        <View style={styles.empty}>
          <EmptyState
            icon={ShoppingBasketIcon}
            title="Grocery list paused while travelling"
            message="Home pantry and raw cooking groceries are hidden during Travel mode. Switch back home anytime to restore your home shopping list."
            actionLabel="Back home (restore home plans)"
            onAction={() => {
              disableTravelMode();
            }}
          />
        </View>
      ) : !plan || total === 0 ? (
        <View style={styles.empty}>
          <EmptyState
            icon={ShoppingBasketIcon}
            title="Nothing to buy yet"
            message="Make a meal plan and its groceries show up here."
            actionLabel="Generate meal plan"
            onAction={() => {
              router.replace("/app/(mealPlan)/generate");
            }}
          />
        </View>
      ) : (
        <AnimatedLegendList
          contentInsetAdjustmentBehavior="automatic"
          data={rows}
          keyExtractor={keyExtractor}
          getItemType={getItemType}
          itemLayoutAnimation={listLayout}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={listEmpty}
          renderItem={renderItem}
          ListFooterComponent={listFooter}
        />
      )}
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 0,
  },
  content: {
    paddingHorizontal: gutter,
    paddingBottom: space["3xl"],
  },
  summaryWrap: {
    marginBottom: space["2xl"],
  },
  summaryCard: {
    gap: space.sm,
  },
  summaryTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dietPill: {
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  progressTrack: {
    height: 6,
    borderRadius: radius.full,
    overflow: "hidden",
    marginTop: 2,
  },
  progressFill: {
    height: "100%",
    borderRadius: radius.full,
  },
  summaryActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.xs,
    paddingTop: space.xs,
  },
  sectionTop: {
    marginTop: space["2xl"],
  },
  aisleHeader: {
    marginBottom: space.sm,
  },
  cardTop: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  cardBottom: {
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
  footerBlock: {
    marginTop: space["2xl"],
    gap: space["2xl"],
  },
  section: {
    gap: space.sm,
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
    flexShrink: 0,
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
  nameWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.xs,
  },
  itemName: {
    flexShrink: 1,
  },
  itemAmount: {
    flexShrink: 1,
    maxWidth: "38%",
    textAlign: "right",
  },
  pantryTag: {
    paddingHorizontal: space.xs,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  empty: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: gutter,
  },
});
