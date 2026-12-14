import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeOut, ReduceMotion } from "react-native-reanimated";
import { ChevronDownIcon, ChevronUpIcon } from "lucide-react-native";
import Chip from "@/components/ui/Chip";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { listLayout } from "@/lib/ui/motion";
import { haptic } from "@/lib/ui/haptics";
import { duration, minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { PANTRY_STAPLES, type PantryStaple } from "@/shared/domain";
import { PANTRY_CATEGORY_ORDER, PANTRY_SECTIONS } from "@/shared/plans/pantry";
import { toggleInOrder } from "@/lib/utils/toggleInOrder";

const sectionEntering = FadeIn.duration(duration.fast).reduceMotion(ReduceMotion.System);
const sectionExiting = FadeOut.duration(duration.fast).reduceMotion(ReduceMotion.System);

type Props = {
  value: PantryStaple[];
  onChange: (staples: PantryStaple[]) => void;
};

/**
 * Optional quick-pick of atta, rice, dals, millets and oils already at home
 *. Collapsed when empty so the kitchen step stays one tap unless expanded.
 */
const PANTRY_CATEGORY_LABELS: Record<string, string> = {
  atta_grains: "Atta & grains",
  rice: "Rice",
  dals: "Dals & pulses",
  oils: "Oils & ghee",
};

const PANTRY_STAPLE_LABELS: Record<PantryStaple, string> = {
  atta: "Chakki atta",
  millets: "Jowar / bajra / ragi",
  besan: "Besan",
  oats: "Oats",
  white_rice: "Sona masoori / white rice",
  brown_rice: "Brown rice",
  toor_dal: "Toor / arhar dal",
  moong_dal: "Moong dal",
  masoor_dal: "Masoor dal",
  chana: "Chana / kabuli",
  rajma: "Rajma",
  mustard_oil: "Mustard oil",
  groundnut_oil: "Groundnut oil",
  coconut_oil: "Coconut oil",
  sesame_oil: "Gingelly / til oil",
  ghee: "Desi ghee",
  olive_oil: "Olive oil",
};

export default function PantryPicker({ value, onChange }: Props) {
  const { color } = useColors();
  const [open, setOpen] = useState(value.length > 0);

  const toggle = (staple: PantryStaple) => {
    haptic.selection();
    onChange(toggleInOrder(PANTRY_STAPLES, value, staple));
  };

  return (
    <Animated.View layout={listLayout} style={styles.wrap}>
      <PressableScale
        onPress={() => {
          haptic.selection();
          setOpen((v) => !v);
        }}
        scaleTo={0.985}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={[styles.headerRow, { backgroundColor: color("fill"), borderColor: color("fill") }]}
      >
        <View style={styles.headerText}>
          <Text variant="subhead" weight="600">
            Staples already at home (optional)
          </Text>
          <Text variant="caption" tone="textSecondary">
            {value.length > 0
              ? value.length === 1 ? `${value.length} staple stocked` : `${value.length} staples stocked`
              : "Tap if you stock specific atta, rice, dals or oils."}
          </Text>
        </View>
        {open ? (
          <ChevronUpIcon size={18} color={color("textSecondary")} />
        ) : (
          <ChevronDownIcon size={18} color={color("textSecondary")} />
        )}
      </PressableScale>

      {open ? (
        <Animated.View entering={sectionEntering} exiting={sectionExiting} layout={listLayout} style={styles.sections}>
          {PANTRY_CATEGORY_ORDER.map((category) => (
            <View key={category} style={styles.group}>
              <Text variant="caption" tone="textTertiary">
                {PANTRY_CATEGORY_LABELS[category] ?? category}
              </Text>
              <View style={styles.chips}>
                {PANTRY_SECTIONS[category].map((staple) => (
                  <Chip
                    key={staple}
                    label={PANTRY_STAPLE_LABELS[staple]}
                    selected={value.includes(staple)}
                    onPress={() => {
                      toggle(staple);
                    }}
                  />
                ))}
              </View>
            </View>
          ))}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: space.md,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: minTouch,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  sections: {
    gap: space.md,
  },
  group: {
    gap: space.xs,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
  },
});
