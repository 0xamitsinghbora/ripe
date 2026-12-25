import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react-native";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import {
  cycleCalendarMonth,
  fertileWindow,
  nextPeriodStart,
  type CycleCalendarDayKind,
  type CycleLog,
} from "@/lib/body/cycle";
import { continuousCurve, radius, space } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useColors from "@/lib/ui/useColors";
import { formatLocalDate } from "@/lib/units/temporal";
import type { MenopauseStage } from "@/shared/domain";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const CELL = 36;

type Props = {
  log: CycleLog;
  stage?: MenopauseStage;
  isPcos?: boolean;
  isIrregular?: boolean;
  now: number;
};

const shortDay = (date: Date) => formatLocalDate(date, { day: "numeric", month: "short" });

/**
 * Multi-cycle calendar showing logged periods, predicted upcoming periods,
 * estimated ovulation day, and fertile window across months.
 */
export default function CycleCalendar({ log, stage, isPcos = false, isIrregular = false, now }: Props) {
  const { color, scheme } = useColors();
  const period = useColorFamily("protein");
  const fertile = useColorFamily("water");
  const onData = scheme === "dark" ? color("bg") : color("white");
  const initialDate = useMemo(() => new Date(now), [now]);
  const [cursor, setCursor] = useState(() => ({ year: initialDate.getFullYear(), month: initialDate.getMonth() }));

  const days = useMemo(
    () => cycleCalendarMonth(cursor.year, cursor.month, log, now, stage),
    [cursor.year, cursor.month, log, now, stage],
  );

  const monthLabel = formatLocalDate(new Date(cursor.year, cursor.month, 1), { month: "long", year: "numeric" });
  const nextPeriod = nextPeriodStart(log.periods, stage, log.usualCycleDays);
  const window = fertileWindow(log.periods, stage, log.usualCycleDays);

  const shiftMonth = (delta: number) => {
    setCursor((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  const cellColors = (kind: CycleCalendarDayKind): { bg: string; text: string; border?: string } => {
    switch (kind) {
      case "logged_period":
        return { bg: period.data, text: onData };
      case "predicted_period":
        return { bg: period.tint, text: period.ink, border: period.data };
      case "ovulation":
        return { bg: fertile.data, text: onData };
      case "fertile":
        return { bg: fertile.tint, text: fertile.ink };
      case "none":
        return { bg: "transparent", text: color("text") };
    }
  };

  const weeks: (typeof days)[] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));

  return (
    <Surface style={styles.card}>
      <View style={styles.header}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          hitSlop={space.sm}
          onPress={() => {
            shiftMonth(-1);
          }}
          style={[styles.navBtn, { backgroundColor: color("fill") }]}
        >
          <ChevronLeftIcon size={18} color={color("text")} />
        </PressableScale>
        <Text variant="headline" weight="800">
          {monthLabel}
        </Text>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="Next month"
          hitSlop={space.sm}
          onPress={() => {
            shiftMonth(1);
          }}
          style={[styles.navBtn, { backgroundColor: color("fill") }]}
        >
          <ChevronRightIcon size={18} color={color("text")} />
        </PressableScale>
      </View>

      <View style={styles.grid}>
        <View style={styles.row}>
          {WEEKDAYS.map((day) => (
            <View key={day} style={styles.weekdayCell}>
              <Text variant="caption" weight="600" tone="textTertiary">
                {day}
              </Text>
            </View>
          ))}
        </View>
        {weeks.map((week) => (
          <View key={week[0].dateKey} style={styles.row}>
            {week.map((day) => {
              const palette = cellColors(day.kind);
              return (
                <View key={day.dateKey} style={styles.cellOuter}>
                  <View
                    style={[
                      styles.cell,
                      {
                        backgroundColor: palette.bg,
                        opacity: day.inMonth ? 1 : day.kind === "none" ? 0.4 : 0.6,
                        borderWidth: day.isToday ? 2 : palette.border ? 1 : 0,
                        borderColor: day.isToday ? color("text") : palette.border,
                        borderStyle: !day.isToday && palette.border ? "dashed" : "solid",
                      },
                    ]}
                  >
                    <Text
                      variant="caption"
                      weight={day.kind !== "none" || day.isToday ? "700" : "500"}
                      style={{ color: palette.text }}
                      numeric
                    >
                      {String(day.dayOfMonth)}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        ))}
      </View>

      <View style={styles.legend}>
        <LegendDot color={period.data} label="Period" />
        <LegendDot color={period.tint} border={period.data} label="Predicted" />
        <LegendDot color={fertile.tint} label="Fertile" />
        <LegendDot color={fertile.data} label="Ovulation" />
      </View>

      {nextPeriod && window ? (
        <View style={[styles.summary, { backgroundColor: color("fill") }]}>
          <SummaryLine label="Next period" value={shortDay(nextPeriod)} />
          <SummaryLine label="Est. ovulation" value={shortDay(window.ovulation)} />
          <SummaryLine label="Fertile window" value={`${shortDay(window.start)} – ${shortDay(window.end)}`} />
        </View>
      ) : null}

      <Text variant="caption" tone="textTertiary">
        {isPcos || isIrregular
          ? "Irregular cycles make ovulation hard to predict. Estimates only — not reliable for contraception or medical advice."
          : "Estimates only — not reliable for contraception or medical advice."}
      </Text>
    </Surface>
  );
}

function LegendDot({ color, border, label }: { color: string; border?: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View
        style={[
          styles.dot,
          {
            backgroundColor: color,
            borderWidth: border ? 1 : 0,
            borderColor: border,
          },
        ]}
      />
      <Text variant="caption" tone="textSecondary">
        {label}
      </Text>
    </View>
  );
}

function SummaryLine({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.summaryRow}>
      <Text variant="caption" tone="textSecondary">
        {label}
      </Text>
      <Text variant="caption" weight="700" numeric>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  grid: { gap: space.xs },
  row: { flexDirection: "row" },
  weekdayCell: { flex: 1, alignItems: "center", paddingBottom: space.xs },
  cellOuter: { flex: 1, alignItems: "center", justifyContent: "center" },
  cell: {
    width: CELL,
    height: CELL,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: space.md, alignItems: "center" },
  legendItem: { flexDirection: "row", alignItems: "center", gap: space.xs },
  dot: { width: 10, height: 10, borderRadius: radius.full },
  summary: { borderRadius: radius.md, padding: space.md, gap: space.xs, ...continuousCurve },
  summaryRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
});
