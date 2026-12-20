import ShareUsageRow from "@/components/account/ShareUsageRow";
import * as Application from "expo-application";
import { useRouter } from "expo-router";
import { GlobeIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import useAccount from "@/components/account/useAccount";
import LegalModal from "@/components/legal/LegalModal";
import AlertDialog from "@/components/ui/AlertDialog";
import Button from "@/components/ui/Button";
import IconTile from "@/components/ui/IconTile";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { openAuthSheet } from "@/lib/auth/authModalBus";
import { signedInWith } from "@/lib/auth/signInMethods";
import { scheduleAppDataReset } from "@/lib/profile/resetAppData";
import { useVisitTime } from "@/lib/progress/useProgress";
import { useSyncedAt } from "@/lib/sync/cloudSync";
import { space } from "@/lib/ui/tokens";
import { timeAgo } from "@/lib/utils/timeAgo";
import type { LegalPage } from "@/shared/legal";

/** YU-12: how you're signed in, the backup, what leaves the phone, and the ways out. */
export default function AccountScreen() {
  const router = useRouter();
  const account = useAccount();
  const { isSignedIn, job } = account;
  const isBusy = job !== null;
  const visitedAt = useVisitTime();
  const syncedAt = useSyncedAt();
  const { resetWorkoutSessions } = useWorkoutSession();
  const [dialog, setDialog] = useState<"restore" | "erase" | null>(null);

  const [legalPage, setLegalPage] = useState<LegalPage | null>(null);

  // A backup made while the screen is open is newer than the visit.
  const synced =
    syncedAt === undefined ? "Not synced yet" : `Synced ${timeAgo(syncedAt, Math.max(visitedAt, syncedAt))}`;
  const closes = (open: boolean) => {
    if (!open) setDialog(null);
  };

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        <View style={styles.stack}>
          <Surface style={styles.card}>
            <View accessible style={styles.method}>
              <IconTile family="neutral" icon={GlobeIcon} size={44} />
              <View style={styles.text}>
                <Text weight="700">{isSignedIn ? signedInWith(account.linkedProviders) : "Not signed in"}</Text>
                <Text variant="caption" tone="textSecondary" numeric>
                  {isSignedIn ? synced : "Sign in to sync and keep a backup"}
                </Text>
              </View>
            </View>
            {isSignedIn ? null : (
              <Button
                size="lg"
                onPress={() => {
                  openAuthSheet({ reason: "Keep your data safe and on every phone you use." });
                }}
              >
                Sign in
              </Button>
            )}
          </Surface>

          {isSignedIn ? (
            <ListSection footer="Ripe syncs by itself. Progress photos, saved recipes and your cycle log stay on this phone.">
              <ListRow
                title={job === "backup" ? "Backing up…" : "Back up now"}
                chevron={false}
                disabled={isBusy}
                onPress={() => {
                  void account.backUp();
                }}
              />
              <ListRow
                title={job === "restore" ? "Restoring…" : "Restore my backup"}
                chevron={false}
                disabled={isBusy}
                onPress={() => {
                  setDialog("restore");
                }}
              />
              {account.canLink.map((provider) => (
                <ListRow
                  key={provider}
                  title={provider === "apple" ? "Also sign in with Apple" : "Also sign in with Google"}
                  disabled={isBusy}
                  onPress={() => {
                    void account.link(provider);
                  }}
                />
              ))}
            </ListSection>
          ) : null}

          <ListSection>
            <ListRow
              title="Help"
              subtitle="Answers, and how to reach us"
              onPress={() => {
                setLegalPage("help");
              }}
            />
            <ListRow
              title="Privacy Policy"
              subtitle="What we store and why"
              onPress={() => {
                setLegalPage("privacy");
              }}
            />
            <ListRow
              title="Terms of Use"
              onPress={() => {
                setLegalPage("terms");
              }}
            />
            <ShareUsageRow />
            <ListRow
              title="About Ripe"
              value={`Version ${Application.nativeApplicationVersion ?? "unknown"}`}
              selectableValue
            />
          </ListSection>

          {isSignedIn ? (
            <ListSection>
              <ListRow
                title={job === "others" ? "Signing out other devices…" : "Sign out other devices"}
                chevron={false}
                disabled={isBusy}
                onPress={() => {
                  void account.signOutOthers();
                }}
              />
              <ListRow
                title="Sign out"
                chevron={false}
                disabled={isBusy}
                onPress={() => {
                  void account.signOut();
                }}
              />
            </ListSection>
          ) : null}

          <ListSection>
            <ListRow
              title="Erase this phone's data"
              subtitle={isSignedIn ? "Your account and its backup stay" : "Everything you've logged, for good"}
              destructive
              chevron={false}
              disabled={isBusy}
              onPress={() => {
                setDialog("erase");
              }}
            />
            {isSignedIn ? (
              <ListRow
                title="Delete account"
                subtitle="Removes all your data for good"
                destructive
                disabled={isBusy}
                onPress={() => {
                  router.push("/app/(settings)/delete-account");
                }}
              />
            ) : null}
          </ListSection>
        </View>
      </ScreenMainScrollView>

      <LegalModal page={legalPage} onChange={setLegalPage} />
      <AlertDialog
        open={dialog === "restore"}
        onOpenChange={closes}
        destructive
        title="Restore your backup?"
        description="It replaces the meals, workouts and profile on this phone. Anything logged since the backup is lost."
        confirmText="Restore backup"
        onConfirm={() => {
          void account.restore();
        }}
      />
      <AlertDialog
        open={dialog === "erase"}
        onOpenChange={closes}
        destructive
        title="Erase this phone's data?"
        description={
          isSignedIn
            ? "Your meals, weigh-ins, workouts, plans and progress photos are removed from this phone, and you're signed out. Progress photos, saved recipes and your cycle log aren't in the backup."
            : "Your meals, weigh-ins, workouts, plans and progress photos are removed. There's no backup, so they can't come back."
        }
        confirmText="Erase data"
        onConfirm={() => {
          scheduleAppDataReset(resetWorkoutSessions);
        }}
      />
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  card: { gap: space.lg },
  method: { flexDirection: "row", alignItems: "center", gap: space.md },
  text: { flex: 1, minWidth: 0 },
});
