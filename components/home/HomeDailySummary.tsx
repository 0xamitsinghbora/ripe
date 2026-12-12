import { useRouter } from "expo-router";
import { ChevronRightIcon, FlameIcon } from "lucide-react-native";
import { I18nManager, StyleSheet, View } from "react-native";
import AnimatedNumber from "@/components/ui/AnimatedNumber";
import PressableScale from "@/components/ui/PressableScale";
import ProgressRing from "@/components/ui/ProgressRing";
import RTLMirror from "@/components/ui/RTLMirror";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useProfile } from "@/lib/db/hooks";
import type { MacrosType } from "@/lib/db/types";
import { useTranslation } from "@/lib/i18n";
import { gutter, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  totalMacros: MacrosType;
  /** Selected day in the current week, for the nutrients screen. */
  dayIndex: number;
};

/**
 * A thin track with a fill; turns danger past the target. The track is the
 * macro's own color, faint — so the card carries color before anything is
 * logged, and each bar is identifiable at a glance.
 */
function Bar({
  ratio,
  tint,
  track,
}: {
  ratio: number;
  tint: string;
  track: string;
}) {
  const { color } = useColors();
  const over = ratio > 1;
  return (
    <View
      style={[
        styles.track,
        {
          backgroundColor: track,
          flexDirection: I18nManager.isRTL ? "row-reverse" : "row",
        },
      ]}
    >
      <View
        style={{
          width: `${Math.min(1, ratio) * 100}%`,
          backgroundColor: over ? color("danger") : tint,
          borderRadius: radius.full,
        }}
      />
    </View>
  );
}

/**
 * Today's answer to "how much is left?": one card — the big number with a
 * brand-colored ring, then the three macros. The screen's focal point.
 */
export default function HomeDailySummary({ totalMacros, dayIndex }: Props) {
  const { t } = useTranslation();
  const router = useRouter();
  const { color } = useColors();
  const { targets } = useProfile();

  const left = Math.round(targets.calories - totalMacros.calories);
  const over = left < 0;
  const calorieRatio =
    targets.calories > 0 ? totalMacros.calories / targets.calories : 0;

  const macros = [
    {
      key: "protein",
      name: t("nutrition.protein"),
      value: totalMacros.protein,
      target: targets.protein,
      tint: "protein",
    },
    {
      key: "carbs",
      name: t("nutrition.carbs"),
      value: totalMacros.carbs,
      target: targets.carbs,
      tint: "carbs",
    },
    {
      key: "fat",
      name: t("nutrition.fat"),
      value: totalMacros.fat,
      target: targets.fat,
      tint: "fat",
    },
  ] as const;

  const calorieLabel = t(over ? "nutrition.over" : "nutrition.left", {
    name: t("nutrition.calories"),
  });

  return (
    <View style={styles.root}>
      <Surface padding="none" style={styles.card}>
        <PressableScale
          scaleTo={0.99}
          accessibilityRole="button"
          accessibilityLabel={`${Math.abs(left).toLocaleString()} ${calorieLabel}`}
          onPress={() => {
            router.push("/app/(home)/calories");
          }}
          style={styles.hero}
        >
          <View style={styles.heroText}>
            <Text variant="subhead" weight="500" tone="textSecondary">
              {calorieLabel}
            </Text>
            <AnimatedNumber
              variant="display"
              tone={over ? "danger" : "text"}
              value={Math.abs(left)}
            />
            <Text variant="caption" tone="textTertiary" numeric>
              {t("home.eatenOfGoal", {
                eaten: Math.round(totalMacros.calories).toLocaleString(),
                goal: targets.calories.toLocaleString(),
              })}
            </Text>
          </View>
          <ProgressRing
            progress={calorieRatio}
            size={92}
            strokeWidth={10}
            color={over ? color("danger") : color("accent")}
            trackColor={color("accent", 0.12)}
          >
            <FlameIcon
              size={22}
              color={over ? color("danger") : color("accent")}
            />
          </ProgressRing>
        </PressableScale>
        <View style={[styles.divider, { backgroundColor: color("border") }]} />
        <View style={styles.macros}>
          {macros.map((m) => {
            const content = (
              <>
                <Text variant="caption" tone="textSecondary" numberOfLines={1}>
                  {m.name}
                </Text>
                <Text variant="headline" numeric numberOfLines={1}>
                  {Math.round(m.value)}
                  <Text variant="subhead" tone="textTertiary" numeric>
                    {` / ${Math.round(m.target)}g`}
                  </Text>
                </Text>
                <Bar
                  ratio={m.target > 0 ? m.value / m.target : 0}
                  tint={color(m.tint)}
                  track={color(m.tint, 0.14)}
                />
              </>
            );
            return m.key === "protein" ? (
              <PressableScale
                key={m.key}
                scaleTo={0.97}
                accessibilityRole="button"
                accessibilityLabel={`${m.name} ${Math.round(m.value)} / ${Math.round(m.target)}g`}
                onPress={() => {
                  router.push("/app/(home)/protein");
                }}
                style={styles.macro}
              >
                {content}
              </PressableScale>
            ) : (
              <View
                key={m.key}
                style={styles.macro}
                accessible
                accessibilityLabel={`${m.name} ${Math.round(m.value)} / ${Math.round(m.target)}g`}
              >
                {content}
              </View>
            );
          })}
        </View>
      </Surface>

      <PressableScale
        scaleTo={0.97}
        accessibilityRole="button"
        onPress={() => {
          router.push({
            pathname: "/app/(home)/nutrients",
            params: { dayIndex: String(dayIndex) },
          });
        }}
        style={styles.link}
        hitSlop={8}
      >
        <Text variant="subhead" weight="500" tone="textSecondary">
          {`${t("nutrition.fiber")}, ${t("nutrition.sugar")}, ${t("nutrition.sodium")}`}
        </Text>
        <RTLMirror>
          <ChevronRightIcon size={14} color={color("textTertiary")} />
        </RTLMirror>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    paddingHorizontal: gutter,
    paddingTop: 0,
    gap: space.lg,
  },
  card: {
    overflow: "visible",
  },
  hero: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.lg,
    padding: space.lg,
    paddingBottom: space.md,
  },
  heroText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: space.lg,
  },
  track: {
    height: 6,
    borderRadius: radius.full,
    overflow: "hidden",
  },
  macros: {
    flexDirection: "row",
    gap: space.lg,
    padding: space.lg,
    paddingTop: space.md,
  },
  macro: {
    flex: 1,
    minWidth: 0,
    gap: space.xs,
  },
  link: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    alignSelf: "flex-start",
    minHeight: 32,
  },
});
