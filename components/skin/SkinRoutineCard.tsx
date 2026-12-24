import {
  AlertCircleIcon,
  CheckCircle2Icon,
  CircleIcon,
  InfoIcon,
  RotateCcwIcon,
} from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Chip from "@/components/ui/Chip";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import SkinReactionSheet from "@/components/skin/SkinReactionSheet";
import type { SkinReactionEntry } from "@/lib/db/repositories/skinTimeline";
import type { SkinDayLog, SkinPeriod } from "@/lib/skin/skinTrackerMath";
import { space } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useColors from "@/lib/ui/useColors";
import type {
  SkinReactionKind,
  SkinRoutine,
  SkinStep,
  SkinStepDownResult,
  SkinStepKind,
} from "@/shared/skin/skinRoutine";
import { SKIN_DERM_LINE } from "@/shared/skin/skinSafety";

type Props = {
  routine: SkinRoutine;
  todayLog?: SkinDayLog;
  streak?: number;
  consistentDays7d?: number;
  reactions?: readonly SkinReactionEntry[];
  onToggleStep?: (period: SkinPeriod, stepKind: SkinStepKind) => void;
  onReportReaction?: (kind: SkinReactionKind, note?: string) => SkinStepDownResult;
  onResumeActives?: () => void;
};

function stepSubtitle(step: SkinStep): string {
  const parts: string[] = [];
  if (step.ownedLabel) parts.push(`Using: ${step.ownedLabel}`);
  if (step.cadence === "alternate_nights") parts.push("Alternate nights");
  if (step.cadence === "2_3x_week") parts.push("2–3× a week");
  parts.push(step.detail);
  return parts.join(" · ");
}

/**
 * Displays the AM/PM product-type routine with optional offline check-offs,
 * gentle consistency stats, active ramp/pause banner, and reaction step-down.
 */
export default function SkinRoutineCard({
  routine,
  todayLog,
  streak = 0,
  consistentDays7d = 0,
  reactions = [],
  onToggleStep,
  onReportReaction,
  onResumeActives,
}: Props) {
  const { color } = useColors();
  const fiber = useColorFamily("fiber");
  const [isReactionOpen, setIsReactionOpen] = useState(false);

  const interactive = Boolean(onToggleStep && todayLog);

  const renderTrailing = (period: SkinPeriod, stepKind: SkinStepKind) => {
    if (!interactive || !todayLog) return undefined;
    const done = todayLog[period].includes(stepKind);
    return done ? (
      <CheckCircle2Icon size={22} color={fiber.ink} />
    ) : (
      <CircleIcon size={22} color={color("textTertiary")} />
    );
  };

  return (
    <View style={styles.stack}>
      {interactive ? (
        <Surface padding="md" style={styles.summaryBar}>
          <View style={styles.summaryCopy}>
            <Text variant="caption" weight="700" tone="textSecondary">
              TODAY
            </Text>
            <Text variant="subhead" weight="600" numeric>
              {routine.am.filter((s) => todayLog?.am.includes(s.kind)).length}/{routine.am.length} AM ·{" "}
              {routine.pm.filter((s) => todayLog?.pm.includes(s.kind)).length}/{routine.pm.length} PM
            </Text>
          </View>
          <View style={styles.statsRight}>
            <Text variant="caption" weight="600" tone="textSecondary" numeric>
              {consistentDays7d}/7 days
            </Text>
            {streak >= 2 ? (
              <Text variant="caption" tone="textTertiary" numeric>
                {streak}-day streak
              </Text>
            ) : null}
          </View>
        </Surface>
      ) : null}

      {routine.isSteppedDown ? (
        <Surface padding="md" style={styles.pausedBanner}>
          <View style={styles.rowStart}>
            <AlertCircleIcon size={18} color={color("warning")} style={styles.icon} />
            <Text variant="caption" tone="textSecondary" style={styles.flex}>
              Gentle mode is on while your skin settles. Actives are temporarily paused.
            </Text>
          </View>
          {onResumeActives ? (
            <View style={styles.bannerAction}>
              <Chip
                compact
                label="Resume actives"
                icon={<RotateCcwIcon size={14} color={color("text")} />}
                accessibilityRole="button"
                onPress={() => {
                  onResumeActives();
                  Toast.show({ text: "Actives restored — ease back in slowly", variant: "success" });
                }}
              />
            </View>
          ) : null}
        </Surface>
      ) : null}

      <ListSection title="Morning">
        {routine.am.map((step) => (
          <ListRow
            key={`am-${step.kind}`}
            title={step.label}
            subtitle={stepSubtitle(step)}
            chevron={false}
            trailing={renderTrailing("am", step.kind)}
            onPress={
              onToggleStep
                ? () => {
                    onToggleStep("am", step.kind);
                  }
                : undefined
            }
          />
        ))}
      </ListSection>

      <ListSection title="Evening">
        {routine.pm.map((step) => (
          <ListRow
            key={`pm-${step.kind}`}
            title={step.label}
            subtitle={stepSubtitle(step)}
            chevron={false}
            trailing={renderTrailing("pm", step.kind)}
            onPress={
              onToggleStep
                ? () => {
                    onToggleStep("pm", step.kind);
                  }
                : undefined
            }
          />
        ))}
      </ListSection>

      {onReportReaction && routine.activeKeys.length > 0 ? (
        <ListSection>
          <ListRow
            title="Skin felt irritated?"
            subtitle="Pause the newest active and switch to gentle care"
            icon={AlertCircleIcon}
            onPress={() => {
              setIsReactionOpen(true);
            }}
          />
        </ListSection>
      ) : null}

      {reactions.length > 0 ? (
        <ListSection title="Recent reactions">
          {reactions.slice(0, 3).map((entry) => {
            const label = entry.kind.charAt(0).toUpperCase() + entry.kind.slice(1);
            const parts = [entry.dateKey];
            if (entry.pausedActive) {
              parts.push(`Paused ${entry.pausedActive.replace(/_/g, " ")}`);
            }
            if (entry.note) parts.push(entry.note);
            return (
              <ListRow
                key={entry.id}
                title={label}
                subtitle={parts.join(" · ")}
                chevron={false}
              />
            );
          })}
        </ListSection>
      ) : null}

      <View style={styles.notes}>
        {routine.notes.map((note) => (
          <Text key={note} variant="caption" tone="textSecondary">
            {note}
          </Text>
        ))}
      </View>

      <Surface style={styles.derm} accessibilityRole="summary">
        <InfoIcon size={18} color={color("textSecondary")} style={styles.icon} />
        <Text variant="caption" tone="textSecondary" style={styles.flex}>
          {SKIN_DERM_LINE}
        </Text>
      </Surface>

      {onReportReaction ? (
        <SkinReactionSheet
          visible={isReactionOpen}
          onClose={() => {
            setIsReactionOpen(false);
          }}
          onSelect={(kind, note) => {
            const result = onReportReaction(kind, note);
            Toast.show({ text: result.message, variant: "default" });
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.lg },
  summaryBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
  },
  summaryCopy: { gap: 2 },
  statsRight: { alignItems: "flex-end", gap: 2 },
  pausedBanner: { gap: space.sm },
  rowStart: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  bannerAction: { alignItems: "flex-start" },
  notes: { gap: space.xs, paddingHorizontal: space.xs },
  derm: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  icon: { marginTop: 2 },
  flex: { flex: 1, minWidth: 0 },
});
