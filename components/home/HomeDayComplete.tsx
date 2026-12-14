import ListRow from "@/components/ui/ListRow";
import SafeArea from "@/components/ui/SafeArea";
import Switch from "@/components/ui/Switch";
import { useProfile } from "@/lib/db/hooks";
import { setDayIncomplete } from "@/lib/db/repositories/profileRepository";
import { space } from "@/lib/ui/tokens";
import { StyleSheet } from "react-native";

/**
 * For a past day: "not everything was logged". Such a day is left out when
 * the burn is measured, instead of reading as a day of eating less.
 */
export default function HomeDayComplete({ day }: { day: number }) {
  const isIncomplete = (useProfile().incompleteDays ?? []).includes(day);
  return (
    <SafeArea edges={["left", "right"]} style={styles.safeArea}>
      <ListRow
        title="Not everything was logged"
        subtitle="This day is left out when your daily burn is measured."
        trailing={
          <Switch
            value={isIncomplete}
            accessibilityLabel="Not everything was logged"
            onValueChange={(value) => {
              setDayIncomplete(day, value);
            }}
          />
        }
      />
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 0,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
  },
});
