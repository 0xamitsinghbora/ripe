import { useRouter } from "expo-router";
import { useState } from "react";
import { Platform } from "react-native";
import TravelSheet from "@/components/travel/TravelSheet";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import { useTheme } from "@/context/ThemeContext";
import { cycleValue } from "@/lib/body/cycle";
import { useCycleLog } from "@/lib/body/cycleStore";
import { useFamily } from "@/lib/family/familySync";
import { useHealthState } from "@/lib/health/healthConnect";
import { useNotificationSettings } from "@/lib/notifications/notifications";
import { remindersValue } from "@/lib/notifications/reminderSummary";
import { useEntitlementState } from "@/lib/pricing/entitlementStore";
import { skinSettingsValue } from "@/lib/skin/skinSettingsValue";
import type { ProfileData } from "@/shared/domain";

const THEME_NAMES = { system: "Match phone", light: "Light", dark: "Dark" } as const;

/** Every setting with what it's set to now. */
export default function ProfileSettingsRows({ data, now }: { data: ProfileData | undefined; now: number }) {
  const router = useRouter();
  const reminders = useNotificationSettings();
  const health = useHealthState();
  const family = useFamily();
  const cycle = useCycleLog();
  const { preference } = useTheme();
  const { isPaid } = useEntitlementState();
  const [isTravelOpen, setIsTravelOpen] = useState(false);
  const people = family?.members.length;

  return (
    <>
      <ListSection>
        <ListRow
          title="Reminders"
          value={remindersValue(reminders)}
          onPress={() => {
            router.push("/app/(settings)/notifications");
          }}
        />
        <ListRow
          title={Platform.OS === "ios" ? "Apple Health" : "Health Connect"}
          value={Platform.OS === "ios" ? "Not available" : health.connected ? "Connected" : "Off"}
          onPress={() => {
            router.push("/app/(settings)/health");
          }}
        />
        <ListRow
          title="Family"
          value={people === undefined ? "Not set up" : people === 1 ? "1 person" : `${people} people`}
          onPress={() => {
            router.push("/app/(settings)/family");
          }}
        />
        <ListRow
          title="Household"
          value={data?.household?.enabled ? "Cooking for 2" : "Just you"}
          onPress={() => {
            router.push("/app/(settings)/household");
          }}
        />
        <ListRow
          title="Travel mode"
          value={data?.travel?.active ? "On" : "Off"}
          onPress={() => {
            setIsTravelOpen(true);
          }}
        />
        <ListRow
          title="Units"
          value={data?.measurementSystem === "imperial" ? "lb · ft" : "kg · cm"}
          onPress={() => {
            router.push("/app/(settings)/units");
          }}
        />
        <ListRow
          title="Appearance"
          value={THEME_NAMES[preference]}
          onPress={() => {
            router.push("/app/(settings)/theme");
          }}
        />
        {data?.sex === "female" ? (
          <ListRow
            title="Cycle"
            value={cycleValue(cycle, now, data.menopauseStage)}
            onPress={() => {
              router.push("/app/(settings)/cycle");
            }}
          />
        ) : null}
        <ListRow
          title="Skin"
          value={isPaid ? skinSettingsValue(data?.skinConcerns) : "Pro"}
          onPress={() => {
            router.push("/app/(settings)/skin");
          }}
        />
      </ListSection>
      {/* Outside the group: a child there would get a row separator. */}
      <TravelSheet
        visible={isTravelOpen}
        onClose={() => {
          setIsTravelOpen(false);
        }}
      />
    </>
  );
}
