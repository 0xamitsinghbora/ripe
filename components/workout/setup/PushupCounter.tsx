import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { DumbbellIcon, MinusIcon, PlusIcon } from "lucide-react-native";
import Chip from "@/components/ui/Chip";
import IconTile from "@/components/ui/IconTile";
import RoundButton from "@/components/ui/RoundButton";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { countForBand, MAX_PUSHUPS, pushupBand, pushupLevel, pushupRanges, type PushupBand } from "@/lib/onboarding/pushups";
import { space } from "@/lib/ui/tokens";
import { clamp } from "@/shared/math";
import type { ProfileData } from "@/shared/domain";

type Props = {
  sex: ProfileData["sex"];
  /** The saved band; undefined until answered. */
  value: PushupBand | undefined;
  onChange: (band: PushupBand) => void;
};

/** A push-up count with − and +, quick ranges, and what it means for the workouts. */
export default function PushupCounter({ sex, value, onChange }: Props) {
  const isAnswered = value !== undefined;
  const [count, setCount] = useState(value === undefined ? 0 : countForBand(sex, value));

  const save = (next: number) => {
    const clamped = clamp(next, 0, MAX_PUSHUPS);
    setCount(clamped);
    onChange(pushupBand(sex, clamped));
  };
  const level = pushupLevel(sex, count);

  return (
    <View style={styles.container}>
      <View style={styles.counter}>
        <RoundButton
          icon={MinusIcon}
          label="One fewer push-up"
          size={56}
          variant="fill"
          feedback="selection"
          disabled={count === 0}
          onPress={() => {
            save(count - 1);
          }}
        />
        <Text
          variant="hero"
          numeric
          tone={isAnswered ? "text" : "textTertiary"}
          accessibilityLabel={isAnswered ? `${count} push-ups` : "Not selected yet"}
          style={styles.count}
          accessibilityLiveRegion="polite"
        >
          {isAnswered ? count : "—"}
        </Text>
        <RoundButton
          icon={PlusIcon}
          label="One more push-up"
          size={56}
          variant="fill"
          feedback="selection"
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
  );
}

const styles = StyleSheet.create({
  container: { gap: space.xl, paddingTop: space.lg },
  counter: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.lg },
  count: { minWidth: 120, textAlign: "center" },
  ranges: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: space.sm },
  range: { paddingHorizontal: space.md },
  level: { flexDirection: "row", alignItems: "center", gap: space.md },
  levelText: { flex: 1, minWidth: 0, gap: 2 },
});
