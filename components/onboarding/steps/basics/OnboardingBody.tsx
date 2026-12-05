import SegmentedControl from "@/components/ui/SegmentedControl";
import WheelPicker from "@/components/ui/WheelPicker";
import WeightPicker from "@/components/weight/WeightPicker";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { useTranslation } from "@/lib/i18n";
import { space } from "@/lib/ui/tokens";
import inToFtIn from "@/lib/units/inToFtIn";
import inToM from "@/lib/units/inToM";
import kgToLbs from "@/lib/units/kgToLbs";
import lbsToKg from "@/lib/units/lbsToKg";
import mToIn from "@/lib/units/mToIn";
import { StyleSheet, View } from "react-native";
import OnboardingStep from "../../OnboardingStep";

const METRIC = "cm / kg";
const IMPERIAL = "ft / lbs";

const CM = { min: 120, max: 240 };
const INCHES = { min: 48, max: 96 };
const KG = { min: 30, max: 300 };
const LBS = { min: 70, max: 700 };

const clamp = (value: number, { min, max }: { min: number; max: number }) =>
  Math.min(Math.max(value, min), max);
const range = ({ min, max }: { min: number; max: number }) =>
  Array.from({ length: max - min + 1 }, (_, i) => min + i);
const round1 = (value: number) => Math.round(value * 10) / 10;

const cmLabel = (cm: number) => `${cm} cm`;
const inchLabel = (total: number) => {
  const { feet, inches } = inToFtIn(total);
  return `${feet} ft ${inches} in`;
};

/** Height and weight on one screen, with one unit switch for both. */
export default function OnboardingBody() {
  const { data, setData } = useOnboardingContext();
  const { t } = useTranslation();
  const isMetric = data.measurementSystem !== "imperial";

  const values = range(isMetric ? CM : INCHES);
  const label = isMetric ? cmLabel : inchLabel;
  const height = isMetric
    ? clamp(Math.round(data.height * 100), CM)
    : clamp(Math.round(mToIn(data.height)), INCHES);

  const setHeight = (text: string) => {
    const value = values.find((v) => label(v) === text);
    if (value === undefined) return;
    const meters = isMetric ? value / 100 : Math.round(inToM(value) * 100) / 100;
    setData((prev) => ({ ...prev, height: meters }));
  };

  const limits = isMetric ? KG : LBS;
  const setWeight = (value: number) => {
    const weight = isMetric ? value : lbsToKg(value);
    // A weight typed in is a memory until weigh-ins confirm it.
    setData((prev) =>
      prev.weight === weight ? prev : { ...prev, weight, targetWeight: weight, weighedAt: undefined },
    );
  };

  return (
    <OnboardingStep title={t("onboarding.body.title")}>
      <View style={styles.container}>
        <View style={styles.units}>
          <SegmentedControl
            options={[METRIC, IMPERIAL]}
            selectedOption={isMetric ? METRIC : IMPERIAL}
            onChange={(option) => {
              setData((prev) => ({
                ...prev,
                measurementSystem: option === METRIC ? "metric" : "imperial",
              }));
            }}
          />
        </View>
        <View style={styles.height}>
          <WheelPicker
            key={isMetric ? "cm" : "in"}
            data={values.map(label)}
            initialValue={label(height)}
            onValueChange={setHeight}
          />
        </View>
        <View style={styles.weight}>
          <WeightPicker
            key={isMetric ? "kg" : "lbs"}
            minWeight={limits.min}
            maxWeight={limits.max}
            initialWeight={clamp(round1(isMetric ? data.weight : kgToLbs(data.weight)), limits)}
            formatWeight={
              isMetric
                ? (value: number) => {
                    "worklet";
                    return `${value} kg`;
                  }
                : (value: number) => {
                    "worklet";
                    return `${value} lbs`;
                  }
            }
            onChange={setWeight}
          />
        </View>
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: space.lg,
  },
  units: {
    alignItems: "center",
  },
  height: {
    height: 200,
  },
  weight: {
    height: 160,
  },
});
