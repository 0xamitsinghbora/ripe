import { StyleSheet, View } from "react-native";
import { type Href, useRouter } from "expo-router";
import RipeLogo from "@/assets/svg/ripe-logo.svg";
import useColors from "@/lib/ui/useColors";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import RTLMirror from "../ui/RTLMirror";
import Text from "../ui/Text";
import PressableScale from "../ui/PressableScale";
import { ChevronRightIcon, FlameIcon } from "lucide-react-native";
import SafeArea from "../ui/SafeArea";
import { useStreak } from "@/lib/progress/useProgress";
import { useTranslation } from "@/lib/i18n";

type Props = {
  isToday?: boolean;
  onJumpToday?: () => void;
};

export default function HomeHeader({ isToday = true, onJumpToday }: Props) {
  const { color } = useColors();
  const { t } = useTranslation();
  const router = useRouter();
  const streak = useStreak();
  // An at-risk streak is still alive; the hollow flame says "log today to keep it".
  const flame = streak.current > 0 ? color("warning") : color("textTertiary");

  return (
    <SafeArea edges={["left", "right"]} style={styles.safeArea}>
      <View style={styles.logoContainer}>
        <RipeLogo width={22} height={22} color={color("text")} />
        <Text variant="title2">Ripe</Text>
      </View>
      <View style={styles.actions}>
        {!isToday && onJumpToday ? (
          <PressableScale
            feedback="selection"
            onPress={onJumpToday}
            accessibilityRole="button"
            accessibilityLabel={t("tabs.today")}
            style={[styles.todayPill, { backgroundColor: color("accentSoft") }]}
          >
            <Text variant="subhead" weight="600" color={color("accent")}>
              {t("tabs.today")}
            </Text>
          </PressableScale>
        ) : null}
        <PressableScale
          feedback="light"
          onPress={() => {
            router.navigate("/app/(home)/weekly-report" as Href);
          }}
          accessibilityRole="button"
          accessibilityLabel={t("streak.a11y", { count: streak.current })}
          style={[styles.streak, { backgroundColor: color("fill", 0.7) }]}
        >
          <FlameIcon size={16} color={flame} fill={streak.isAtRisk ? "transparent" : flame} />
          <Text variant="subhead" weight="600" numeric>
            {streak.current}
          </Text>
          <RTLMirror>
            <ChevronRightIcon size={14} color={color("textTertiary")} />
          </RTLMirror>
        </PressableScale>
      </View>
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
    paddingBottom: space.md,
    backgroundColor: "transparent",
  },
  logoContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  todayPill: {
    minHeight: minTouch,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  streak: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    minHeight: minTouch,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    minWidth: 56,
    justifyContent: "center",
  },
});
