import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { FlagIcon } from "lucide-react-native";
import Button from "@/components/ui/Button";
import IconTile from "@/components/ui/IconTile";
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
import { eventRunway } from "@/lib/onboarding/eventRunway";
import { formatWeight } from "@/lib/units/localization";
import { formatLocalDate } from "@/lib/units/temporal";
import { useAdvance } from "../../OnboardingAdvance";
import OnboardingStep from "../../OnboardingStep";

/**
 * Asked only after "A big day": day, month and year wheels holding only future
 * dates, sized to the screen, and what fits between now and then.
 */
export default function OnboardingEventDate() {
  const { data, setData, picked, markPicked } = useOnboardingContext();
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

  const updateParts = (candidate: { year: number; month: number; day: number }) => {
    const clamped = clampEventDate(candidate, now);
    setData((prev) => ({ ...prev, eventDate: datePartsToTimestamp(clamped) }));
  };

  // Room for the card under the wheels.
  const wheelFit = useFittedWheelRows(96, 5);
  const currentMonthLabel = formatLocalDate(new Date(2000, parts.month, 1).getTime(), {
    month: "short",
  });
  const { weeks, safeKg } = eventRunway(datePartsToTimestamp(parts), now.getTime());

  return (
    <OnboardingStep title="When is the big day?" description="We'll pace your plan to be ready by then." fill>
      <View style={styles.container} onLayout={wheelFit.onLayout}>
        {wheelFit.rows === null ? null : (
          <View style={[styles.columns, { height: WHEEL_ROW_HEIGHT * wheelFit.rows }]}>
            <View style={styles.side}>
              <WheelPicker
                large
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
            <View style={styles.middle}>
              <WheelPicker
                large
                key={`month-${monthNumbers[0]}-${monthNumbers.length}`}
                data={monthLabels}
                initialValue={currentMonthLabel}
                visibleRows={wheelFit.rows}
                accessibilityLabel="Event month"
                onValueChange={(val) => {
                  const month = monthNumbers.at(monthLabels.indexOf(val));
                  if (month === undefined) return;
                  updateParts({ ...parts, month });
                }}
              />
            </View>
            <View style={styles.side}>
              <WheelPicker
                large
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
        )}
        <Surface padding="md" style={styles.card}>
          <IconTile family="carbs" icon={FlagIcon} size={40} />
          <View style={styles.cardText}>
            <Text weight="700" numeric>
              {weeks === 0 ? "Less than a week away" : weeks === 1 ? "1 week from today" : `${weeks} weeks from today`}
            </Text>
            <Text variant="caption" tone="textSecondary">
              {safeKg === 0
                ? "Enough time to settle into steady meals"
                : `Enough time to lose about ${formatWeight(safeKg, data.measurementSystem)} safely`}
            </Text>
          </View>
        </Surface>
      </View>
    </OnboardingStep>
  );
}

/** "No fixed date yet": clears the date and moves on. Sits above Continue. */
export function NoEventDateButton() {
  const { setData } = useOnboardingContext();
  const advance = useAdvance();
  return (
    <Button
      variant="secondary"
      size="lg"
      onPress={() => {
        setData((prev) => ({ ...prev, eventDate: undefined }));
        advance();
      }}
    >
      No fixed date yet
    </Button>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, gap: space.xl },
  columns: { flexDirection: "row", gap: space.xs },
  side: { flex: 1 },
  middle: { flex: 1.4 },
  card: { flexDirection: "row", alignItems: "center", gap: space.md },
  cardText: { flex: 1, minWidth: 0, gap: 2 },
});
