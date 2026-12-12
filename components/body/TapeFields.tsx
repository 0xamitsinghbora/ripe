import Text from "@/components/ui/Text";
import WheelPicker from "@/components/ui/WheelPicker";
import { useTranslation } from "@/lib/i18n";
import { space } from "@/lib/ui/tokens";
import { StyleSheet, View } from "react-native";

export type TapeKey = "neck" | "waist" | "hip";

const CM_PER_INCH = 2.54;
const LIMITS: Record<TapeKey, { min: number; max: number }> = {
  neck: { min: 25, max: 70 },
  waist: { min: 50, max: 180 },
  hip: { min: 50, max: 180 },
};

type Props = {
  /** Where the wheels start, cm. */
  values: Record<TapeKey, number>;
  isMetric: boolean;
  isFemale: boolean;
  onChange: (key: TapeKey, cm: number) => void;
};

/** Neck, waist and hip wheels side by side, with where to measure. */
export default function TapeFields({ values, isMetric, isFemale, onChange }: Props) {
  const { t } = useTranslation();
  const unit = isMetric ? "cm" : "in";
  const toUnit = (cm: number) => Math.round(isMetric ? cm : cm / CM_PER_INCH);

  const fields = [
    {
      key: "neck",
      label: t("twinBody.neck"),
      hint: t(isFemale ? "measure.neckHintFemale" : "measure.neckHintMale"),
    },
    {
      key: "waist",
      label: t("twinBody.waist"),
      hint: t(isFemale ? "measure.waistHintFemale" : "measure.waistHintMale"),
    },
    { key: "hip", label: t("twinBody.hips"), hint: t("measure.hipHint") },
  ] as const;

  return (
    <View style={styles.container}>
      <View style={styles.wheels}>
        {fields.map(({ key, label }) => {
          const min = toUnit(LIMITS[key].min);
          const max = toUnit(LIMITS[key].max);
          const value = Math.min(max, Math.max(min, toUnit(values[key])));
          return (
            <View key={key} style={styles.column}>
              <Text variant="subhead" style={styles.centered}>
                {label}
              </Text>
              <View style={styles.wheel}>
                <WheelPicker
                  data={Array.from({ length: max - min + 1 }, (_, i) => `${min + i} ${unit}`)}
                  initialValue={`${value} ${unit}`}
                  onValueChange={(text) => {
                    const picked = parseInt(text, 10);
                    onChange(key, isMetric ? picked : Math.round(picked * CM_PER_INCH));
                  }}
                />
              </View>
            </View>
          );
        })}
      </View>
      {fields.map(({ key, label, hint }) => (
        <Text key={key} variant="caption" tone="textSecondary">
          {`${label}: ${hint}`}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: space.md,
  },
  wheels: {
    flexDirection: "row",
  },
  column: {
    flex: 1,
    gap: space.sm,
  },
  wheel: {
    height: 200,
  },
  centered: {
    textAlign: "center",
  },
});
