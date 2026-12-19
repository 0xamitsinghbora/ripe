import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { DumbbellIcon, MinusIcon, PlusIcon, type LucideIcon } from "lucide-react-native";
import Chip from "@/components/ui/Chip";
import IconTile from "@/components/ui/IconTile";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { experienceFromPushups } from "@/lib/body/assessBody";
import { countForBand, MAX_PUSHUPS, pushupBand, pushupLevel, pushupRanges } from "@/lib/onboarding/pushups";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { clamp } from "@/shared/math";
import OnboardingStep from "../../OnboardingStep";

function RoundButton({ icon: Icon, label, disabled, onPress }: { icon: LucideIcon; label: string; disabled: boolean; onPress: () => void }) {
  const { color } = useColors();
  return (
    <PressableScale
      feedback="selection"
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={[styles.round, { backgroundColor: color("fill") }]}
    >
      <Icon size={22} strokeWidth={2.4} color={color(disabled ? "textTertiary" : "text")} />
    </PressableScale>
  );
}

/**
 * How many push-ups in a row, right now. Years in a gym can be years of
 * chatting; push-ups can be tried on the spot. Only the band is saved.
 */
export default function OnboardingPushups() {
  const { data, setData } = useOnboardingContext();
  const sex = data.sex ?? "male";
  const isAnswered = data.pushups !== undefined;
  const [count, setCount] = useState(data.pushups === undefined ? 0 : countForBand(sex, data.pushups));

  const save = (next: number) => {
    const value = clamp(next, 0, MAX_PUSHUPS);
    const band = pushupBand(sex, value);
    setCount(value);
    setData((prev) => ({ ...prev, pushups: band, resistanceTrainingExperience: experienceFromPushups(band) }));
  };
  const level = pushupLevel(sex, count);

  return (
    <OnboardingStep
      title="How many push-ups can you do in a row?"
      description="Proper ones, no rest. Not sure? Try now, we'll wait."
    >
      <View style={styles.container}>
        <View style={styles.counter}>
          <RoundButton
            icon={MinusIcon}
            label="One fewer push-up"
            disabled={count === 0}
            onPress={() => {
              save(count - 1);
            }}
          />
          <Text
            variant="hero"
            numeric
            tone={isAnswered ? "text" : "textTertiary"}
            style={styles.count}
            accessibilityLiveRegion="polite"
          >
            {count}
          </Text>
          <RoundButton
            icon={PlusIcon}
            label="One more push-up"
            disabled={count === MAX_PUSHUPS}
            onPress={() => {
              save(count + 1);
            }}
          />
        </View>
        <View style={styles.ranges}>
          {pushupRanges(sex).map((range) => (
            <Chip
              key={range.label}
              label={range.label}
              accessibilityRole="radio"
              accessibilityLabel={`${range.label} push-ups`}
              selected={isAnswered && count >= range.min && count <= range.max}
              onPress={() => {
                save(range.min);
              }}
              style={styles.range}
            />
          ))}
        </View>
        {isAnswered ? (
          <Surface padding="md" style={styles.level}>
            <IconTile family="train" icon={DumbbellIcon} size={40} />
            <View style={styles.levelText}>
              <Text weight="700">{level.name}</Text>
              <Text variant="caption" tone="textSecondary">
                {level.meaning}
              </Text>
            </View>
          </Surface>
        ) : null}
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.xl, paddingTop: space.lg },
  counter: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.lg },
  count: { minWidth: 120, textAlign: "center" },
  round: { width: 56, height: 56, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
  ranges: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: space.sm },
  range: { paddingHorizontal: space.md },
  level: { flexDirection: "row", alignItems: "center", gap: space.md },
  levelText: { flex: 1, minWidth: 0, gap: 2 },
});
