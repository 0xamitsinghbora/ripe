import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import type { ProfileData } from "@/shared/domain";
import { Link } from "expo-router";

type Props = {
  measurementSystem?: ProfileData["measurementSystem"];
};

/** How the app behaves: units, alerts, Health, look. */
export default function ProfilePreferencesSection({
  measurementSystem,
}: Props) {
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
    </ListSection>
  );
}
