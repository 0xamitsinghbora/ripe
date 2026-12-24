import { useCallback, useEffect, useState } from "react";
import { AppState, Platform, StyleSheet, View } from "react-native";
import { CheckIcon, HeartPulseIcon } from "lucide-react-native";
import DailyInputsSheet from "@/components/progress/DailyInputsSheet";
import Button from "@/components/ui/Button";
import IconTile from "@/components/ui/IconTile";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Surface from "@/components/ui/Surface";
import Switch from "@/components/ui/Switch";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { useProfile } from "@/lib/db/hooks";
import { dayKeyFromDate } from "@/lib/db/repositories/dailyInputsRepository";
import {
  connectHealth,
  disconnectHealth,
  isHealthSupported,
  openHealthSettings,
  setHealthKind,
  sharedHealthKinds,
  syncHealth,
  useHealthState,
  useHealthToday,
  type HealthKind,
} from "@/lib/health/healthConnect";
import { space } from "@/lib/ui/tokens";
import { timeAgo } from "@/lib/utils/timeAgo";
import { dayRollover } from "@/shared/domain";
import { formatNumber } from "@/shared/math";

const CONNECT_ERRORS: Record<string, string> = {
  denied: "Nothing was allowed, so Ripe can't read anything yet.",
  unavailable: "Health Connect isn't available on this phone.",
  needs_update: "Install or update Health Connect from the Play Store first.",
};

/** YU-06: what Ripe reads and writes, one line and one switch each. */
export default function HealthScreen() {
  const { connected } = useHealthState();
  const today = useHealthToday();
  const { data } = useProfile();
  const [isBusy, setIsBusy] = useState(false);
  const [isManualOpen, setIsManualOpen] = useState(false);
  const [shared, setShared] = useState<HealthKind[]>([]);
  const updatedAt = today?.updatedAt;
  const todayKey = dayKeyFromDate(Date.now() - dayRollover(data) * 60_000);

  const refresh = useCallback(async () => {
    setShared(await sharedHealthKinds());
  }, []);

  // Permissions also change in Health Connect itself.
  useEffect(() => {
    void refresh();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    return () => {
      sub.remove();
    };
  }, [connected, refresh]);

  const connect = async () => {
    setIsBusy(true);
    const result = await connectHealth();
    setIsBusy(false);
    if (result === "connected") return;
    Toast.show({ text: CONNECT_ERRORS[result] ?? "Couldn't connect to Health Connect.", variant: "error" });
    if (result === "needs_update") openHealthSettings();
  };

  const syncNow = async () => {
    const result = await syncHealth();
    if (result === "synced") {
      Toast.show({ text: "Synced", variant: "success" });
      return;
    }
    Toast.show({
      text: result === "off" ? "Ripe no longer has access to Health Connect." : "Couldn't sync with Health Connect. Try again.",
      variant: "error",
      action: { label: "Open", onPress: openHealthSettings },
    });
  };

  const row = (kind: HealthKind, title: string, subtitle: string) => (
    <ListRow
      title={title}
      subtitle={subtitle}
      trailing={
        <Switch
          value={shared.includes(kind)}
          accessibilityLabel={title}
          onValueChange={(on) => {
            void setHealthKind(kind, on).then((isDone) => {
              if (!isDone) {
                Toast.show({
                  text: `Allow ${title.toLowerCase()} in Health Connect first.`,
                  action: { label: "Open", onPress: openHealthSettings },
                });
              }
              void refresh();
            });
          }}
        />
      }
    />
  );

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        <View style={styles.stack}>
          <Surface style={styles.card}>
            <View style={styles.status}>
              <IconTile family={connected ? "fiber" : "neutral"} icon={connected ? CheckIcon : HeartPulseIcon} />
              <View style={styles.text}>
                <Text weight="700">{connected ? "Connected" : "Not connected"}</Text>
                <Text variant="caption" weight="500" tone="textSecondary">
                  {!isHealthSupported
                    ? `${Platform.OS === "ios" ? "Apple Health" : "Health"} isn't supported yet`
                    : connected
                      ? updatedAt === undefined
                        ? "Not synced yet today"
                        : `Last synced ${timeAgo(updatedAt, Date.now())}`
                      : "See your activity and weigh-ins here"}
                </Text>
              </View>
            </View>
            {isHealthSupported && !connected ? (
              <Button
                disabled={isBusy}
                onPress={() => {
                  void connect();
                }}
              >
                {isBusy ? "Connecting…" : "Connect"}
              </Button>
            ) : null}
          </Surface>

          {connected ? (
            <>
              <ListSection title="Ripe reads">
                {row(
                  "steps",
                  "Steps",
                  today && shared.includes("steps")
                    ? `${formatNumber(today.steps)} steps, ${today.activeKcal} kcal active today`
                    : "Synced from your phone or wearable",
                )}
                {row(
                  "sleep",
                  "Sleep",
                  today?.sleepHours !== undefined && shared.includes("sleep")
                    ? `${today.sleepHours.toFixed(1)} h synced today`
                    : "Overnight sleep from your phone or watch",
                )}
                {row(
                  "workouts",
                  "Workouts",
                  today && shared.includes("workouts") ? `${today.workoutMinutes} min today` : "Minutes from other apps",
                )}
                {row("weight", "Weight", "Weigh-ins from your smart scale")}
              </ListSection>
              <ListSection title="Ripe writes">
                {row("meals", "Meals and nutrition", "So other apps can see them")}
              </ListSection>
              <ListSection>
                <ListRow
                  title="Sync now"
                  chevron={false}
                  onPress={() => {
                    void syncNow();
                  }}
                />
                <ListRow title="Open Health Connect" onPress={openHealthSettings} />
                <ListRow title="Disconnect" chevron={false} onPress={disconnectHealth} />
              </ListSection>
            </>
          ) : isHealthSupported ? (
            <Text variant="caption" tone="textSecondary" style={styles.note}>
              Ripe reads steps, sleep, workouts and weight automatically from your phone or wearable, and writes your
              meals. You choose each one, and can switch it off here any time.
            </Text>
          ) : null}

          <ListSection title="Fallback">
            <ListRow
              title="Adjust today or log stress"
              subtitle="Override today's steps/sleep or add a 1–5 stress rating"
              onPress={() => {
                setIsManualOpen(true);
              }}
            />
          </ListSection>
        </View>
      </ScreenMainScrollView>
      <DailyInputsSheet
        visible={isManualOpen}
        day={todayKey}
        onClose={() => {
          setIsManualOpen(false);
        }}
      />
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.lg },
  card: { gap: space.lg },
  status: { flexDirection: "row", alignItems: "center", gap: space.md },
  text: { flex: 1, minWidth: 0 },
  note: { paddingHorizontal: space.xs },
});
