import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Text from "@/components/ui/Text";
import WheelPicker, { useFittedWheelRows, WHEEL_ROW_HEIGHT } from "@/components/ui/WheelPicker";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { birthDateForYear, birthYearRange } from "@/lib/body/birthYear";
import { space } from "@/lib/ui/tokens";
import OnboardingStep from "../../OnboardingStep";

/**
 * Birth year only: age is all the plan needs. The wheel opens on a typical
 * year, saved straight away, so most people scroll a little.
 */
export default function OnboardingBirthDate() {
  const { data, setData, picked, markPicked } = useOnboardingContext();
  const { years, start } = birthYearRange();
  const savedYear = new Date(data.birthDate).getFullYear();
  const shownYear = picked.birthYear && years.includes(savedYear) ? savedYear : start;
  const wheelFit = useFittedWheelRows(48, 7);

  // Save the starting year on arrival so Continue accepts what is shown.
  useEffect(() => {
    if (picked.birthYear && years.includes(savedYear)) return;
    setData((prev) => ({ ...prev, birthDate: birthDateForYear(start) }));
    markPicked("birthYear");
  }, [picked.birthYear, savedYear, years, start, setData, markPicked]);

  return (
    <OnboardingStep
      title="What year were you born?"
      description="Your body uses a little less energy each decade."
      fill
    >
      <View style={styles.container} onLayout={wheelFit.onLayout}>
        {wheelFit.rows === null ? null : (
          <View style={{ height: WHEEL_ROW_HEIGHT * wheelFit.rows }}>
            <WheelPicker
              large
              data={years.map(String)}
              initialValue={String(shownYear)}
              visibleRows={wheelFit.rows}
              accessibilityLabel="Birth year"
              onValueChange={(value) => {
                const year = parseInt(value, 10);
                if (!years.includes(year)) return;
                setData((prev) => ({ ...prev, birthDate: birthDateForYear(year) }));
                markPicked("birthYear");
              }}
            />
          </View>
        )}
        <Text variant="caption" tone="textSecondary" numeric style={styles.centered} accessibilityLiveRegion="polite">
          {`You'll be ${new Date().getFullYear() - shownYear} this year`}
        </Text>
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, gap: space.lg },
  centered: { textAlign: "center" },
});
