import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { ActivityIcon, FootprintsIcon, ScaleIcon, UtensilsIcon } from "lucide-react-native";
import Button from "@/components/ui/Button";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { ScreenMain, ScreenMainScrollView, ScreenMainTitle } from "@/components/ui/screen/ScreenMain";
import {
  connectHealth,
  disconnectHealth,
  isHealthSupported,
  openHealthSettings,
  syncHealth,
  useHealthState,
} from "@/lib/health/healthConnect";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

const CONNECT_ERRORS: Record<string, string> = {
  denied: "No permissions were granted.",
  unavailable: "Health Connect isn't available on this phone.",
  needs_update: "Install or update Health Connect from the Play Store first.",
};

export default function HealthScreen() {
  const { color } = useColors();
  const { connected } = useHealthState();
  const [busy, setBusy] = useState(false);

  const connect = async () => {
    setBusy(true);
    const result = await connectHealth();
    setBusy(false);
    if (result === "connected") {
      Toast.show({ text: "Connected to Health Connect", variant: "success" });
    } else {
      Toast.show({ text: CONNECT_ERRORS[result] ?? "Could not connect to Health Connect.", variant: "error" });
      if (result === "needs_update") openHealthSettings();
    }
  };

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        <ScreenMainTitle description="Share data with Health Connect so Ripe sees your activity and weigh-ins, and other apps see what you eat." />

        <View style={styles.groups}>
          <Surface
            padding="md"
            style={[
              styles.statusCard,
              connected
                ? { borderColor: color("success", 0.4), backgroundColor: color("success", 0.08) }
                : undefined,
            ]}
          >
            <View style={styles.statusRow}>
              <View
                style={[
                  styles.statusDot,
                  { backgroundColor: connected ? color("success") : color("textTertiary") },
                ]}
              />
              <View style={styles.statusText}>
                <Text variant="overline" tone="textSecondary">
                  Connection status
                </Text>
                <Text variant="headline" tone={connected ? "success" : "text"}>
                  {!isHealthSupported
                    ? "Android only"
                    : connected
                      ? "Connected to Health Connect"
                      : "Not connected"}
                </Text>
              </View>
            </View>
          </Surface>

          <ListSection title="What's shared">
            <ListRow icon={FootprintsIcon} title="Steps and active calories" subtitle="Shown on Today" />
            <ListRow icon={ActivityIcon} title="Workouts" />
            <ListRow icon={ScaleIcon} title="Weight" subtitle="Weigh-ins from scales and other apps feed your plan check-ins" />
            <ListRow icon={UtensilsIcon} title="Meals you log" subtitle="Calories and macros, written to Health Connect" />
          </ListSection>

          {!isHealthSupported ? (
            <Surface tone="raised" padding="md">
              <Text variant="subhead" tone="textSecondary">
                Health Connect is available on Android.
              </Text>
            </Surface>
          ) : connected ? (
            <View style={styles.buttons}>
              <Button
                variant="secondary"
                onPress={() => {
                  void syncHealth().then(() => {
                    Toast.show({ text: "Synced", variant: "success" });
                  });
                }}
              >
                Sync now
              </Button>
              <Button variant="secondary" onPress={openHealthSettings}>
                Manage permissions
              </Button>
              <Button variant="secondary" onPress={disconnectHealth}>
                Disconnect
              </Button>
            </View>
          ) : (
            <Button disabled={busy} onPress={() => void connect()}>
              Connect Health Connect
            </Button>
          )}
        </View>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  groups: {
    gap: space["2xl"],
    marginTop: space.md,
    paddingBottom: space["2xl"],
  },
  statusCard: {
    gap: space.xs,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  statusDot: {
    width: space.sm + 2,
    height: space.sm + 2,
    borderRadius: radius.full,
  },
  statusText: {
    flex: 1,
    gap: space.xs / 2,
  },
  buttons: {
    gap: space.sm,
  },
});
