import { addDays, format, isSameMonth } from "date-fns";
import { Stack, useRouter } from "expo-router";
import { Share2Icon, ShoppingBasketIcon } from "lucide-react-native";
import { Share, StyleSheet, View } from "react-native";
import EmptyMealPlan from "@/components/mealPlan/EmptyMealPlan";
import { RecipeTips } from "@/components/mealPlan/recipe/RecipeSteps";
import ShoppingRow from "@/components/mealPlan/ShoppingRow";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import ListSection from "@/components/ui/ListSection";
import RoundButton from "@/components/ui/RoundButton";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Text from "@/components/ui/Text";
import { formatAmount } from "@/lib/food/formatAmount";
import { clearChecked, setChecked, setCheckedKeys } from "@/lib/mealPlan/shoppingChecked";
import { SHOPPING_DAYS } from "@/lib/mealPlan/shoppingList";
import { AISLE_LABELS, shoppingListText } from "@/lib/mealPlan/shoppingText";
import useFoodName from "@/lib/mealPlan/useFoodName";
import useShoppingList from "@/lib/mealPlan/useShoppingList";
import { disableTravelMode } from "@/lib/travel/travelMode";
import { haptic } from "@/lib/ui/haptics";
import safeGoBack from "@/lib/ui/safeGoBack";
import { gutter, space } from "@/lib/ui/tokens";
import type { DietPlan } from "@/shared/plans";

/** FD-14: a week of groceries by aisle. What's ticked drops to the bottom. */
export default function ShoppingListScreen() {
  const list = useShoppingList();
  if (list.plan && list.total > 0) return <Groceries plan={list.plan} list={list} />;
  return (
    <ScreenMain edges={["bottom"]} style={styles.empty}>
      {list.plan || list.isPaused ? <NoGroceries isPaused={list.isPaused} /> : <EmptyMealPlan icon={ShoppingBasketIcon} />}
    </ScreenMain>
  );
}

function NoGroceries({ isPaused }: { isPaused: boolean }) {
  const router = useRouter();
  return isPaused ? (
    <EmptyState
      icon={ShoppingBasketIcon}
      title="Paused while you travel"
      message="Your list comes back when you're home again."
      actionLabel="I'm back home"
      onAction={() => {
        disableTravelMode();
      }}
    />
  ) : (
    <EmptyState
      icon={ShoppingBasketIcon}
      title="Nothing to buy"
      message="None of this week's meals are cooked at home."
      actionLabel="Back to your meals"
      onAction={() => {
        safeGoBack(router, "/app/(tabs)/diet");
      }}
    />
  );
}

function Groceries({ plan, list }: { plan: DietPlan; list: ReturnType<typeof useShoppingList> }) {
  const foodName = useFoodName();
  const { sections, checked, total, left, partner } = list;
  const items = sections.flatMap((section) => section.items);
  const bought = items.filter((item) => checked.has(item.key));
  const atHome = items.filter((item) => item.atHome && !checked.has(item.key)).map((item) => item.key);
  const dates = dateRange(new Date());

  const row = (item: (typeof items)[number]) => (
    <ShoppingRow
      key={item.key}
      name={foodName(item.name)}
      amount={formatAmount(item.name, item.grams)}
      isAtHome={item.atHome === true}
      isChecked={checked.has(item.key)}
      onToggle={() => {
        haptic.light();
        setChecked(plan, item.key, !checked.has(item.key));
      }}
    />
  );

  return (
    <ScreenMain edges={[]}>
      <Stack.Screen
        options={{
          headerRight:
            left === 0
              ? undefined
              : () => (
                  <RoundButton
                    icon={Share2Icon}
                    label="Share the list"
                    onPress={() => void Share.share({ message: shoppingListText(sections, checked, dates, foodName) })}
                  />
                ),
        }}
      />
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"], style: styles.content }}>
        <View style={styles.top}>
          <View style={styles.meta}>
            <Text variant="subhead" weight="500" tone="textSecondary" style={styles.dates}>
              {partner ? `${dates} · 2 people` : dates}
            </Text>
            <Text variant="subhead" weight="700" numeric accessibilityLiveRegion="polite">
              {left === 0 ? "All done" : `${left} of ${total} left`}
            </Text>
          </View>
          {atHome.length > 0 ? (
            <Button
              variant="secondary"
              size="sm"
              style={styles.home}
              onPress={() => {
                setCheckedKeys(plan, atHome, true);
              }}
            >
              {`Tick what's at home (${atHome.length})`}
            </Button>
          ) : null}
        </View>

        {sections.map(({ aisle, items: aisleItems }) => {
          const toBuy = aisleItems.filter((item) => !checked.has(item.key));
          return toBuy.length > 0 ? (
            <ListSection key={aisle} title={AISLE_LABELS[aisle]}>
              {toBuy.map(row)}
            </ListSection>
          ) : null;
        })}

        {bought.length > 0 ? (
          <View style={styles.bought}>
            <ListSection title="Ticked">{bought.map(row)}</ListSection>
            <Button variant="text" size="sm" onPress={clearChecked}>
              Untick all
            </Button>
          </View>
        ) : null}

        <RecipeTips title="Spend less" tips={plan.budgetAnalysis?.costSavingTips ?? []} />
        <Text variant="caption" tone="textSecondary" style={styles.note}>
          Amounts are raw: rice and dal dry, meat and fish before cooking. Salt and pinches of spice aren&apos;t listed.
        </Text>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

/** "19 to 25 Dec", or "29 Dec to 4 Jan" over a month's end. */
function dateRange(from: Date): string {
  const to = addDays(from, SHOPPING_DAYS - 1);
  return `${format(from, isSameMonth(from, to) ? "d" : "d MMM")} to ${format(to, "d MMM")}`;
}

const styles = StyleSheet.create({
  empty: { flex: 1, justifyContent: "center", paddingHorizontal: gutter },
  content: { paddingTop: space.sm, gap: space["2xl"] },
  top: { gap: space.md, paddingHorizontal: space.xs },
  meta: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md },
  dates: { flexShrink: 1 },
  home: { alignSelf: "flex-start" },
  bought: { gap: space.sm },
  note: { paddingHorizontal: space.xs },
});
