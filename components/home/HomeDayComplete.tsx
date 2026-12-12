import ListRow from "@/components/ui/ListRow";
import SafeArea from "@/components/ui/SafeArea";
import Switch from "@/components/ui/Switch";
import { useProfile } from "@/lib/db/hooks";
import { setDayIncomplete } from "@/lib/db/repositories/profileRepository";
import { useTranslation } from "@/lib/i18n";
import { space } from "@/lib/ui/tokens";
import { StyleSheet } from "react-native";

/**
 * For a past day: "not everything was logged". Such a day is left out when
 * the burn is measured, instead of reading as a day of eating less (ISS-057).
 */
export default function HomeDayComplete({ day }: { day: number }) {
  const { t } = useTranslation();
  const isIncomplete = (useProfile().incompleteDays ?? []).includes(day);
  return (
    <SafeArea edges={["left", "right"]} style={styles.safeArea}>
      <ListRow
        title={t("home.dayIncomplete")}
        subtitle={t("home.dayIncompleteBody")}
        trailing={
          <Switch
            value={isIncomplete}
            accessibilityLabel={t("home.dayIncomplete")}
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
