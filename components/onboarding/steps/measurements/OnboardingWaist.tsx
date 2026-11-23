import WheelPicker from "@/components/ui/WheelPicker";
import Description from "@/components/ui/Description";
import SegmentedControl from "@/components/ui/SegmentedControl";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useTranslation } from "@/lib/i18n";
import OnboardingStep from "../../OnboardingStep";

const minCm = 50;
const maxCm = 180;
const defaultCm = 85;

const minIn = 20;
const maxIn = 70;

export default function OnboardingWaist() {
  const dimensions = useWindowDimensions();
  const { data, setData } = useOnboardingContext();
  const { t } = useTranslation();
  const cmLabel = t("onboarding.height.centimeters");
  const inLabel = t("measure.inches");
  const isMetric = data.measurementSystem !== "imperial";

  const initialCm = Math.min(
    Math.max(Math.round(data.waist ?? defaultCm), minCm),
    maxCm
  );

  const initialIn = Math.min(
    Math.max(
      Math.round((data.waist ?? defaultCm) / 2.54),
      minIn
    ),
    maxIn
  );

  const metricData = Array.from(
    { length: maxCm - minCm + 1 },
    (_, i) => `${minCm + i} cm`
  );

  const imperialData = Array.from(
    { length: maxIn - minIn + 1 },
    (_, i) => `${minIn + i} in`
  );

  const handleMetricChange = (value: string) => {
    const digits = /^(\d+)\s*cm$/.exec(value)?.[1];
    if (digits === undefined) return;
    setData((prev) => ({ ...prev, waist: parseInt(digits, 10) }));
  };

  const handleImperialChange = (value: string) => {
    const digits = /^(\d+)\s*in$/.exec(value)?.[1];
    if (digits === undefined) return;
    const inches = parseInt(digits, 10);
    setData((prev) => ({ ...prev, waist: Math.round(inches * 2.54) }));
  };

  const handleMeasurementSystemChange = (system: string) => {
    if (system !== cmLabel && system !== inLabel) return;
    setData((prev) => ({
      ...prev,
      measurementSystem: system === cmLabel ? "metric" : "imperial",
    }));
  };

  const description =
    data.sex === "female"
      ? t("measure.waistHintFemale")
      : t("measure.waistHintMale");

  return (
    <OnboardingStep title={t("measure.waistTitle")}>
      <Description style={styles.description}>{description}</Description>
      <View style={[styles.pickerContainer, { width: dimensions.width }]}>
        <View style={styles.segmentControlContainer}>
          <SegmentedControl
            options={[cmLabel, inLabel]}
            selectedOption={isMetric ? cmLabel : inLabel}
            onChange={handleMeasurementSystemChange}
          />
        </View>

        {isMetric ? (
          <WheelPicker
            key="metric-waist"
            data={metricData}
            initialValue={`${initialCm} cm`}
            onValueChange={handleMetricChange}
          />
        ) : (
          <WheelPicker
            key="imperial-waist"
            data={imperialData}
            initialValue={`${initialIn} in`}
            onValueChange={handleImperialChange}
          />
        )}
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  description: {
    marginTop: -16,
  },
  segmentControlContainer: {
    position: "absolute",
    left: "50%",
    transform: [{ translateX: "-50%" }],
    zIndex: 2,
  },
  pickerContainer: {
    marginLeft: -16,
    flex: 1,
  },
});
