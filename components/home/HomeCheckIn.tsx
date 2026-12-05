import Button from "@/components/ui/Button";
import SafeArea from "@/components/ui/SafeArea";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import LogWeightModal from "@/components/weight/LogWeightModal";
import { isProtected } from "@/lib/body/safety";
import { wouldTapeHelp } from "@/lib/body/replan";
import { useAllMeals, useProfile } from "@/lib/db/hooks";
import {
  applyPlanUpdate,
  declineTape,
  dismissPlanNotice,
  skipLook,
  snoozeWeighIn,
} from "@/lib/db/repositories/profileRepository";
import { useTranslation } from "@/lib/i18n";
import useCheckIn from "@/lib/nutrition/useCheckIn";
import { space } from "@/lib/ui/tokens";
import { formatWeight } from "@/lib/units/localization";
import { formatLocalDate } from "@/lib/units/temporal";
import { type Href, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  enableNotifications,
  hasAskedForNotifications,
  markAskedForNotifications,
} from "@/lib/notifications/notifications";
import { StyleSheet, View } from "react-native";

type CardContent = {
  title: string;
  lines: string[];
  action: string;
  onAction: () => void;
  onSkip?: () => void;
};

/** Keeps the plan up to date, says what changed, and asks for what it needs. */
export default function HomeCheckIn() {
  const { t } = useTranslation();
  const { planNotice: notice, data, hasDeclinedTape } = useProfile();
  const router = useRouter();
  const { planUpdate, askForWeight, calibrationLeft } = useCheckIn();
  const [isLogging, setIsLogging] = useState(false);
  const hasLogged = useAllMeals().some((m) => m.status === "done");
  // Asked after the first logged meal, when a reminder clearly means something.
  const [asksReminders, setAsksReminders] = useState(() => !hasAskedForNotifications());

  useEffect(() => {
    if (planUpdate) applyPlanUpdate(planUpdate);
  }, [planUpdate]);

  const logModal = <LogWeightModal visible={isLogging} setVisible={setIsLogging} />;

  let card: CardContent | undefined;
  if (notice) {
    const system = data?.measurementSystem;
    const { fromArrival, toArrival } = notice;
    const moved = fromArrival !== undefined && toArrival !== undefined;
    const isAhead = moved && toArrival < fromArrival;
    const date = (ms: number) => formatLocalDate(ms, { day: "numeric", month: "short", year: "numeric" });
    const weeksSooner = moved ? Math.round((fromArrival - toArrival) / (7 * 86_400_000)) : 0;
    card = {
      title: isAhead
        ? t("checkIn.titles.ahead")
        : notice.calibrated
          ? t("checkIn.titles.calibrated")
          : t(`checkIn.titles.${notice.kind}`),
      lines: [
        ...(isAhead ? [t("checkIn.aheadBody", { count: weeksSooner })] : []),
        ...(moved ? [t("checkIn.goalDate", { from: date(fromArrival), to: date(toArrival) })] : []),
        ...(notice.nextPlan
          ? [t("checkIn.next", { plan: t(`twinGoal.plan.${notice.nextPlan}`) })]
          : []),
        notice.goalWeight === undefined
          ? formatWeight(notice.weight, system)
          : `${formatWeight(notice.weight, system)} → ${formatWeight(notice.goalWeight, system)}`,
        `${notice.fromKcal} → ${notice.toKcal} kcal`,
        ...(notice.isMeasured ? [t("checkIn.measured")] : []),
      ],
      action: t("common.done"),
      onAction: dismissPlanNotice,
    };
  } else if (data?.asksLook && !isProtected(data)) {
    card = {
      title: t("look.again"),
      lines: [t("checkIn.lookBody")],
      action: t("checkIn.lookButton"),
      onAction: () => {
        router.navigate("/app/(settings)/look" as Href);
      },
      onSkip: skipLook,
    };
  } else if (askForWeight) {
    const isCalibrating = calibrationLeft > 0;
    card = {
      title: t(isCalibrating ? "checkIn.calibrateTitle" : "checkIn.logTitle"),
      lines: [
        isCalibrating
          ? t("checkIn.calibrateBody", { count: calibrationLeft })
          : t("checkIn.logBody"),
      ],
      action: t("logBodyweight.title"),
      onAction: () => {
        setIsLogging(true);
      },
      onSkip: snoozeWeighIn,
    };
  } else if (data && !hasDeclinedTape && wouldTapeHelp(data)) {
    card = {
      title: t("measure.accurate"),
      lines: [t("measure.accurateBody")],
      action: t("measure.button"),
      onAction: () => {
        router.navigate("/app/(settings)/tape" as Href);
      },
      onSkip: declineTape,
    };
  } else if (hasLogged && asksReminders) {
    card = {
      title: t("notifications.ask.title"),
      lines: [t("notifications.ask.body")],
      action: t("notifications.ask.button"),
      onAction: () => {
        setAsksReminders(false);
        void enableNotifications();
      },
      onSkip: () => {
        setAsksReminders(false);
        markAskedForNotifications();
      },
    };
  }
  if (!card) return logModal;
  const { title, lines, action, onAction, onSkip } = card;

  return (
    <SafeArea edges={["left", "right"]} style={styles.safeArea}>
      <Surface style={styles.card}>
        <View style={styles.text}>
          <Text variant="headline">{title}</Text>
          {lines.map((line) => (
            <Text key={line} variant="subhead" tone="textSecondary" numeric>
              {line}
            </Text>
          ))}
        </View>
        <View style={styles.buttons}>
          {onSkip && (
            <Button
              size="sm"
              variant="secondary"
              onPress={() => {
                onSkip();
              }}
            >
              {t("checkIn.notNow")}
            </Button>
          )}
          <Button
            size="sm"
            onPress={() => {
              onAction();
            }}
          >
            {action}
          </Button>
        </View>
      </Surface>
      {logModal}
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
  text: {
    gap: space.xs,
  },
  buttons: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: space.sm,
  },
});
