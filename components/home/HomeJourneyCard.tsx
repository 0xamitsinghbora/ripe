import { CheckIcon, StarIcon } from "lucide-react-native";
import SafeArea from "@/components/ui/SafeArea";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { isProtected } from "@/lib/body/safety";
import { useProfile } from "@/lib/db/hooks";
import { useTranslation } from "@/lib/i18n";
import { getJourneyView } from "@/lib/nutrition/checkpoints";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { formatWeight } from "@/lib/units/localization";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

const DOT = 18;

/**
 * The plan as game checkpoints: which one is next, how far to it, and the
 * whole path as dots. Passed checkpoints stay passed through plan updates.
 */
export default function HomeJourneyCard() {
  const { t } = useTranslation();
  const { color } = useColors();
  const { data } = useProfile();
  // Once a visit: by-time checkpoints don't need a live clock.
  const [now] = useState(() => Date.now());
  if (!data || isProtected(data) || data.goalReachedAt !== undefined) return null;
  const view = getJourneyView(data, now);
  if (!view) return null;

  const system = data.measurementSystem;
  const { number, total, reached, next, progress, left } = view;
  const leftText =
    left.kind === "weeks"
      ? t("journey.weeksLeft", { count: left.amount })
      : t("journey.kgLeft", { amount: formatWeight(left.amount, system, true) });
  const target = next.isGoal
    ? t("journey.goalAt", { weight: formatWeight(next.weight, system) })
    : formatWeight(next.weight, system);

  return (
    <SafeArea edges={["left", "right"]} style={styles.safeArea}>
      <Surface style={styles.card}>
        <View style={styles.header}>
          <Text variant="headline" numeric style={styles.headerText}>
            {next.isGoal ? t("journey.finalStretch") : t("journey.title", { number, total })}
          </Text>
          <Text variant="caption" tone="textSecondary" style={styles.headerText}>
            {[t(`twinGoal.plan.${next.plan}`), data.pace && t(`twinGoal.effort.${data.pace}`)]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        </View>

        <View style={styles.path} accessibilityLabel={t("journey.title", { number, total })}>
          {Array.from({ length: total }, (_, i) => {
            const isDone = i < reached;
            const isCurrent = i === reached;
            const isLast = i === total - 1;
            return (
              <View key={i} style={i === 0 ? styles.firstStop : styles.stop}>
                {i > 0 && (
                  <View
                    style={[styles.link, { backgroundColor: isDone || isCurrent ? color("accent") : color("border") }]}
                  />
                )}
                <View
                  style={[
                    styles.dot,
                    {
                      backgroundColor: isDone ? color("accentSoft") : color("bg"),
                      borderColor: isDone || isCurrent ? color("accent") : color("border"),
                      borderWidth: isCurrent ? 2 : 1.5,
                    },
                  ]}
                >
                  {isLast ? (
                    <StarIcon
                      size={10}
                      strokeWidth={2}
                      color={isDone || isCurrent ? color("accent") : color("textSecondary")}
                      fill={isDone ? color("accent") : "transparent"}
                    />
                  ) : isDone ? (
                    <CheckIcon size={10} strokeWidth={2.5} color={color("accent")} />
                  ) : (
                    <Text
                      variant="caption"
                      weight="600"
                      numeric
                      style={{ color: isCurrent ? color("accent") : color("textSecondary") }}
                    >
                      {String(i + 1)}
                    </Text>
                  )}
                </View>
              </View>
            );
          })}
        </View>

        <View
          style={[styles.track, { backgroundColor: color("fill") }]}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={leftText}
          accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
        >
          <View
            style={[styles.bar, { width: `${Math.round(progress * 100)}%`, backgroundColor: color("accent") }]}
          />
        </View>
        <View style={styles.footer}>
          <Text variant="subhead" weight="500" numeric style={styles.headerText}>
            {leftText}
          </Text>
          <Text variant="subhead" tone="textSecondary" numeric style={styles.headerText}>
            {target}
          </Text>
        </View>
      </Surface>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    paddingHorizontal: space.lg,
    paddingBottom: space.md,
  },
  card: {
    gap: space.md,
  },
  header: {
    gap: 2,
  },
  headerText: {
    flexShrink: 1,
  },
  path: {
    flexDirection: "row",
    alignItems: "center",
  },
  stop: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
  },
  firstStop: {
    flexDirection: "row",
    alignItems: "center",
  },
  link: {
    flex: 1,
    height: 2,
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  track: {
    height: 4,
    borderRadius: radius.full,
    overflow: "hidden",
  },
  bar: {
    height: "100%",
    borderRadius: radius.full,
  },
  footer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: space.sm,
  },
});
