import { StyleSheet, View } from "react-native";
import { ActivityIcon, FlameIcon, FootprintsIcon, type LucideIcon } from "lucide-react-native";
import SafeArea from "../ui/SafeArea";
import Surface from "../ui/Surface";
import Text from "../ui/Text";
import { useHealthState, useHealthToday } from "@/lib/health/healthConnect";
import { useTranslation } from "@/lib/i18n";
import useSafetyGate from "@/lib/body/useSafetyGate";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

function Figure({ Icon, value, label }: { Icon: LucideIcon; value: string; label: string }) {
  const { color } = useColors();
  return (
    <View style={styles.figure}>
      <Icon size={18} strokeWidth={1.75} color={color("textSecondary")} />
      <Text variant="headline" numeric>
        {value}
      </Text>
      <Text variant="caption" tone="textSecondary">
        {label}
      </Text>
    </View>
  );
}

/** Today's steps, active calories and workout time from Health Connect. */
export default function HomeActivityCard() {
  const { t } = useTranslation();
  const { connected } = useHealthState();
  const today = useHealthToday();
  const { hidesBodyNumbers } = useSafetyGate();
  if (!connected || !today) return null;

  return (
    <SafeArea edges={["left", "right"]} style={styles.safeArea}>
      <Surface style={styles.card}>
        <Text variant="headline">{t("healthConnect.today")}</Text>
        <View style={styles.row}>
          <Figure Icon={FootprintsIcon} value={today.steps.toLocaleString()} label={t("healthConnect.steps")} />
          {/* No calorie counters behind the eating-disorder gate (ISS-021). */}
          {!hidesBodyNumbers && (
            <Figure Icon={FlameIcon} value={`${today.activeKcal}`} label={t("healthConnect.activeKcal")} />
          )}
          <Figure Icon={ActivityIcon} value={`${today.workoutMinutes}`} label={t("healthConnect.workoutMin")} />
        </View>
      </Surface>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 0,
  },
  card: {
    gap: space.md,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  figure: {
    flex: 1,
    alignItems: "center",
    gap: 2,
  },
});
