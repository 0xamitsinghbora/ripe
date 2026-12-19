import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Ruler from "@/components/ui/Ruler";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Text from "@/components/ui/Text";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { gutter, space } from "@/lib/ui/tokens";
import { inToM, mToIn } from "@/lib/units/conversions";
import { getUserLocaleInfo } from "@/lib/units/localization";
import { clamp } from "@/shared/math";
import OnboardingStep from "../../OnboardingStep";

const CM = { min: 120, max: 240 };
const INCHES = { min: 48, max: 96 };
const CM_LABEL = "cm";
const FT_LABEL = "ft · in";

const feetInches = (inches: number) => `${Math.floor(inches / 12)} ft ${inches % 12} in`;
const feet = (inches: number) => `${inches / 12} ft`;
const plain = (cm: number) => String(cm);

/**
 * Where the ruler starts before they pick: the country's typical height,
 * a little shorter for women.
 */
function startingHeight(sex: "male" | "female" | undefined) {
  const { defaultHeight } = getUserLocaleInfo();
  return sex === "female" ? defaultHeight - 0.12 : defaultHeight;
}

/** Height on a ruler, so no keyboard. It is always stored in metres. */
export default function OnboardingHeight() {
  const { data, setData, picked, markPicked, heightUnit, setHeightUnit } = useOnboardingContext();

  // Kept in the onboarding context, so Back shows the unit they picked.
  const unit =
    heightUnit ??
    (data.measurementSystem === "imperial" || getUserLocaleInfo().heightUnit === "ft_in" ? "ft_in" : "cm");
  const isCm = unit === "cm";

  const meters = picked.height ? data.height : startingHeight(data.sex);
  const cm = clamp(Math.round(meters * 100), CM.min, CM.max);
  const inches = clamp(Math.round(mToIn(meters)), INCHES.min, INCHES.max);

  const save = (height: number) => {
    setData((prev) => ({ ...prev, height }));
    markPicked("height");
  };

  // Save the starting height on arrival so Continue accepts what is shown.
  useEffect(() => {
    if (picked.height) return;
    setData((prev) => ({ ...prev, height: isCm ? cm / 100 : Math.round(inToM(inches) * 100) / 100 }));
    markPicked("height");
  }, [picked.height, isCm, cm, inches, setData, markPicked]);

  return (
    <OnboardingStep title="How tall are you?">
      <View style={styles.container}>
        <View style={styles.units}>
          <SegmentedControl
            size="md"
            options={[CM_LABEL, FT_LABEL]}
            selectedOption={isCm ? CM_LABEL : FT_LABEL}
            onChange={(option) => {
              setHeightUnit(option === CM_LABEL ? "cm" : "ft_in");
            }}
          />
        </View>
        <View style={styles.value}>
          {isCm ? (
            <>
              <Text variant="hero" numeric>
                {cm}
              </Text>
              <Text variant="title2" weight="700" tone="textSecondary">
                cm
              </Text>
            </>
          ) : (
            <>
              <Text variant="hero" numeric>
                {Math.floor(inches / 12)}
              </Text>
              <Text variant="title2" weight="700" tone="textSecondary">
                ft
              </Text>
              <Text variant="hero" numeric>
                {inches % 12}
              </Text>
              <Text variant="title2" weight="700" tone="textSecondary">
                in
              </Text>
            </>
          )}
        </View>
        <View style={styles.ruler}>
          {isCm ? (
            <Ruler
              key="cm"
              {...CM}
              value={cm}
              onChange={(next) => {
                save(next / 100);
              }}
              major={10}
              middle={5}
              majorLabel={plain}
              accessibilityLabel="Height"
              valueLabel={`${cm} cm`}
            />
          ) : (
            <Ruler
              key="in"
              {...INCHES}
              value={inches}
              onChange={(next) => {
                save(Math.round(inToM(next) * 100) / 100);
              }}
              major={12}
              middle={6}
              majorLabel={feet}
              accessibilityLabel="Height"
              valueLabel={feetInches(inches)}
            />
          )}
        </View>
        <Text variant="caption" tone="textSecondary" numeric style={styles.centered}>
          {isCm ? feetInches(inches) : `${cm} cm`}
        </Text>
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  container: { gap: space["2xl"] },
  units: { width: 180 },
  value: { flexDirection: "row", alignItems: "baseline", justifyContent: "center", gap: space.sm, paddingTop: space.lg },
  // Edge to edge, so the ruler reads as running on past the screen.
  ruler: { marginHorizontal: -gutter },
  centered: { textAlign: "center" },
});
