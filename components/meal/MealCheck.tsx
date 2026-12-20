import { PencilIcon, XIcon } from "lucide-react-native";
import { useState } from "react";
import { ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MacroLine from "@/components/nutrition/MacroLine";
import AnimatedNumber from "@/components/ui/AnimatedNumber";
import Button from "@/components/ui/Button";
import LightStatusBar from "@/components/ui/LightStatusBar";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { useProfile } from "@/lib/db/hooks";
import { moveMeal } from "@/lib/db/repositories/mealRepository";
import { mealTypeLabel } from "@/lib/meal/mealTypes";
import getColor from "@/lib/ui/getColor";
import { gutter, minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { formatTime } from "@/lib/units/temporal";
import { dayRollover, type Meal } from "@/shared/domain";
import AnalysingStatus from "./AnalysingStatus";
import MealFoods, { type MealFood } from "./MealFoods";
import MealImage from "./MealImage";
import MealQuestion from "./MealQuestion";
import MealWhenSheet from "./MealWhenSheet";
import PhotoItemOverlay from "./PhotoItemOverlay";
import useMealActions from "./useMealActions";
import { formatInteger } from "@/shared/math";

const MAX_PHOTO = 300;
/** The sheet covers the photo's last bit, so its corners sit on the picture. */
const OVERLAP = 30;

type Props = {
  photoUri?: string;
  /** Undefined while the photo is being read. */
  ready?: { meal: Meal; foods: MealFood[] };
  onDone: () => void;
};

/** A photo just taken: the foods Ripe saw, portions to nudge, and one button to keep it. */
export default function MealCheck({ photoUri, ready, onDone }: Props) {
  const { color } = useColors();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const [photoSize, setPhotoSize] = useState<{ width: number; height: number }>();
  // A short phone keeps room for the foods.
  const photoHeight = Math.min(MAX_PHOTO, window.height * 0.32);
  const white = getColor("white", 0.9, "dark");

  return (
    <View style={[styles.screen, { backgroundColor: color("bg") }]}>
      {photoUri ? <LightStatusBar /> : null}
      {photoUri ? (
        <View style={{ height: photoHeight }}>
          <MealImage
            photoUri={photoUri}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            onLoad={({ source }) => {
              setPhotoSize({ width: source.width, height: source.height });
            }}
          />
          <PhotoItemOverlay items={ready?.foods ?? []} photo={photoSize} />
        </View>
      ) : (
        <View style={{ height: insets.top + minTouch + space.lg }} />
      )}
      <ScrollView
        showsVerticalScrollIndicator={false}
        style={[styles.sheet, photoUri ? styles.over : null, { backgroundColor: color("bg") }]}
        contentContainerStyle={styles.content}
      >
        {ready ? <CheckContent meal={ready.meal} foods={ready.foods} /> : <AnalysingStatus />}
      </ScrollView>

      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Close"
        onPress={onDone}
        style={[styles.close, { top: insets.top + space.sm, backgroundColor: white }]}
      >
        <XIcon size={18} strokeWidth={2.4} color={getColor("black", undefined, "dark")} />
      </PressableScale>

      {ready?.meal.totalMacros ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + space.md, backgroundColor: color("bg") }]}>
          <View style={styles.total}>
            <AnimatedNumber variant="title2" value={Math.round(ready.meal.totalMacros.calories)} suffix=" kcal" />
            <MacroLine macros={ready.meal.totalMacros} />
          </View>
          <Button size="lg" onPress={onDone}>
            {`Log ${formatInteger(ready.meal.totalMacros.calories)} kcal`}
          </Button>
        </View>
      ) : null}
    </View>
  );
}

function CheckContent({ meal, foods }: { meal: Meal; foods: MealFood[] }) {
  const { color } = useColors();
  const rollover = dayRollover(useProfile().data);
  const [isMoving, setIsMoving] = useState(false);
  const mealType = meal.mealType ?? "snack";
  const slot = mealTypeLabel(mealType, rollover);
  const { selectAlternative } = useMealActions(meal.id, slot);

  return (
    <>
      <View style={styles.head}>
        <Text variant="title2" accessibilityRole="header" numeric style={styles.grow}>
          {`${slot} · ${formatTime(meal.createdAt)}`}
        </Text>
        <PressableScale
          hitSlop={14}
          accessibilityRole="button"
          accessibilityLabel="Change the meal or time"
          onPress={() => {
            setIsMoving(true);
          }}
          style={styles.change}
        >
          <PencilIcon size={14} color={color("textSecondary")} />
          <Text variant="caption" tone="textSecondary">
            Change
          </Text>
        </PressableScale>
      </View>
      <MealFoods foods={foods} editable />
      {meal.unmatched?.length ? (
        <Text variant="caption" tone="textSecondary">
          {`Not counted, because we have no numbers for it: ${meal.unmatched.join(", ")}.`}
        </Text>
      ) : null}
      <MealQuestion
        name={meal.name ?? "this"}
        foods={foods}
        alternatives={meal.alternatives}
        confidence={meal.confidence}
        onAlternative={selectAlternative}
      />
      <MealWhenSheet
        visible={isMoving}
        when={{ mealType, createdAt: meal.createdAt }}
        onClose={() => {
          setIsMoving(false);
        }}
        onSave={(when) => {
          moveMeal(meal.id, when);
          setIsMoving(false);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  sheet: { flex: 1 },
  content: { paddingHorizontal: gutter, paddingTop: space.lg, paddingBottom: space.lg, gap: 14 },
  over: {
    marginTop: -OVERLAP,
    borderTopLeftRadius: OVERLAP,
    borderTopRightRadius: OVERLAP,
  },
  close: {
    position: "absolute",
    start: gutter,
    width: minTouch,
    height: minTouch,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  head: { flexDirection: "row", alignItems: "center", gap: space.md },
  grow: { flex: 1, minWidth: 0 },
  change: { flexDirection: "row", alignItems: "center", gap: 6 },
  footer: { paddingHorizontal: gutter, paddingTop: space.sm, gap: space.md },
  total: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: space.sm },
});
