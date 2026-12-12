import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeOut, ReduceMotion } from "react-native-reanimated";
import { ChevronDownIcon, ChevronUpIcon } from "lucide-react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { useTranslation } from "@/lib/i18n";
import { haptic } from "@/lib/ui/haptics";
import { listLayout } from "@/lib/ui/motion";
import { duration, minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { PANTRY_STAPLES, type PantryStaple } from "@/shared/domain";
import { PANTRY_CATEGORY_ORDER, PANTRY_SECTIONS } from "@/shared/plans/pantry";

const sectionEntering = FadeIn.duration(duration.fast).reduceMotion(ReduceMotion.System);
const sectionExiting = FadeOut.duration(duration.fast).reduceMotion(ReduceMotion.System);

type Props = {
  value: PantryStaple[];
  onChange: (staples: PantryStaple[]) => void;
};

/**
 * Optional quick-pick of atta, rice, dals, millets and oils already at home
 * (ISS-073). Collapsed when empty so the kitchen step stays one tap unless expanded.
 */
export default function PantryPicker({ value, onChange }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  const [open, setOpen] = useState(value.length > 0);

  const toggle = (staple: PantryStaple) => {
    haptic.selection();
    onChange(
      value.includes(staple)
        ? value.filter((s) => s !== staple)
        : PANTRY_STAPLES.filter((s) => s === staple || value.includes(s))
    );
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
        style={[styles.headerRow, { backgroundColor: color("surface"), borderColor: color("border") }]}
      >
        <View style={styles.headerText}>
          <Text variant="subhead" weight="600">
            {t("planGen.pantryTitle")}
          </Text>
          <Text variant="caption" tone="textSecondary">
            {value.length > 0
              ? t("planGen.pantrySelected", { count: value.length })
              : t("planGen.pantryHint")}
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
                {t(`pantry.category.${category}`)}
              </Text>
              <View style={styles.chips}>
                {PANTRY_SECTIONS[category].map((staple) => {
                  const isOn = value.includes(staple);
                  return (
                    <PressableScale
                      key={staple}
                      onPress={() => {
                        toggle(staple);
                      }}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: isOn }}
                      style={[
                        styles.chip,
                        isOn
                          ? { backgroundColor: color("text"), borderColor: color("text") }
                          : { backgroundColor: color("surface"), borderColor: color("border") },
                      ]}
                    >
                      <Text variant="subhead" style={[styles.chipText, { color: isOn ? color("bg") : color("text") }]}>
                        {t(`pantry.staple.${staple}`)}
                      </Text>
                    </PressableScale>
                  );
                })}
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
  chip: {
    minHeight: minTouch,
    borderWidth: StyleSheet.hairlineWidth * 2,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: {
    fontWeight: "600",
  },
});
