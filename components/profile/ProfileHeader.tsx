import Icon from "@/components/ui/Icon";
import SafetyNotice from "@/components/ui/SafetyNotice";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useTranslation } from "@/lib/i18n";
import { radius, space } from "@/lib/ui/theme";
import useColors from "@/lib/ui/useColors";
import type { SafetyGate } from "@/shared/safety";
import type { ProfileData } from "@/shared/domain";
import { UserRoundIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";

type Props = {
  data?: ProfileData;
  age: number;
  accountDisplay?: string | null;
  safetyGate?: SafetyGate;
  missedPeriods: boolean;
  hidesTargets: boolean;
};

/**
 * Top identity and goal header for the Profile tab. Uses a soft-tinted initial
 * or icon badge and clean prose metadata instead of dot-joined template copy.
 */
export default function ProfileHeader({
  data,
  age,
  accountDisplay,
  safetyGate,
  missedPeriods,
  hidesTargets,
}: Props) {
  const { t } = useTranslation();
  const { color } = useColors();

  const goalLabels: Record<string, string> = {
    lose: t("profile.fatLoss"),
    maintain: t("profile.maintenance"),
    gain: t("profile.muscleGain"),
  };

  const initial = accountDisplay?.trim().charAt(0).toUpperCase();
  const sexLabel = data?.sex === "male" ? t("profile.male") : t("profile.female");

  return (
    <View style={styles.container}>
      <Text variant="title1" style={styles.title}>
        {t("profile.title")}
      </Text>

      {data ? (
        <Surface padding="lg" style={styles.card}>
          <View
            accessible={false}
            style={[styles.avatar, { backgroundColor: color("accentSoft") }]}
          >
            {initial ? (
              <Text variant="title2" tone="accent">
                {initial}
              </Text>
            ) : (
              <Icon icon={UserRoundIcon} size="lg" tone="accent" />
            )}
          </View>
          <View style={styles.meta}>
            <Text variant="title2" numberOfLines={1}>
              {/* Calories stay steady behind a safety gate: never "Fat loss". */}
              {hidesTargets ? t("profile.maintenance") : (goalLabels[data.goal] ?? data.goal)}
            </Text>
            <Text variant="subhead" tone="textSecondary" numberOfLines={2}>
              {`${t("common.yearsOld", { count: age })}, ${sexLabel}`}
            </Text>
          </View>
        </Surface>
      ) : null}

      {safetyGate !== undefined ? (
        <SafetyNotice gate={safetyGate} missedPeriods={missedPeriods} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: space.md,
  },
  title: {
    paddingTop: space.sm,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.lg,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  meta: {
    flex: 1,
    gap: 2,
  },
});
