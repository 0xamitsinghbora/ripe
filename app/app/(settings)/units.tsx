import { useRouter } from "expo-router";
import safeGoBack from "@/lib/ui/safeGoBack";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import SingleSelectSection, {
  type SingleSelectOption,
} from "@/components/settings/SingleSelectSection";
import { Toast } from "@/components/ui/Toast";
import {
  ScreenFooter,
  ScreenFooterButton,
} from "@/components/ui/screen/ScreenFooter";
import {
  ScreenMain,
  ScreenMainScrollView,
  ScreenMainTitle,
} from "@/components/ui/screen/ScreenMain";
import { useProfile } from "@/lib/db/hooks";
import { space } from "@/lib/ui/tokens";
import { updateProfileData } from "@/lib/db/repositories/profileRepository";
import {
  getFirstDayOfWeekPreference,
  getTimeFormatPreference,
  setFirstDayOfWeekPreference,
  setTimeFormatPreference,
} from "@/lib/db/repositories/settingsRepository";
import {
  type FirstDayOfWeekPreference,
  type TimeFormatPreference,
  formatTime,
  getDefaultFirstDayOfWeek,
  getDefaultTimeFormat,
  resolveFirstDayOfWeek,
  resolveTimeFormat,
} from "@/lib/units/temporal";
import { reschedule } from "@/lib/notifications/notifications";
import type { MeasurementSystem } from "@/shared/domain";


const DAY_LABELS = { 0: "Sunday", 1: "Monday", 6: "Saturday" } as const;
const dayLabel = (day: 0 | 1 | 6) => DAY_LABELS[day];
const clockLabel = (f: "12h" | "24h") => (f === "12h" ? "12-hour" : "24-hour");

const SYSTEM_OPTIONS: SingleSelectOption<MeasurementSystem>[] = [
  { id: "metric", title: "Metric", subtitle: "Kilograms, centimeters, grams" },
  { id: "imperial", title: "Imperial", subtitle: "Pounds, feet & inches, ounces" },
];

const firstDayOptions = (): SingleSelectOption<FirstDayOfWeekPreference>[] => [
  {
    id: "auto",
    title: `Automatic (${dayLabel(getDefaultFirstDayOfWeek())})`,
    subtitle: "Default for India",
  },
  { id: "sunday", title: "Sunday", subtitle: "Traditional week start in India" },
  { id: "monday", title: "Monday", subtitle: "ISO standard work week" },
  { id: "saturday", title: "Saturday", subtitle: "Start week on Saturday" },
];

const ROLLOVER_PRESETS = [
  { id: "0", minutes: 0, subtitle: "Default calendar day" },
  { id: "240", minutes: 240, subtitle: "Late sleepers & early shifts" },
  { id: "360", minutes: 360, subtitle: "Night shift (e.g. 4 PM – 8 AM schedule)" },
  { id: "480", minutes: 480, subtitle: "Late night shift" },
  { id: "600", minutes: 600, subtitle: "Mid-morning rollover" },
  { id: "720", minutes: 720, subtitle: "Noon rollover" },
] as const;

type RolloverId = (typeof ROLLOVER_PRESETS)[number]["id"];

function initialRolloverId(minutes?: number): RolloverId {
  const key = String(minutes ?? 0);
  return ROLLOVER_PRESETS.some((p) => p.id === key) ? (key as RolloverId) : "0";
}

const rolloverOptions = (clock: "12h" | "24h"): SingleSelectOption<RolloverId>[] =>
  ROLLOVER_PRESETS.map((preset) => ({
    id: preset.id,
    title:
      preset.minutes === 0
        ? "Midnight (12:00 AM)"
        : formatTime(new Date(2000, 0, 1, Math.floor(preset.minutes / 60), preset.minutes % 60), { format: clock }),
    subtitle: preset.subtitle,
  }));

const timeFormatOptions = (): SingleSelectOption<TimeFormatPreference>[] => [
  {
    id: "auto",
    title: `Automatic (${clockLabel(getDefaultTimeFormat())})`,
    subtitle: "Default for India",
  },
  { id: "12h", title: clockLabel("12h"), subtitle: "2:30 PM" },
  { id: "24h", title: clockLabel("24h"), subtitle: "14:30" },
];

export default function UnitsScreen() {
  const router = useRouter();
  const profile = useProfile();

  const [system, setSystem] = useState<MeasurementSystem>(
    profile.data?.measurementSystem ?? "metric",
  );
  const [firstDay, setFirstDay] = useState<FirstDayOfWeekPreference>(
    getFirstDayOfWeekPreference(),
  );
  const [timeFormat, setTimeFormat] = useState<TimeFormatPreference>(
    getTimeFormatPreference(),
  );
  const [dayRollover, setDayRollover] = useState<RolloverId>(() =>
    initialRolloverId(profile.data?.dayRolloverMinutes),
  );
  const resolvedClock = resolveTimeFormat(timeFormat);

  const save = () => {
    if (profile.data) {
      updateProfileData({
        ...profile.data,
        measurementSystem: system,
        dayRolloverMinutes: Number(dayRollover),
      });
      void reschedule();
    }
    setFirstDayOfWeekPreference(firstDay);
    setTimeFormatPreference(timeFormat);

    const day = dayLabel(resolveFirstDayOfWeek(firstDay));
    const clock = clockLabel(resolveTimeFormat(timeFormat));
    Toast.show({
      text: `Saved · ${system === "imperial" ? "Imperial" : "Metric"}, ${day}, ${clock}`,
      variant: "success",
    });
    safeGoBack(router);
  };

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView
        safeAreaProps={{ edges: ["left", "right"] }}
      >
        <ScreenMainTitle
          description="Defaults for units, week start and clock are tuned for India. Change any of them below."
        />

        <View style={styles.sections}>
          <SingleSelectSection
            title="Measurement system"
            options={SYSTEM_OPTIONS}
            selected={system}
            onSelect={setSystem}
          />
          <SingleSelectSection
            title="First day of the week"
            options={firstDayOptions()}
            selected={firstDay}
            onSelect={setFirstDay}
          />
          <SingleSelectSection
            title="Time format"
            options={timeFormatOptions()}
            selected={timeFormat}
            onSelect={setTimeFormat}
          />
          <SingleSelectSection
            title="Day rollover time"
            footer="Night-shift mode: meals logged after midnight still count toward today's waking day until this time."
            options={rolloverOptions(resolvedClock)}
            selected={dayRollover}
            onSelect={setDayRollover}
          />
        </View>
      </ScreenMainScrollView>

      <ScreenFooter>
        <ScreenFooterButton onPress={save}>Save</ScreenFooterButton>
      </ScreenFooter>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  sections: {
    gap: space["2xl"],
    paddingBottom: space["2xl"],
  },
});
