import { useState } from "react";
import { StyleSheet, View } from "react-native";
import SingleSelectSection, { type SingleSelectOption } from "@/components/settings/SingleSelectSection";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Text from "@/components/ui/Text";
import { useProfile } from "@/lib/db/hooks";
import { updateProfileData } from "@/lib/db/repositories/profileRepository";
import {
  getFirstDayOfWeek,
  getTimeFormatPreference,
  setFirstDayOfWeekPreference,
  setTimeFormatPreference,
} from "@/lib/db/repositories/settingsRepository";
import { reschedule } from "@/lib/notifications/notifications";
import { formatFluid } from "@/lib/nutrition/hydration";
import { space } from "@/lib/ui/tokens";
import { formatHeight, formatWeight } from "@/lib/units/localization";
import { formatLocalDate, formatTime, resolveTimeFormat } from "@/lib/units/temporal";
import type { MeasurementSystem, ProfileData } from "@/shared/domain";

const SYSTEMS: { id: MeasurementSystem; label: string }[] = [
  { id: "metric", label: "Metric" },
  { id: "imperial", label: "Imperial" },
];
const WEEK_STARTS = [
  { id: "monday", day: 1, label: "Monday" },
  { id: "sunday", day: 0, label: "Sunday" },
  { id: "saturday", day: 6, label: "Saturday" },
] as const;
const CLOCKS = [
  { id: "12h", label: "12-hour" },
  { id: "24h", label: "24-hour" },
] as const;

/** When the next day starts, minutes after midnight. */
const DAY_STARTS = [0, 240, 360, 480, 600, 720] as const;

type GroupProps = { label: string; example: string; options: string[]; selected: string; onChange: (label: string) => void };

/** A setting's name, how it looks in the app, and its choices. */
function Group({ label, example, options, selected, onChange }: GroupProps) {
  return (
    <View style={styles.group}>
      <View style={styles.head}>
        <Text weight="700">{label}</Text>
        <Text variant="caption" weight="500" tone="textSecondary" numeric style={styles.example}>
          {example}
        </Text>
      </View>
      <SegmentedControl size="md" options={options} selectedOption={selected} onChange={onChange} />
    </View>
  );
}

const labelOf = <T extends { label: string }>(options: readonly T[], isIt: (option: T) => boolean) =>
  (options.find(isIt) ?? options[0]).label;

/** YU-09: each choice shows how the app will write it. Every tap saves. */
export default function UnitsScreen() {
  const { data } = useProfile();
  const system = data?.measurementSystem ?? "metric";
  const [firstDay, setFirstDay] = useState(getFirstDayOfWeek);
  const [clock, setClock] = useState(() => resolveTimeFormat(getTimeFormatPreference()));
  const [now] = useState(() => Date.now());
  const dayStart = data?.dayRolloverMinutes ?? 0;

  const change = (patch: Partial<ProfileData>) => {
    if (!data) return;
    updateProfileData({ ...data, ...patch });
    // Reminder times and their words follow both.
    void reschedule();
  };

  const startTime = (minutes: number) =>
    formatTime(new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60), { format: clock });
  const dayStarts: SingleSelectOption<string>[] = DAY_STARTS.map((minutes) => ({
    id: String(minutes),
    title: minutes === 0 ? "Midnight" : startTime(minutes),
    ...(minutes === 0 ? { subtitle: "For most people" } : {}),
  }));

  const isMetric = system === "metric";
  const weekday = new Date(2026, 10, 1 + firstDay);

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        <View style={styles.stack}>
          <Group
            label="Measurements"
            example={[
              formatWeight(data?.weight ?? 70, system, true),
              formatHeight(data?.height ?? 1.7, system),
              formatFluid(250, system),
            ].join(" · ")}
            options={SYSTEMS.map((s) => s.label)}
            selected={isMetric ? "Metric" : "Imperial"}
            onChange={(label) => {
              change({ measurementSystem: SYSTEMS.find((s) => s.label === label)?.id ?? "metric" });
            }}
          />
          <Group
            label="Week starts on"
            example={`${formatLocalDate(weekday, { weekday: "short" })} to ${formatLocalDate(new Date(2026, 10, 7 + firstDay), { weekday: "short" })}`}
            options={WEEK_STARTS.map((d) => d.label)}
            selected={labelOf(WEEK_STARTS, (d) => d.day === firstDay)}
            onChange={(label) => {
              const picked = WEEK_STARTS.find((d) => d.label === label) ?? WEEK_STARTS[0];
              setFirstDayOfWeekPreference(picked.id);
              setFirstDay(picked.day);
            }}
          />
          <Group
            label="Clock"
            example={formatTime(now, { format: clock })}
            options={CLOCKS.map((c) => c.label)}
            selected={labelOf(CLOCKS, (c) => c.id === clock)}
            onChange={(label) => {
              const picked = CLOCKS.find((c) => c.label === label) ?? CLOCKS[0];
              setTimeFormatPreference(picked.id);
              setClock(picked.id);
              void reschedule();
            }}
          />
          <SingleSelectSection
            title="A new day starts at"
            footer="Work nights? Meals before this time still count for the day before."
            options={dayStarts}
            selected={String(DAY_STARTS.find((m) => m === dayStart) ?? 0)}
            onSelect={(id) => {
              change({ dayRolloverMinutes: Number(id) });
            }}
          />
        </View>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space["2xl"] },
  group: { gap: space.sm },
  head: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: space.md },
  example: { flexGrow: 1, textAlign: "right" },
});
