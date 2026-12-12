import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import useColors from "@/lib/ui/useColors";
import { gutter, minTouch, radius, space } from "@/lib/ui/tokens";
import Text from "../ui/Text";
import PressableScale from "../ui/PressableScale";
import { FlameIcon } from "lucide-react-native";
import { useStreak } from "@/lib/progress/useProgress";
import { useTranslation } from "@/lib/i18n";
import { formatLocalDate } from "@/lib/units/temporal";

type Props = {
  date: Date;
  isToday?: boolean;
  onJumpToday?: () => void;
};

/** Which day you're looking at, and the streak. The tab bar already says "Ripe". */
export default function HomeHeader({ date, isToday = true, onJumpToday }: Props) {
  const { color } = useColors();
  const { t } = useTranslation();
  const router = useRouter();
  const streak = useStreak();
  // An at-risk streak is still alive; the hollow flame says "log today to keep it".
  const flame = streak.current > 0 ? color("warning") : color("textTertiary");
  const title = isToday ? t("tabs.today") : formatLocalDate(date, { weekday: "long" });
  const subtitle = formatLocalDate(date, isToday ? { weekday: "long", day: "numeric", month: "long" } : { day: "numeric", month: "long" });

  return (
    <View style={styles.root}>
      <View style={styles.titles}>
        <Text variant="caption" tone="textSecondary" numberOfLines={1}>
          {subtitle}
        </Text>
        <Text variant="title1" numberOfLines={1}>
          {title}
        </Text>
      </View>
      <View style={styles.actions}>
        {!isToday && onJumpToday ? (
          <PressableScale
            feedback="selection"
            onPress={onJumpToday}
            accessibilityRole="button"
            accessibilityLabel={t("tabs.today")}
            style={[styles.pill, { backgroundColor: color("accentSoft") }]}
          >
            <Text variant="subhead" weight="600" color={color("accent")}>
              {t("tabs.today")}
            </Text>
          </PressableScale>
        ) : null}
        <PressableScale
          feedback="light"
          onPress={() => {
            router.navigate("/app/(home)/weekly-report");
          }}
          accessibilityRole="button"
          accessibilityLabel={t("streak.a11y", { count: streak.current })}
          style={[styles.pill, styles.streak, { backgroundColor: color("fill", 0.7) }]}
        >
          <FlameIcon size={16} color={flame} fill={streak.isAtRisk || streak.current === 0 ? "transparent" : flame} />
          <Text variant="subhead" weight="600" numeric>
            {streak.current}
          </Text>
        </PressableScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    gap: space.md,
    paddingHorizontal: gutter,
    paddingTop: space.md,
    paddingBottom: space.sm,
  },
  titles: {
    flex: 1,
    minWidth: 0,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  pill: {
    minHeight: 40,
    minWidth: minTouch,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  streak: {
    flexDirection: "row",
    gap: space.xs,
  },
});
