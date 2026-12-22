import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import MacroCard from "@/components/nutrition/MacroCard";
import AnimatedNumber from "@/components/ui/AnimatedNumber";
import PressableScale from "@/components/ui/PressableScale";
import ProgressRing from "@/components/ui/ProgressRing";
import StackRow from "@/components/ui/StackRow";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useProfile } from "@/lib/db/hooks";
import { isGoodDay } from "@/lib/home/greeting";
import { dayTargetNote } from "@/lib/nutrition/dayTargetNote";
import { withCalories } from "@/lib/nutrition/rebalanceMacros";
import { useDayCalorieTarget } from "@/lib/nutrition/useDayCalorieTarget";
import { space } from "@/lib/ui/tokens";
import type { Macros } from "@/shared/domain";
import { formatNumber } from "@/shared/math";

type Props = {
  totalMacros: Macros;
  /** The day shown (local midnight). */
  date: Date;
  /** Nothing logged ever: only the target, no macros yet. */
  isFirstDay?: boolean;
  /** After 9 PM: a day close to target gets a kind word. */
  isLate?: boolean;
};

/** What is left of the day, the share eaten, and the three macros. Opens the day's nutrients. */
export default function HomeDailySummary({ totalMacros, date, isFirstDay = false, isLate = false }: Props) {
  const router = useRouter();
  const { targets } = useProfile();
  const dayTarget = useDayCalorieTarget(date.getTime());
  const target = Math.round(dayTarget.calories);
  const shownTargets = target !== Math.round(targets.calories) ? withCalories(targets, target) : targets;
  const left = target - Math.round(totalMacros.calories);
  const ratio = target > 0 ? totalMacros.calories / target : 0;
  const percent = Math.round(ratio * 100);
  const note = dayTargetNote(dayTarget);
  const label = isFirstDay
    ? "kcal to eat today"
    : isLate && isGoodDay(totalMacros.calories, target)
      ? `kcal ${left < 0 ? "over" : "left"} · a good day`
      : left < 0
        ? `kcal over ${formatNumber(target)}`
        : `kcal left of ${formatNumber(target)}`;

  const hero = (
    <View style={styles.hero}>
      <View style={styles.numbers}>
        <AnimatedNumber variant="display" value={Math.abs(left)} numberOfLines={1} adjustsFontSizeToFit />
        <Text variant="subhead" weight="500" tone="textSecondary" numeric>
          {label}
        </Text>
        {note ? (
          <Text variant="caption" tone="textSecondary" numeric>
            {note}
          </Text>
        ) : null}
      </View>
      <ProgressRing progress={ratio} size={92} strokeWidth={9}>
        {/* The ring doesn't grow with the text. */}
        <Text weight="800" numeric maxFontSizeMultiplier={1.2}>
          {`${percent}%`}
        </Text>
        <Text variant="caption" tone="textSecondary" maxFontSizeMultiplier={1.2}>
          eaten
        </Text>
      </ProgressRing>
    </View>
  );

  if (isFirstDay) return <Surface padding="lg">{hero}</Surface>;

  return (
    <Surface padding="lg">
      <PressableScale
        scaleTo={0.99}
        accessibilityRole="button"
        accessibilityLabel={`${formatNumber(Math.abs(left))} ${label}, ${percent}% eaten${note ? `. ${note}` : ""}`}
        accessibilityHint="Shows all nutrients"
        onPress={() => {
          router.push({ pathname: "/app/(home)/nutrients", params: { day: String(date.getTime()) } });
        }}
        style={styles.content}
      >
        {hero}
        <StackRow>
          <MacroCard family="protein" label="Protein" value={totalMacros.protein} target={shownTargets.protein} />
          <MacroCard family="carbs" label="Carbs" value={totalMacros.carbs} target={shownTargets.carbs} />
          <MacroCard family="fat" label="Fat" value={totalMacros.fat} target={shownTargets.fat} />
        </StackRow>
      </PressableScale>
    </Surface>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.lg },
  hero: { flexDirection: "row", alignItems: "center", gap: space.md },
  numbers: { flex: 1, minWidth: 0, gap: 2 },
});
