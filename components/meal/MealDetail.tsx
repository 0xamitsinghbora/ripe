import { ChartBarIcon, ChevronLeftIcon, ClockIcon, EllipsisIcon, PencilIcon, RepeatIcon, StarIcon, Trash2Icon, type LucideIcon } from "lucide-react-native";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MacroCard from "@/components/nutrition/MacroCard";
import IconTile from "@/components/ui/IconTile";
import Popover from "@/components/ui/Popover";
import LightStatusBar from "@/components/ui/LightStatusBar";
import PressableScale from "@/components/ui/PressableScale";
import Stepper from "@/components/ui/Stepper";
import StackRow from "@/components/ui/StackRow";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useProfile } from "@/lib/db/hooks";
import { MAX_SERVINGS, MIN_SERVINGS, moveMeal, setMealServings } from "@/lib/db/repositories/mealRepository";
import { mealTypeLabel } from "@/lib/meal/mealTypes";
import getColor from "@/lib/ui/getColor";
import safeGoBack from "@/lib/ui/safeGoBack";
import { gutter, minTouch, radius, shadowFor, space } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useColors from "@/lib/ui/useColors";
import { formatLocalDate, formatTime } from "@/lib/units/temporal";
import { dayRollover, type Macros, type Meal } from "@/shared/domain";
import MealFoods, { type MealFood } from "./MealFoods";
import MealImage from "./MealImage";
import { mealSlot } from "./mealSlot";
import MealWhenSheet from "./MealWhenSheet";
import useMealActions from "./useMealActions";
import { formatInteger } from "@/shared/math";

const MAX_PHOTO = 240;
const BAND_HEIGHT = 120;
const SERVINGS_STEP = 0.5;

type Props = { meal: Meal; macros: Macros; foods: MealFood[] };

/** A meal already logged: what it was, what it came to, and what to do with it. */
export default function MealDetail({ meal, macros, foods }: Props) {
  const router = useRouter();
  const { color, scheme } = useColors();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const rollover = dayRollover(useProfile().data);
  const [isMoving, setIsMoving] = useState(false);
  const mealType = meal.mealType ?? "snack";
  const slot = mealTypeLabel(mealType, rollover);
  const look = mealSlot(mealType);
  const { tint } = useColorFamily(look.family);
  const { logAgain, saveAsUsual, remove } = useMealActions(meal.id, slot);
  const hasPhoto = Boolean(meal.photoUri ?? meal.photoId);
  const servings = meal.servings ?? 1;
  const when = [slot, `${formatLocalDate(meal.createdAt, { weekday: "long" })}, ${formatTime(meal.createdAt)}`].join(" · ");

  const round = { backgroundColor: getColor("white", 0.9, "dark"), boxShadow: shadowFor("card", scheme) };
  const ink = getColor("black", undefined, "dark");

  const action = (Glyph: LucideIcon, label: string, onPress: () => void) => (
    <PressableScale
      feedback="light"
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.action, { backgroundColor: color("fill") }]}
    >
      <Glyph size={18} color={color("text")} />
      <Text variant="caption" weight="700">
        {label}
      </Text>
    </PressableScale>
  );

  return (
    <View style={[styles.screen, { backgroundColor: color("bg") }]}>
      {hasPhoto ? <LightStatusBar /> : null}
      {hasPhoto ? (
        <MealImage
          photoUri={meal.photoUri}
          photoId={meal.photoId}
          contentFit="cover"
          style={{ height: Math.min(MAX_PHOTO, window.height * 0.3) }}
        />
      ) : (
          <View style={[styles.band, { paddingTop: insets.top, height: insets.top + BAND_HEIGHT, backgroundColor: tint }]}>
            <IconTile family={look.family} icon={look.icon} size={72} />
          </View>
      )}
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + space["2xl"] }}>
        <View style={styles.content}>
          <View>
            <Text variant="caption" tone="textSecondary" numeric>
              {when}
              {meal.estimated ? (
                <Text variant="caption" weight="600" tone="textSecondary">
                  {" · Estimated"}
                </Text>
              ) : null}
            </Text>
            <Text variant="title1" weight="800" accessibilityRole="header">
              {meal.name}
            </Text>
            <Text variant="title2" numeric>
              {`${formatInteger(macros.calories)} kcal`}
            </Text>
          </View>
          <StackRow>
            <MacroCard family="protein" label="Protein" value={macros.protein} />
            <MacroCard family="carbs" label="Carbs" value={macros.carbs} />
            <MacroCard family="fat" label="Fat" value={macros.fat} />
          </StackRow>
          <View style={styles.macros}>
            {action(PencilIcon, "Fix", () => {
              router.push({ pathname: "/app/(meal)/fix-meal", params: { mealId: meal.id } });
            })}
            {action(RepeatIcon, "Log again", logAgain)}
            {action(ChartBarIcon, "Nutrients", () => {
              router.push({ pathname: "/app/(meal)/mealNutrients", params: { mealId: meal.id } });
            })}
          </View>
          <MealFoods foods={foods} />
          {meal.unmatched?.length ? (
            <Text variant="caption" tone="textSecondary">
              {`Not counted, because we have no numbers for it: ${meal.unmatched.join(", ")}. Tap Fix to say it another way.`}
            </Text>
          ) : null}
          {foods.length > 1 ? (
            <Surface padding="md" style={styles.servings}>
              <View style={styles.grow}>
                <Text weight="600">Whole meal</Text>
                <Text variant="caption" tone="textSecondary">
                  Had more or less of everything
                </Text>
              </View>
              <Stepper
                value={servings}
                min={MIN_SERVINGS}
                max={MAX_SERVINGS}
                label={`${Number.isInteger(servings) ? servings : servings.toFixed(1)}×`}
                accessibilityLabel="Whole meal amount"
                onDecrement={() => {
                  setMealServings(meal.id, Math.max(MIN_SERVINGS, servings - SERVINGS_STEP));
                }}
                onIncrement={() => {
                  setMealServings(meal.id, Math.min(MAX_SERVINGS, servings + SERVINGS_STEP));
                }}
              />
            </Surface>
          ) : null}
        </View>
      </ScrollView>

      <View pointerEvents="box-none" style={[styles.controls, { top: insets.top + space.sm }]}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => {
            safeGoBack(router);
          }}
          style={[styles.round, round]}
        >
          <ChevronLeftIcon size={20} strokeWidth={2.25} color={ink} />
        </PressableScale>
        <Popover
          width={220}
          trigger={
            <PressableScale accessibilityRole="button" accessibilityLabel="More options" style={[styles.round, round]}>
              <EllipsisIcon size={20} strokeWidth={2.25} color={ink} />
            </PressableScale>
          }
          options={[
            {
              Icon: ClockIcon,
              text: "Change meal or time",
              onPress: () => {
                setIsMoving(true);
              },
            },
            {
              Icon: StarIcon,
              text: "Save as usual meal",
              onPress: () => {
                saveAsUsual(meal.name);
              },
            },
            { Icon: Trash2Icon, text: "Delete meal", onPress: remove },
          ]}
        />
      </View>
      <MealWhenSheet
        visible={isMoving}
        when={{ mealType, createdAt: meal.createdAt }}
        onClose={() => {
          setIsMoving(false);
        }}
        onSave={(to) => {
          moveMeal(meal.id, to);
          setIsMoving(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  band: { alignItems: "center", justifyContent: "center" },
  content: { paddingHorizontal: gutter, paddingTop: space.lg, gap: 14 },
  macros: { flexDirection: "row", gap: space.sm },
  action: {
    flex: 1,
    minWidth: 0,
    minHeight: 60,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
  },
  servings: { flexDirection: "row", alignItems: "center", gap: space.md },
  grow: { flex: 1, minWidth: 0 },
  controls: {
    position: "absolute",
    start: 0,
    end: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: gutter,
  },
  round: { width: minTouch, height: minTouch, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
});
