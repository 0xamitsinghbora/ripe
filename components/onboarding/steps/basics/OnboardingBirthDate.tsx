import Text from "@/components/ui/Text";
import WheelPicker, { WHEEL_ROW_HEIGHT, useFittedWheelRows } from "@/components/ui/WheelPicker";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { birthDateForYear, birthYearRange } from "@/lib/body/birthYear";
import { space } from "@/lib/ui/tokens";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import OnboardingStep from "../../OnboardingStep";

/**
 * Birth year only: age is all the plan needs, and one wheel is quicker than
 * three. The wheel opens on a typical year and that year is saved straight
 * away, so Next is enabled and accepts exactly what is centered.
 */
export default function OnboardingBirthDate() {
  const { data, setData, picked, markPicked } = useOnboardingContext();
  const { years, start } = birthYearRange();
  const labels = years.map(String);

  const savedYear = new Date(data.birthDate).getFullYear();
  const shownYear = picked.birthYear && years.includes(savedYear) ? savedYear : start;

  // Save the centered year, so the wheel and the Next button agree.
  useEffect(() => {
    if (picked.birthYear && years.includes(savedYear)) return;
    setData((prev) => ({ ...prev, birthDate: birthDateForYear(start) }));
    markPicked("birthYear");
  }, [picked.birthYear, savedYear, years, start, setData, markPicked]);

  // As many rows as fit above the two-line note: seven ran into the
  // description and the note on a small phone.
  const wheelFit = useFittedWheelRows(72);

  return (
    <OnboardingStep
      title="What year were you born?"
      description="Your age changes how many calories you burn."
    >
      <View style={styles.container} onLayout={wheelFit.onLayout}>
        {wheelFit.rows === null ? null : (
          <View style={{ height: WHEEL_ROW_HEIGHT * wheelFit.rows }}>
            <WheelPicker
              data={labels}
              initialValue={String(shownYear)}
              visibleRows={wheelFit.rows}
              accessibilityLabel="What year were you born?"
              onValueChange={(value) => {
                const year = parseInt(value, 10);
                if (!years.includes(year)) return;
                setData((prev) => ({ ...prev, birthDate: birthDateForYear(year) }));
                markPicked("birthYear");
              }}
            />
          </View>
        )}
        <Text variant="subhead" tone="textSecondary" style={styles.note}>
          Scroll to your birth year, or tap it.
          {"\n"}
          Ripe is for adults, 18 and over.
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
  note: {
    textAlign: "center",
  },
});
