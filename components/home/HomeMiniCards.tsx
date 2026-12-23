import { useRouter } from "expo-router";
import { MinusIcon, PlusIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import StackRow from "@/components/ui/StackRow";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import LogWeightModal from "@/components/weight/LogWeightModal";
import { useProfile, useWeighIns } from "@/lib/db/hooks";
import { formatFluid, formatFluidParts, getDailyHydration, removeHydrationLog } from "@/lib/nutrition/hydration";
import useDayWater from "@/lib/nutrition/useDayWater";
import { weekWeightChange } from "@/lib/progress/trendWeight";
import usePlateau from "@/lib/progress/usePlateau";
import { useVisitTime } from "@/lib/progress/useProgress";
import { haptic } from "@/lib/ui/haptics";
import { radius, space } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useLargeText from "@/lib/ui/useLargeText";
import useColors from "@/lib/ui/useColors";
import { weightInUnit } from "@/lib/units/conversions";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { format } from "date-fns";
import { addWater, useQuickWaterMl, WaterSheet } from "./HomeWaterAdd";

/** Water: − takes back the last glass, + adds one. Hold + for other sizes. */
function WaterCard({ date }: { date: Date }) {
  const { color } = useColors();
  const { tint, ink } = useColorFamily("water");
  const isLarge = useLargeText();
  const { totalMl, targetMl, system } = useDayWater(date);
  const quickMl = useQuickWaterMl(system);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const total = formatFluidParts(totalMl, system);
  const target = formatFluidParts(targetMl, system);
  const glass = formatFluid(quickMl, system);
  // Show units clearly whenever logged and target differ (e.g. "250 ml / 3.3 L").
  const valueText = totalMl <= 0 ? "0" : total.unit === target.unit ? total.value : `${total.value} ${total.unit}`;

  const takeBack = () => {
    const day = format(date, "yyyy-MM-dd");
    const last = getDailyHydration(day).entries.at(0);
    if (last) removeHydrationLog(last.id, day);
  };

  return (
    <Surface padding="none" style={[styles.card, isLarge && styles.stacked]}>
      <View
        style={styles.text}
        accessible
        accessibilityLabel={`Water, ${total.value} ${total.unit} of ${target.value} ${target.unit}`}
      >
        <Text variant="caption" tone="textSecondary" numberOfLines={1}>
          Water
        </Text>
        <Text weight="800" numeric numberOfLines={1} adjustsFontSizeToFit>
          {valueText}
          <Text variant="caption" tone="textSecondary" numeric>{` / ${target.value} ${target.unit}`}</Text>
        </Text>
      </View>
      <PressableScale
        feedback="selection"
        disabled={totalMl <= 0}
        hitSlop={{ top: 10, bottom: 10, left: 6, right: 1 }}
        accessibilityRole="button"
        accessibilityLabel="Take back the last water"
        accessibilityState={{ disabled: totalMl <= 0 }}
        onPress={takeBack}
        style={[styles.button, { backgroundColor: color("fill") }]}
      >
        <MinusIcon size={16} strokeWidth={2.4} color={color(totalMl > 0 ? "text" : "textTertiary")} />
      </PressableScale>
      <PressableScale
        feedback="none"
        delayLongPress={350}
        hitSlop={{ top: 10, bottom: 10, left: 1, right: 6 }}
        accessibilityRole="button"
        accessibilityLabel={`Add ${glass} of water`}
        accessibilityHint="Hold for other amounts"
        accessibilityActions={[{ name: "longpress", label: "Other amounts" }]}
        onAccessibilityAction={({ nativeEvent }) => {
          if (nativeEvent.actionName === "longpress") setIsSheetOpen(true);
        }}
        onPress={() => {
          addWater(quickMl, date, system, targetMl, "home_quick");
        }}
        onLongPress={() => {
          haptic.medium();
          setIsSheetOpen(true);
        }}
        style={[styles.button, { backgroundColor: tint }]}
      >
        <PlusIcon size={16} strokeWidth={2.4} color={ink} />
      </PressableScale>
      <WaterSheet
        visible={isSheetOpen}
        date={date}
        system={system}
        targetMl={targetMl}
        onClose={() => {
          setIsSheetOpen(false);
        }}
      />
    </Surface>
  );
}

/** Weight and how the week went. Tap to log it; hold for Progress. */
function WeightCard() {
  const router = useRouter();
  const isLarge = useLargeText();
  const unit = useWeightUnit();
  const now = useVisitTime();
  const weighIns = useWeighIns();
  const profileKg = useProfile().data?.weight;
  const [isLogging, setIsLogging] = useState(false);
  const { plateau } = usePlateau();
  const steady = plateau ? `Steady for ${plateau.days} days. Normal.` : undefined;
  const kg = weighIns.at(-1)?.kg ?? profileKg;
  const change = weekWeightChange(weighIns, Math.max(now, weighIns.at(-1)?.at ?? 0));
  const shown = kg === undefined ? "–" : weightInUnit(kg, unit).toFixed(1);
  const changeShown = change === undefined ? undefined : weightInUnit(Math.abs(change), unit).toFixed(1);
  const changeText =
    changeShown === undefined || change === undefined
      ? undefined
      : `${change === 0 ? "" : change < 0 ? "−" : "+"}${changeShown} this wk`;

  return (
    <>
      <PressableScale
        feedback="light"
        accessibilityRole="button"
        accessibilityLabel={`Weight, ${shown} ${unit}${changeText ? `, ${changeText.replace("−", "minus ").replace("wk", "week")}` : ""}${steady ? `. ${steady}` : ""}`}
        accessibilityHint="Log today's weight. Hold for your progress"
        onPress={() => {
          setIsLogging(true);
        }}
        onLongPress={() => {
          haptic.medium();
          router.push("/app/(home)/progress");
        }}
        style={isLarge ? null : styles.grow}
      >
        <Surface padding="none" style={[styles.card, styles.weight, isLarge && styles.stacked]}>
          <View style={styles.weightTop}>
            <Text variant="caption" tone="textSecondary">
              Weight
            </Text>
            {changeText ? (
              <Text variant="caption" weight="700" tone="textSecondary" numeric numberOfLines={1}>
                {changeText}
              </Text>
            ) : null}
          </View>
          <Text weight="800" numeric numberOfLines={1}>
            {shown}
            <Text variant="caption" tone="textSecondary">{` ${unit}`}</Text>
          </Text>
          {steady ? (
            <Text variant="caption" tone="textSecondary" numeric>
              {steady}
            </Text>
          ) : null}
        </Surface>
      </PressableScale>
      <LogWeightModal visible={isLogging} setVisible={setIsLogging} />
    </>
  );
}

/** Water and weight, one tap each. Weight only for today: it is always "now". */
export default function HomeMiniCards({ date, isToday }: { date: Date; isToday: boolean }) {
  return (
    <StackRow gap={10}>
      <WaterCard date={date} />
      {isToday ? <WeightCard /> : null}
    </StackRow>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  card: {
    flex: 1,
    minWidth: 0,
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    borderRadius: radius.md,
    paddingVertical: space.md,
    paddingStart: space.md,
    paddingEnd: space.sm,
  },
  // One under the other: as tall as its text.
  stacked: { flexGrow: 0, flexShrink: 0, flexBasis: "auto" },
  text: { flex: 1, minWidth: 0 },
  button: { width: 34, height: 34, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
  weight: { flexDirection: "column", alignItems: "stretch", justifyContent: "center", gap: 0, paddingEnd: space.md },
  weightTop: { flexDirection: "row", justifyContent: "space-between", gap: space.xs },
});
