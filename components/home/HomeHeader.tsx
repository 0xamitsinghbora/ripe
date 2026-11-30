import { StyleSheet, View } from "react-native";
import { type Href, useRouter } from "expo-router";
import RipeLogo from "@/assets/svg/ripe-logo.svg";
import useColors from "@/lib/ui/useColors";
import { radius, space } from "@/lib/ui/tokens";
import Text from "../ui/Text";
import PressableScale from "../ui/PressableScale";
import { FlameIcon } from "lucide-react-native";
import SafeArea from "../ui/SafeArea";
import { useStreak } from "@/lib/progress/useProgress";
import { useTranslation } from "@/lib/i18n";

export default function HomeHeader() {
  const { color } = useColors();
  const { t } = useTranslation();
  const router = useRouter();
  const streak = useStreak();
  // An at-risk streak is still alive; the hollow flame says "log today to keep it".
  const flame = streak.current > 0 ? color("warning") : color("textTertiary");

  return (
    <SafeArea edges={["left", "right"]} style={styles.safeArea}>
      <View style={styles.logoContainer}>
        <RipeLogo width={26} height={26} color={color("text")} />
        <Text variant="title1">Ripe</Text>
      </View>
      <PressableScale
        feedback="light"
        onPress={() => {
          router.navigate("/app/(home)/weekly-report" as Href);
        }}
        accessibilityRole="button"
        accessibilityLabel={t("streak.a11y", { count: streak.current })}
        style={[styles.streak, { backgroundColor: color("surface") }]}
      >
        <FlameIcon size={18} color={flame} fill={streak.isAtRisk ? "transparent" : flame} />
        <Text variant="headline" numeric>
          {streak.current}
        </Text>
      </PressableScale>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: space.sm,
    paddingBottom: space.lg,
    backgroundColor: "transparent",
  },
  logoContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  streak: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    minWidth: 56,
    justifyContent: "center",
  },
});
