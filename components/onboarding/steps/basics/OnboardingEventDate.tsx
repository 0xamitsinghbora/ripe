import Button from "@/components/ui/Button";
import WheelPicker, { WHEEL_ROW_HEIGHT, useFittedWheelRows } from "@/components/ui/WheelPicker";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { useTranslation } from "@/lib/i18n";
import { space } from "@/lib/ui/tokens";
import { upcomingMonths } from "@/lib/nutrition/planTime";
import { formatLocalDate } from "@/lib/units/temporal";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";
import OnboardingStep from "../../OnboardingStep";

/** Where the wheel starts: three months from now, as this month is the first row. */
const START_MONTH = 4;

/**
 * Asked only after "A big day": which month it is, so the plan can say where
 * they'll be by then. A month is enough, and most people know it. Optional:
 * "No fixed date yet" clears it and moves on.
 */
export default function OnboardingEventDate() {
  const { data, setData, picked, markPicked } = useOnboardingContext();
  const { t } = useTranslation();
  const advance = useAdvanceAfterPick();
  const [months] = useState(() => upcomingMonths(Date.now()));
  const label = (month: number) => formatLocalDate(month, { month: "long", year: "numeric" });
  const labels = months.map(label);

  const saved = data.eventDate !== undefined ? months.find((m) => m === data.eventDate) : undefined;
  const shown = saved ?? months[START_MONTH - 1];

  // Save the centered month once, on first arrival, so Next accepts what is
  // shown. Not again on Back, which would overwrite "No fixed date yet" (ISS-004).
  const savedOnArrival = useRef(false);
  useEffect(() => {
    if (savedOnArrival.current) return;
    savedOnArrival.current = true;
    if (picked.eventDate) return;
    markPicked("eventDate");
    if (saved !== undefined) return;
    setData((prev) => ({ ...prev, eventDate: shown }));
  }, [saved, shown, setData, picked.eventDate, markPicked]);

  // Room left for the "no date" button and its gap.
  const wheelFit = useFittedWheelRows(72);

  return (
    <OnboardingStep title={t("eventDate.title")} description={t("eventDate.description")}>
      <View style={styles.container} onLayout={wheelFit.onLayout}>
        {wheelFit.rows === null ? null : (
          <View style={{ height: WHEEL_ROW_HEIGHT * wheelFit.rows }}>
            <WheelPicker
              data={labels}
              initialValue={label(shown)}
              visibleRows={wheelFit.rows}
              accessibilityLabel={t("eventDate.title")}
              onValueChange={(text) => {
                const month = months.at(labels.indexOf(text));
                if (month === undefined) return;
                setData((prev) => ({ ...prev, eventDate: month }));
              }}
            />
          </View>
        )}
        <Button
          variant="secondary"
          size="md"
          style={styles.skip}
          onPress={() => {
            setData((prev) => ({ ...prev, eventDate: undefined }));
            advance();
          }}
        >
          {t("eventDate.noDate")}
        </Button>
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
  skip: {
    alignSelf: "center",
  },
});
