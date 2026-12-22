import { FlagIcon, StarIcon } from "lucide-react-native";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useProfile } from "@/lib/db/hooks";
import { getJourneyAhead, getJourneyPace, getJourneyView } from "@/shared/nutrition/checkpoints";
import { formatShownAmount, shownDecimalGap } from "@/lib/nutrition/goalDisplay";
import { shortMonthLabel } from "@/lib/profile/profileSummary";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { formatWeight } from "@/lib/units/localization";
import { formatLocalDate } from "@/lib/units/temporal";
import { DAY_MS, WEEK_MS } from "@/shared/math";
import { getArrival } from "@/shared/nutrition/planTime";
import { ReactNode, useState } from "react";
import { StyleSheet, View } from "react-native";

const DOT = 18;
/** Weight and its second line under each dot. */
const LABEL_H = 36;
const LABEL_W = 72;
/** Up to this many stops (today included), every dot is labelled; past it, today, the next one and the goal. */
const LABEL_ALL_MAX = 5;

/** The profile and its journey, or null when there is no path to show. */
export function useJourney() {
  const { data } = useProfile();
  // Once a visit: by-time checkpoints don't need a live clock.
  const [now] = useState(() => Date.now());
  if (!data || data.goalReachedAt !== undefined) return null;
  const view = getJourneyView(data, now);
  return view ? { data, view, now } : null;
}

type Props = {
  /** Sits at the end of the header row (Home puts the streak there). */
  accessory?: ReactNode;
};

type Stop = {
  key: string;
  weight: number;
  /** Second line under the weight: "Today", the next checkpoint's date, or the goal month. */
  sub?: string;
  /** True for the stop whose delta is named in the header, so both use 1-decimal precision. */
  isHeaderTarget?: boolean;
  kind: "now" | "next" | "later" | "goal";
};

/**
 * The plan as a path you read left to right: today's weight, then each
 * checkpoint's weight (the next one with its date), ending at the goal's star.
 * The header says how far to the next one and whether the scale keeps pace.
 */
export default function HomeJourneyCard({ accessory }: Props) {
  const { color } = useColors();
  const journey = useJourney();
  if (!journey) return null;
  const { data, view, now } = journey;

  const system = data.measurementSystem;
  const { next, left } = view;
  const leftText =
    left.kind === "weeks"
      ? left.amount === 1 ? "1 week left" : `${left.amount} weeks left`
      : `${formatWeight(left.amount, system, true)} left`;
  const ahead = getJourneyAhead(data, now);
  const { dueAt } = getJourneyPace(data, next, now);
  const headerGap = shownDecimalGap(data.weight, next.weight, system);
  // What to do, and by when: "Lose 1.5 kg by Feb 22" (matching the 1-decimal dots below).
  const headerText =
    dueAt !== undefined && left.kind === "kg"
      ? `${next.weight < data.weight ? "Lose" : "Gain"} ${formatShownAmount(headerGap, system)} by ${formatLocalDate(dueAt, { month: "short", day: "numeric" })}`
      : leftText;
  /** When a checkpoint is due: the phases before its own, then its week in that phase. */
  const dueOf = (c: (typeof ahead)[number]) => {
    if (data.phaseStartedAt === undefined) return undefined;
    const before = (data.phases ?? [])
      .slice(0, Math.max(0, c.step - (data.stepsDone ?? 0)))
      .reduce((sum, p) => sum + (p.weeks ?? 0), 0);
    return data.phaseStartedAt + (before + c.phaseWeek) * WEEK_MS;
  };
  const shortDate = (at: number) =>
    formatLocalDate(at, at - now > 300 * DAY_MS ? { month: "short", year: "numeric" } : { month: "short", day: "numeric" });

  // A stop that shows the same weight as the one after it (a stretch holding
  // weight) folds into the later one: every dot on the path says something new.
  // Always keep `ahead[0]` so the dot referenced by the header stays visible.
  const shown = (kg: number) => formatWeight(kg, system);
  const kept = ahead.filter(
    (c, i) => i === 0 || i === ahead.length - 1 || shown(c.weight) !== shown(ahead[i + 1].weight),
  );
  const arrival = getArrival(data);
  const stops: Stop[] = [
    { key: "now", weight: data.weight, sub: "Today", kind: "now" },
    ...kept.map((c, i): Stop => {
      const isGoal = i === kept.length - 1;
      const isHeaderTarget = left.kind === "kg" && c === ahead[0];
      const due = c === ahead[0] ? dueAt : dueOf(c);
      const goalDue = arrival ?? due;
      return {
        key: `${c.step}-${c.phaseWeek}`,
        weight: c.weight,
        sub: isGoal
          ? goalDue !== undefined && goalDue > now
            ? shortMonthLabel(goalDue, now)
            : "Goal"
          : due !== undefined
            ? shortDate(due)
            : undefined,
        isHeaderTarget,
        kind: isGoal ? "goal" : i === 0 ? "next" : "later",
      };
    }),
  ];
  // A long plan keeps the dots but labels only today, the next one and the goal.
  const labelAll = stops.length <= LABEL_ALL_MAX;
  const weightOf = (stop: Stop) =>
    stop.kind === "now" || stop.isHeaderTarget ? formatWeight(stop.weight, system, true) : shown(stop.weight);
  const a11y = stops
    .map((s) => [weightOf(s), s.kind === "goal" && s.sub !== "Goal" ? "Goal" : undefined, s.sub].filter(Boolean).join(" "))
    .join(", ");

  return (
    <Surface padding="md" style={styles.card}>
      <View style={styles.headerRow}>
        {/* How far to the next checkpoint: the path below says the rest. */}
        <Text variant="headline" numeric numberOfLines={1} style={styles.header}>
          {headerText}
        </Text>
        {accessory}
      </View>

      <View style={styles.path} accessible accessibilityLabel={`${headerText}. ${a11y}`}>
        {stops.map((stop, i) => {
          const accent = stop.kind !== "later";
          const labelled = labelAll || stop.kind !== "later";
          return (
            <View key={stop.key} style={i === 0 ? styles.firstStop : styles.stop}>
              {/* The stretch you're on now is the accent; the road after it is quiet. */}
              {i > 0 && (
                <View
                  style={[styles.link, { backgroundColor: stop.kind === "next" ? color("accent", 0.45) : color("border") }]}
                />
              )}
              <View style={styles.dotWrap}>
                {stop.kind === "goal" ? (
                  // The finish: the accent, filled, with a star.
                  <View style={[styles.dot, { backgroundColor: color("accent"), borderColor: color("accent") }]}>
                    <StarIcon size={10} strokeWidth={2} color={color("onAccent")} fill={color("onAccent")} />
                  </View>
                ) : (
                  <View
                    style={[
                      styles.dot,
                      // You are here: solid accent in a soft halo. Next: solid accent. Later: a quiet ring.
                      stop.kind === "now"
                        ? { backgroundColor: color("accent"), borderColor: color("accentSoft"), borderWidth: 4 }
                        : stop.kind === "next"
                          ? { backgroundColor: color("accent"), borderColor: color("accent"), borderWidth: 2 }
                          : { backgroundColor: color("surface"), borderColor: color("textTertiary", 0.5), borderWidth: 2 },
                    ]}
                  >
                    {/* The checkpoint you're heading for carries a flag. */}
                    {stop.kind === "next" ? (
                      <FlagIcon size={10} strokeWidth={2} color={color("onAccent")} fill={color("onAccent")} />
                    ) : null}
                  </View>
                )}
                {labelled ? (
                  <View style={styles.label}>
                    <Text
                      variant="caption"
                      weight={accent ? "600" : "400"}
                      numeric
                      numberOfLines={1}
                      style={{
                        textAlign: "center",
                        color:
                          stop.kind === "next" ? color("accent") : stop.kind === "goal" ? color("accent") : accent ? color("text") : color("textSecondary"),
                      }}
                    >
                      {weightOf(stop)}
                    </Text>
                    {stop.sub ? (
                      <Text variant="caption" tone="textTertiary" numeric numberOfLines={1} style={styles.center}>
                        {stop.sub}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.md,
    paddingHorizontal: space.lg,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  header: {
    flex: 1,
    minWidth: 0,
  },
  path: {
    flexDirection: "row",
    alignItems: "center",
    // Room for the two lines hanging under the dots.
    paddingBottom: LABEL_H,
    paddingHorizontal: space.md,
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
  dotWrap: {
    width: DOT,
    alignItems: "center",
  },
  label: {
    position: "absolute",
    top: DOT + 4,
    left: (DOT - LABEL_W) / 2,
    width: LABEL_W,
    alignItems: "center",
  },
  center: {
    textAlign: "center",
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
});
