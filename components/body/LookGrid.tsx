import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import assessBody, { type BodyFacts, type LookKey } from "@/lib/body/assessBody";
import { getAvatar } from "@/lib/body/avatars";
import { useTranslation } from "@/lib/i18n";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { Image, StyleSheet, View } from "react-native";

const LOOKS: LookKey[] = [
  "ultra_lean",
  "lean",
  "fit",
  "average",
  "obese",
  "severely_obese",
];

type Props = {
  data: BodyFacts;
  selected?: LookKey;
  onSelect: (key: LookKey) => void;
};

/** Pictures to point at: which body is closest to yours? */
export default function LookGrid({ data, selected, onSelect }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  const sex = data.sex ?? "male";
  // Without the picture itself, so the bodies don't change under the finger.
  const { muscle } = assessBody({ ...data, look: undefined });

  return (
    <View style={styles.grid} accessibilityRole="radiogroup">
      {LOOKS.map((key) => {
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
            accessibilityLabel={t(`look.options.${key}`)}
            style={[
              styles.card,
              {
                backgroundColor: color("fill"),
                borderColor: isSelected ? color("accent") : color("fill"),
              },
            ]}
          >
            <Image
              source={getAvatar(sex, key, muscle).source}
              style={styles.image}
              resizeMode="cover"
            />
            <View style={styles.caption}>
              <Text variant="caption" weight={isSelected ? "700" : "500"} style={styles.centered}>
                {t(`look.options.${key}`)}
              </Text>
            </View>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: space.md,
  },
  card: {
    width: "48%",
    borderRadius: radius.lg,
    borderWidth: 3,
    overflow: "hidden",
  },
  image: {
    width: "100%",
    height: 200,
  },
  caption: {
    paddingVertical: space.xs,
    paddingHorizontal: space.sm,
  },
  centered: {
    textAlign: "center",
  },
});
