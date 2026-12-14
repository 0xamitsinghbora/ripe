import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import assessBody, { getLookOptions, type BodyFacts, type LookKey } from "@/lib/body/assessBody";
import { getAvatar } from "@/lib/body/avatars";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { StyleSheet, View } from "react-native";
import FilledImage from "./FilledImage";

type Props = {
  data: BodyFacts;
  selected?: LookKey;
  onSelect: (key: LookKey) => void;
};

/**
 * Pictures to point at: which body is closest to yours? Every body type,
 * leanest first, named by what you can see (abs, flat stomach, belly) rather
 * than by a verdict like "fit" or "heavy", which people pick by wish.
 */
const LOOK_COPY: Record<"male" | "female", Record<LookKey, { name: string; hint: string }>> = {
  male: {
    ultra_lean: { name: "Abs show", hint: "Muscle lines, very little fat" },
    lean: { name: "Abs show", hint: "Muscle lines, very little fat" },
    fit: { name: "Flat stomach", hint: "No belly, no abs" },
    average: { name: "Small belly", hint: "Soft around the waist" },
    obese: { name: "Big belly", hint: "Round belly, full chest and arms" },
    severely_obese: { name: "Big belly", hint: "Round belly, full chest and arms" },
  },
  female: {
    ultra_lean: { name: "Very thin", hint: "Thin arms and legs, flat stomach" },
    lean: { name: "Slim", hint: "Flat stomach, slim thighs" },
    fit: { name: "Slim", hint: "Flat stomach, slim thighs" },
    average: { name: "Soft stomach", hint: "Soft waist, gentle lower-belly curve" },
    obese: { name: "Round belly", hint: "Full arms, belly and thighs" },
    severely_obese: { name: "Round belly", hint: "Full arms, belly and thighs" },
  },
};

export default function LookGrid({ data, selected, onSelect }: Props) {
  const { color } = useColors();
  const sex = data.sex ?? "male";
  // Without the picture itself, so the bodies don't change under the finger.
  const { muscle } = assessBody({ ...data, look: undefined });
  const looks = getLookOptions(data, selected);

  return (
    <View style={styles.grid} accessibilityRole="radiogroup">
      {looks.map((key) => {
        const isSelected = key === selected;
        return (
          <PressableScale
            key={key}
            feedback="selection"
            onPress={() => {
              onSelect(key);
            }}
            accessibilityRole="radio"
            accessibilityState={{ checked: isSelected }}
            accessibilityLabel={`${LOOK_COPY[sex][key].name}. ${LOOK_COPY[sex][key].hint}`}
            style={[
              styles.card,
              {
                backgroundColor: color("fill"),
                borderColor: isSelected ? color("accent") : color("fill"),
              },
            ]}
          >
            <FilledImage source={getAvatar(sex, key, muscle).source} style={styles.image} />
            <View style={styles.caption}>
              <Text variant="subhead" weight={isSelected ? "700" : "500"} style={styles.centered}>
                {LOOK_COPY[sex][key].name}
              </Text>
              <Text variant="caption" tone="textSecondary" style={styles.centered}>
                {LOOK_COPY[sex][key].hint}
              </Text>
            </View>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // Two big cards a row: three across were too small to tell apart.
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    columnGap: space.md,
    rowGap: space.md,
  },
  card: {
    width: "47%",
    borderRadius: radius.lg,
    borderWidth: 3,
    overflow: "hidden",
  },
  image: {
    width: "100%",
    aspectRatio: 0.8,
    overflow: "hidden",
  },
  caption: {
    paddingVertical: space.sm,
    paddingHorizontal: space.sm,
  },
  centered: {
    textAlign: "center",
  },
});
