import {
  CalendarHeartIcon,
  DropletIcon,
  DrumstickIcon,
  ListChecksIcon,
  type LucideIcon,
  PlusIcon,
  ScaleIcon,
  UtensilsIcon,
  XIcon,
} from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import Button from "@/components/ui/Button";
import IconTile from "@/components/ui/IconTile";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import type { CoachNudge, CoachNudgeKind } from "@/lib/coach/nudges";
import { haptic } from "@/lib/ui/haptics";
import { listEntering, listExiting, listLayout } from "@/lib/ui/motion";
import { radius, space, type FamilyKey } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

const NUDGE_META: Record<CoachNudgeKind, { icon: LucideIcon; family: FamilyKey | "neutral" }> = {
  prep: { icon: ListChecksIcon, family: "fiber" },
  meal: { icon: UtensilsIcon, family: "carbs" },
  log: { icon: PlusIcon, family: "neutral" },
  protein: { icon: DrumstickIcon, family: "protein" },
  water: { icon: DropletIcon, family: "water" },
  weigh: { icon: ScaleIcon, family: "train" },
  period: { icon: CalendarHeartIcon, family: "protein" },
};

/** One note from the coach: what it is, what to do, and a way to dismiss it. */
export default function NudgeCard({
  nudge,
  onPress,
  onDismiss,
}: {
  nudge: CoachNudge;
  onPress: () => void;
  onDismiss: () => void;
}) {
  const { color } = useColors();
  const meta = NUDGE_META[nudge.kind];

  return (
    <Animated.View entering={listEntering} exiting={listExiting} layout={listLayout}>
      <Surface padding="md" style={styles.nudgeCard}>
        <View style={styles.nudgeTop}>
          <IconTile family={meta.family} icon={meta.icon} />
          <View style={styles.nudgeCopy}>
            <Text weight="700" numberOfLines={2}>
              {nudge.title}
            </Text>
            <Text variant="caption" tone="textSecondary" numberOfLines={3}>
              {nudge.body}
            </Text>
          </View>
          <PressableScale
            feedback="light"
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={`Dismiss ${nudge.title}`}
            onPress={() => {
              haptic.selection();
              onDismiss();
            }}
            style={styles.dismissBtn}
          >
            <XIcon size={16} color={color("textTertiary")} />
          </PressableScale>
        </View>
        {nudge.action ? (
          <Button
            size="sm"
            variant="secondary"
            accessibilityLabel={`${nudge.title}: ${nudge.action.label}`}
            onPress={onPress}
            style={styles.nudgeCta}
          >
            {nudge.action.label}
          </Button>
        ) : null}
      </Surface>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  nudgeCard: { gap: space.md },
  nudgeTop: { flexDirection: "row", alignItems: "flex-start", gap: space.md },
  dismissBtn: { width: 28, height: 28, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
  nudgeCopy: { flex: 1, minWidth: 0, gap: 2 },
  nudgeCta: { alignSelf: "flex-end" },
});
