import SegmentedControl from "@/components/ui/SegmentedControl";
import Text from "@/components/ui/Text";
import WheelPicker, { WHEEL_ROW_HEIGHT, useFittedWheelRows } from "@/components/ui/WheelPicker";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { space } from "@/lib/ui/tokens";
import { inToFtIn, inToM, mToIn } from "@/lib/units/conversions";
import { getUserLocaleInfo } from "@/lib/units/localization";
import { clamp } from "@/shared/math";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import OnboardingStep from "../../OnboardingStep";

const CM = { min: 120, max: 240 };
const INCHES = { min: 48, max: 96 };

type Unit = "cm" | "ft_in";

const range = ({ min, max }: { min: number; max: number }) =>
  Array.from({ length: max - min + 1 }, (_, i) => min + i);

/**
 * Where the wheel starts before they pick: the country's typical height,
 * a little shorter for women. Not saved as their answer.
 */
function startingHeight(sex: "male" | "female" | undefined) {
  const { defaultHeight } = getUserLocaleInfo();
  return sex === "female" ? defaultHeight - 0.12 : defaultHeight;
}

/**
 * Height on its own wheel. The unit is only how it's shown (height is kept
 * in metres), so it can differ from the weight's: ft/in with kg is common in
 * India.
 */
export default function OnboardingHeight() {
  const { data, setData, picked, markPicked, heightUnit, setHeightUnit } = useOnboardingContext();
  // Kept in the onboarding context, so Back shows the unit they picked.
  const unit: Unit =
    heightUnit ??
    (data.measurementSystem === "imperial" || getUserLocaleInfo().heightUnit === "ft_in" ? "ft_in" : "cm");
  const setUnit = setHeightUnit;
  const isCm = unit === "cm";

  const meters = picked.height ? data.height : startingHeight(data.sex);

  // Save the centered height on arrival, as the birth year step does, so
  // someone who is exactly that height can tap Next without moving the wheel.
  useEffect(() => {
    if (picked.height) return;
    const start = startingHeight(data.sex);
    const height = isCm
      ? clamp(Math.round(start * 100), CM.min, CM.max) / 100
      : Math.round(inToM(clamp(Math.round(mToIn(start)), INCHES.min, INCHES.max)) * 100) / 100;
    setData((prev) => ({ ...prev, height }));
    markPicked("height");
  }, [picked.height, data.sex, isCm, setData, markPicked]);
  const values = range(isCm ? CM : INCHES);
  const label = (value: number) => {
    if (isCm) return `${value} cm`;
    const { feet, inches } = inToFtIn(value);
    return `${feet} ft ${inches} in`;
  };
  const shown = isCm ? clamp(Math.round(meters * 100), CM.min, CM.max) : clamp(Math.round(mToIn(meters)), INCHES.min, INCHES.max);

  const cmLabel = "Centimeters";
  const ftLabel = "Feet & inches";

  // Room left for the unit toggle, the hint and their gaps.
  const wheelFit = useFittedWheelRows(112);

  return (
    <OnboardingStep title="How tall are you?">
      <View style={styles.container} onLayout={wheelFit.onLayout}>
        <View style={styles.units}>
          <SegmentedControl
            options={[ftLabel, cmLabel]}
            selectedOption={isCm ? cmLabel : ftLabel}
            onChange={(option) => {
              setUnit(option === cmLabel ? "cm" : "ft_in");
            }}
          />
        </View>
        {wheelFit.rows === null ? null : (
          <View style={{ height: WHEEL_ROW_HEIGHT * wheelFit.rows }}>
            <WheelPicker
              key={unit}
              data={values.map(label)}
              initialValue={label(shown)}
              visibleRows={wheelFit.rows}
              accessibilityLabel="How tall are you?"
              onValueChange={(text) => {
                const value = values.find((v) => label(v) === text);
                if (value === undefined) return;
                const height = isCm ? value / 100 : Math.round(inToM(value) * 100) / 100;
                setData((prev) => ({ ...prev, height }));
                markPicked("height");
              }}
            />
          </View>
        )}
        {/* Always shown: the column is centered, so dropping the line would
            shift the toggle and wheel mid-drag. */}
        <Text variant="subhead" tone="textSecondary" style={styles.note}>
          Scroll to yours, or tap it.
        </Text>
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    gap: space.lg,
  },
  units: {
    alignItems: "center",
  },
  note: {
    textAlign: "center",
  },
});
