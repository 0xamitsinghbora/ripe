import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import Svg, { Path } from "react-native-svg";
import Button from "@/components/ui/Button";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Stepper from "@/components/ui/Stepper";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { PICTURE_ASPECT } from "@/components/body/FilledImage";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { getCurrentTrouser, neutralTrouserSize } from "@/shared/body/assessBody";
import { getAvatar } from "@/lib/body/avatars";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { cmToIn, inToCm } from "@/lib/units/conversions";
import { clamp } from "@/shared/math";
import { useAdvance } from "../../OnboardingAdvance";
import OnboardingStep from "../../OnboardingStep";

/** Trouser waist sizes, inches: every size, odd ones too, up to big sizes. */
const SIZES = {
  male: { min: 24, max: 56 },
  female: { min: 22, max: 52 },
};

const CROP = { width: 130, height: 150 };
/** The whole character, so the crop shows chest to thighs. */
const FIGURE_HEIGHT = 440;
const FIGURE_WIDTH = FIGURE_HEIGHT * PICTURE_ASPECT;
/** Where the guide line sits in the crop: low waistband for men, narrow natural waist for women. */
const WAISTBAND = 98;
const NATURAL_WAIST = 68;

/**
 * Trouser waist size, from memory. It tells fat from muscle where height and
 * weight can't, and needs no tape.
 */
export default function OnboardingWaist() {
  const { data, setData, picked, markPicked } = useOnboardingContext();
  const { color } = useColors();
  const sex = data.sex ?? "male";
  const { min, max } = SIZES[sex];
  const selected = getCurrentTrouser(data);
  const start = clamp(neutralTrouserSize(data), min, max);
  const isInRange = selected !== undefined && selected >= min && selected <= max;
  const shown = isInRange ? selected : start;
  const isSkipped = picked.waist === true && data.trouser === undefined;
  const [unit, setUnit] = useState<"in" | "cm">(data.measurementSystem === "metric" ? "cm" : "in");
  const isCm = unit === "cm";
  const shownCm = Math.round(inToCm(shown));
  const minCm = Math.round(inToCm(min));
  const maxCm = Math.round(inToCm(max));

  const save = (size: number, measured = false) => {
    markPicked("waist");
    setData((prev) => ({
      ...prev,
      trouser: { size: clamp(size, min, max), weight: prev.weight, ...(measured ? { measured: true } : {}) },
    }));
  };

  const stepCm = (deltaCm: number) => {
    const nextCm = clamp(shownCm + deltaCm, minCm, maxCm);
    save(cmToIn(nextCm), true);
  };

  // Save the starting waist on arrival so Continue accepts what is shown.
  useEffect(() => {
    if (picked.waist) return;
    setData((prev) => ({
      ...prev,
      trouser: prev.trouser ?? { size: start, weight: prev.weight },
    }));
    markPicked("waist");
  }, [picked.waist, start, setData, markPicked]);

  return (
    <OnboardingStep
      title="Your waist size, if you know it"
      description="It tells us how much of your weight is fat and how much is muscle."
    >
      <View style={styles.container}>
        <Surface padding="none" style={styles.guide}>
          <View style={styles.crop}>
            <Image
              source={getAvatar(sex, "average", "never").source}
              contentFit="contain"
              cachePolicy="disk"
              style={styles.figure}
            />
            <Svg
              width={CROP.width}
              height={24}
              style={[styles.line, { top: sex === "female" ? NATURAL_WAIST : WAISTBAND }]}
            >
              <Path
                d={
                  sex === "female"
                    ? `M34 6 Q ${CROP.width / 2} 18 ${CROP.width - 34} 6`
                    : `M26 6 Q ${CROP.width / 2} 22 ${CROP.width - 26} 6`
                }
                stroke={color("text")}
                strokeWidth={3}
                strokeDasharray="6 4"
                fill="none"
              />
            </Svg>
          </View>
          <View style={styles.guideText}>
            <Text weight="700">{sex === "female" ? "Check your waist" : "Check your jeans"}</Text>
            <Text variant="caption" tone="textSecondary">
              {sex === "female"
                ? isCm
                  ? "Measure your natural waist (like 71 cm). Wearing S/M/L? Skip for now."
                  : "The number on mid-rise jeans (like 28), or measure your natural waist. Wearing S/M/L? Skip for now."
                : isCm
                  ? "Measure around your waist (like 81 cm)."
                  : "The waist number on the label, like 32."}
            </Text>
          </View>
        </Surface>
        <Surface padding="md" style={styles.size}>
          <Text weight="700" style={styles.sizeName}>
            Waist
          </Text>
          <Stepper
            value={isCm ? shownCm : shown}
            label={isSkipped ? "–" : String(isCm ? shownCm : shown)}
            min={isCm ? minCm : min}
            max={isCm ? maxCm : max}
            accessibilityLabel={isCm ? "Waist size in centimetres" : "Waist size in inches"}
            onDecrement={() => {
              if (isCm) stepCm(-1);
              else save(shown - 1);
            }}
            onIncrement={() => {
              if (isCm) stepCm(1);
              else save(shown + 1);
            }}
          />
          <View style={styles.unitToggle}>
            <SegmentedControl
              size="sm"
              options={["in", "cm"]}
              selectedOption={unit}
              onChange={(next) => {
                setUnit(next === "cm" ? "cm" : "in");
              }}
            />
          </View>
        </Surface>
      </View>
    </OnboardingStep>
  );
}

/** Leaves the waist empty and moves on. Sits above Continue. */
export function SkipWaistButton() {
  const { setData, markPicked } = useOnboardingContext();
  const advance = useAdvance();
  return (
    <Button
      variant="text"
      onPress={() => {
        markPicked("waist");
        setData((prev) => ({ ...prev, trouser: undefined }));
        advance();
      }}
    >
      Skip for now
    </Button>
  );
}

const styles = StyleSheet.create({
  container: { gap: 10 },
  guide: { flexDirection: "row", alignItems: "center", height: CROP.height },
  crop: { ...CROP, overflow: "hidden" },
  figure: {
    position: "absolute",
    width: FIGURE_WIDTH,
    height: FIGURE_HEIGHT,
    left: (CROP.width - FIGURE_WIDTH) / 2,
    top: -112,
  },
  line: { position: "absolute", top: WAISTBAND, left: 0 },
  guideText: { flex: 1, minWidth: 0, gap: space.xs, paddingHorizontal: space.lg },
  size: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingLeft: space.lg },
  sizeName: { flex: 1 },
  unitToggle: { width: 88 },
});
