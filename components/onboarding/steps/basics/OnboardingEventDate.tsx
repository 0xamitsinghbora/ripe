import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { CalendarIcon } from "lucide-react-native";
import Select from "@/components/ui/Select";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import WheelPicker, {
  WHEEL_ROW_HEIGHT,
  useFittedWheelRows,
} from "@/components/ui/WheelPicker";
import { useOnboardingContext } from "@/context/OnboardingContext";
import {
  clampEventDate,
  datePartsToTimestamp,
  defaultEventDate,
  timestampToDateParts,
  validEventDays,
  validEventMonths,
  validEventYears,
} from "@/lib/onboarding/eventDate";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { formatLocalDate } from "@/lib/units/temporal";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";
import OnboardingStep from "../../OnboardingStep";

const NO_DATE = "no_fixed_date";

/**
 * Asked only after "A big day": pre-made WheelPicker columns for Date / Month / Year
 * showing only future dates, sized dynamically so both the picker and
 * "No fixed date yet" stay visible on every screen.
 */
export default function OnboardingEventDate() {
  const { data, setData, picked, markPicked } = useOnboardingContext();
  const { color } = useColors();
  const advance = useAdvanceAfterPick();
  const [now] = useState(() => new Date());

  const initialParts = defaultEventDate(now);
  const parts =
    data.eventDate !== undefined
      ? clampEventDate(timestampToDateParts(data.eventDate), now)
      : initialParts;

  // Save the default date once, on first arrival, so Next accepts what is
  // shown. Not again on Back, which would overwrite "No fixed date yet".
  const savedOnArrival = useRef(false);
  useEffect(() => {
    if (savedOnArrival.current) return;
    savedOnArrival.current = true;
    if (picked.eventDate) return;
    markPicked("eventDate");
    if (data.eventDate !== undefined) return;
    setData((prev) => ({ ...prev, eventDate: datePartsToTimestamp(initialParts) }));
  }, [data.eventDate, initialParts, setData, picked.eventDate, markPicked]);

  const years = validEventYears(now).map(String);
  const monthNumbers = validEventMonths(parts.year, now);
  const monthLabels = monthNumbers.map((m) =>
    formatLocalDate(new Date(2000, m, 1).getTime(), { month: "short" }),
  );
  const dayNumbers = validEventDays(parts.year, parts.month, now);
  const dayLabels = dayNumbers.map(String);

  const isNoDate = picked.eventDate === true && data.eventDate === undefined;

  const updateParts = (candidate: { year: number; month: number; day: number }) => {
    const clamped = clampEventDate(candidate, now);
    setData((prev) => ({ ...prev, eventDate: datePartsToTimestamp(clamped) }));
  };

  // Reserve room for column labels, card padding, "No fixed date yet", and gaps.
  const wheelFit = useFittedWheelRows(144, 5);
  const currentMonthLabel = formatLocalDate(new Date(2000, parts.month, 1).getTime(), {
    month: "short",
  });

  return (
    <OnboardingStep
      eyebrow="Milestone"
      eyebrowTone="recovery"
      title="When is your big day?"
      highlight="big day"
      highlightTone="recovery"
      description="Pick the date. We'll show where you'll be by then."
      inputLow
      fill
    >
      <View style={styles.container} onLayout={wheelFit.onLayout}>
        {wheelFit.rows === null ? null : (
          <Surface
            tone="default"
            padding="md"
            style={[
              styles.card,
              { borderColor: color("border") },
              isNoDate && styles.mutedCard,
            ]}
          >
            <View style={styles.columns}>
              <View style={styles.column}>
                <Text variant="overline" tone="textSecondary" style={styles.label}>
                  Date
                </Text>
                <View style={{ height: WHEEL_ROW_HEIGHT * wheelFit.rows }}>
                  <WheelPicker
                    key={`day-${dayLabels[0]}-${dayLabels.length}`}
                    data={dayLabels}
                    initialValue={String(parts.day)}
                    visibleRows={wheelFit.rows}
                    accessibilityLabel="Event date"
                    onValueChange={(val) => {
                      const day = parseInt(val, 10);
                      if (!Number.isFinite(day)) return;
                      updateParts({ ...parts, day });
                    }}
                  />
                </View>
              </View>
              <View style={styles.column}>
                <Text variant="overline" tone="textSecondary" style={styles.label}>
                  Month
                </Text>
                <View style={{ height: WHEEL_ROW_HEIGHT * wheelFit.rows }}>
                  <WheelPicker
                    key={`month-${monthNumbers[0]}-${monthNumbers.length}`}
                    data={monthLabels}
                    initialValue={currentMonthLabel}
                    visibleRows={wheelFit.rows}
                    accessibilityLabel="Event month"
                    onValueChange={(val) => {
                      const idx = monthLabels.indexOf(val);
                      const month = monthNumbers.at(idx);
                      if (month === undefined) return;
                      updateParts({ ...parts, month });
                    }}
                  />
                </View>
              </View>
              <View style={styles.column}>
                <Text variant="overline" tone="textSecondary" style={styles.label}>
                  Year
                </Text>
                <View style={{ height: WHEEL_ROW_HEIGHT * wheelFit.rows }}>
                  <WheelPicker
                    data={years}
                    initialValue={String(parts.year)}
                    visibleRows={wheelFit.rows}
                    accessibilityLabel="Event year"
                    onValueChange={(val) => {
                      const year = parseInt(val, 10);
                      if (!Number.isFinite(year)) return;
                      updateParts({ ...parts, year });
                    }}
                  />
                </View>
              </View>
            </View>
          </Surface>
        )}
        <Select
          options={[
            {
              name: NO_DATE,
              label: "No fixed date yet",
              Icon: CalendarIcon,
            },
          ]}
          selectedOptions={isNoDate ? [NO_DATE] : []}
          onSelectOption={() => {
            setData((prev) => ({ ...prev, eventDate: undefined }));
            advance();
          }}
        />
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "flex-end",
    gap: space.md,
    paddingBottom: space.md,
  },
  card: {
    borderWidth: 1.5,
  },
  mutedCard: {
    opacity: 0.68,
  },
  columns: {
    flexDirection: "row",
    gap: space.sm,
  },
  column: {
    flex: 1,
    gap: space.xs,
  },
  label: {
    textAlign: "center",
  },
});
