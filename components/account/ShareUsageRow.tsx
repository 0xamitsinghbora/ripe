import ListRow from "@/components/ui/ListRow";
import Switch from "@/components/ui/Switch";
import { useAnalyticsOptOut } from "@/lib/analytics";

/** Usage statistics: off until turned on, here or in onboarding. */
export default function ShareUsageRow() {
  const [isOptedOut, setIsOptedOut] = useAnalyticsOptOut();
  return (
    <ListRow
      title="Share how I use the app"
      subtitle="Screens, goal, diet, meal calories and crashes, to make Ripe better"
      trailing={
        <Switch
          value={!isOptedOut}
          accessibilityLabel="Share how I use the app"
          onValueChange={(on) => {
            setIsOptedOut(!on);
          }}
        />
      }
    />
  );
}
