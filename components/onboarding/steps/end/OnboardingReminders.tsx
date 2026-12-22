import { LeafIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Button from "@/components/ui/Button";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import Switch from "@/components/ui/Switch";
import Text from "@/components/ui/Text";
import {
  disableNotifications,
  enableNotifications,
  markAskedForNotifications,
  updateNotificationSettings,
  useNotificationSettings,
} from "@/lib/notifications/notifications";
import getColor from "@/lib/ui/getColor";
import { continuousCurve, radius, space } from "@/lib/ui/tokens";
import { useAdvance } from "../../OnboardingAdvance";
import OnboardingStep from "../../OnboardingStep";

const KINDS = [
  { key: "mealReminders", title: "Meals", subtitle: "At your usual times" },
  { key: "waterReminders", title: "Water", subtitle: "Twice in the afternoon" },
  { key: "weeklyReport", title: "Weekly report", subtitle: "Sunday evening" },
] as const;

const PREVIEWS = [
  { title: "Time for a glass of water", body: "Add it in one tap on Today.", when: "now" },
  { title: "Time to log lunch", body: "A quick photo keeps today on track.", when: "2h ago" },
] as const;

/** A lock screen is dark in either theme, so its colours don't follow the app's. */
const LOCK = {
  wall: getColor("segment", undefined, "dark"),
  clock: getColor("text", undefined, "dark"),
  card: getColor("surface", undefined, "light"),
  title: getColor("text", undefined, "light"),
  body: getColor("textSecondary", undefined, "light"),
  mark: getColor("accent", undefined, "light"),
  onMark: getColor("onAccent", undefined, "light"),
};

function LockScreen({ compact }: { compact: boolean }) {
  const shown = compact ? PREVIEWS.slice(0, 1) : PREVIEWS;
  return (
    <View
      style={[styles.lock, continuousCurve, { backgroundColor: LOCK.wall }]}
      accessible
      accessibilityLabel={`Example reminders: ${shown.map((p) => `${p.title} ${p.body}`).join(" ")}`}
    >
      {compact ? null : (
        <Text variant="title1" weight="600" numeric color={LOCK.clock} style={styles.clock}>
          3:30
        </Text>
      )}
      {shown.map((preview) => (
        <View key={preview.title} style={[styles.notification, continuousCurve, { backgroundColor: LOCK.card }]}>
          <View style={[styles.mark, continuousCurve, { backgroundColor: LOCK.mark }]}>
            <LeafIcon size={16} color={LOCK.onMark} />
          </View>
          <View style={styles.notificationText}>
            <View style={styles.notificationTop}>
              <Text variant="caption" weight="700" color={LOCK.title} numberOfLines={1} style={styles.grow}>
                {preview.title}
              </Text>
              <Text variant="caption" color={LOCK.body}>
                {preview.when}
              </Text>
            </View>
            <Text variant="caption" color={LOCK.body} numberOfLines={1}>
              {preview.body}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/** The real messages first, then the system's own question. */
export default function OnboardingReminders() {
  const settings = useNotificationSettings();
  const compact = useWindowDimensions().height < 720;
  return (
    <OnboardingStep
      title="Gentle meal nudges"
      description="Only if you haven't logged yet, and never more than 3 a day."
    >
      <View style={[styles.container, compact && styles.compactContainer]}>
        <LockScreen compact={compact} />
        <ListSection>
          {KINDS.map(({ key, title, subtitle }) => (
            <ListRow
              key={key}
              title={title}
              subtitle={subtitle}
              trailing={
                <Switch
                  value={settings[key]}
                  accessibilityLabel={title}
                  onValueChange={(value) => {
                    updateNotificationSettings({ [key]: value });
                  }}
                />
              }
            />
          ))}
        </ListSection>
      </View>
    </OnboardingStep>
  );
}

export function RemindersFooter() {
  const advance = useAdvance();
  const [isAsking, setIsAsking] = useState(false);

  const turnOn = async () => {
    if (isAsking) return;
    setIsAsking(true);
    await enableNotifications();
    // Refused in the system's question: still what they asked for here, so
    // Reminders shows them on, with how to allow them.
    updateNotificationSettings({ enabled: true });
    advance();
  };

  return (
    <>
      <Button size="lg" disabled={isAsking} onPress={() => void turnOn()}>
        Turn on reminders
      </Button>
      <Button
        variant="text"
        onPress={() => {
          disableNotifications();
          markAskedForNotifications();
          advance();
        }}
      >
        Not now
      </Button>
    </>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.lg },
  compactContainer: { gap: space.md },
  lock: { borderRadius: radius.xl, padding: space.md, gap: space.sm },
  clock: { textAlign: "center" },
  notification: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    borderRadius: radius.md,
    paddingVertical: 10,
    paddingHorizontal: space.md,
  },
  notificationText: { flex: 1, minWidth: 0 },
  notificationTop: { flexDirection: "row", gap: space.sm },
  grow: { flex: 1, minWidth: 0 },
  mark: { width: 30, height: 30, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
});
