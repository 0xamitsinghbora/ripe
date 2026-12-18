import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import Switch from "@/components/ui/Switch";
import { useAnalyticsOptOut } from "@/lib/analytics";
import type { ProfileData } from "@/shared/domain";
import { Link } from "expo-router";

type Props = {
  measurementSystem?: ProfileData["measurementSystem"];
};

/** How the app behaves: units, alerts, Health, look, analytics consent. */
export default function ProfilePreferencesSection({
  measurementSystem,
}: Props) {
  const [optedOut, setOptedOut] = useAnalyticsOptOut();

  return (
    <ListSection title="App">
      <Link href={"/app/(settings)/units"} asChild>
        <ListRow
          title="Units & schedule"
          value={
            measurementSystem === "imperial"
              ? "Imperial"
              : "Metric"
          }
        />
      </Link>
      <Link href={"/app/(settings)/notifications"} asChild>
        <ListRow title="Notifications" />
      </Link>
      <Link href={"/app/(settings)/health"} asChild>
        <ListRow title="Health Connect" />
      </Link>
      <Link href={"/app/(settings)/theme"} asChild>
        <ListRow title="Appearance" />
      </Link>
      <ListRow
        title="Share anonymous analytics"
        subtitle="Helps improve food recognition and app stability"
        trailing={
          <Switch
            value={!optedOut}
            onValueChange={(enabled) => {
              setOptedOut(!enabled);
            }}
            accessibilityLabel="Share anonymous analytics"
          />
        }
      />
    </ListSection>
  );
}
