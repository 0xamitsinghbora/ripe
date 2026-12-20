import { Redirect, useRouter } from "expo-router";
import { InfoIcon, XIcon } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import ErrorBanner from "@/components/ui/ErrorBanner";
import { ScreenFooter } from "@/components/ui/screen/ScreenFooter";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import Title from "@/components/ui/Title";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { deleteAccount, useAuthSession } from "@/lib/auth/authClient";
import { useAllMeals, useMealPlan, useWeighIns, useWorkoutPlan } from "@/lib/db/hooks";
import { useProgressPhotos } from "@/lib/db/repositories/progressPhotoRepository";
import { useFamily } from "@/lib/family/familySync";
import { useEntitlementState } from "@/lib/pricing/entitlementStore";
import { DELETE_WORD, deletionList, isDeleteConfirmed } from "@/lib/profile/deletionList";
import { scheduleAppDataReset } from "@/lib/profile/resetAppData";
import { isLogged } from "@/lib/progress/streaks";
import safeGoBack from "@/lib/ui/safeGoBack";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import logError from "@/lib/utils/logError";

/** YU-13: what goes, counted, and one word typed before anything does. */
export default function DeleteAccountScreen() {
  const router = useRouter();
  const { color } = useColors();
  const isSignedIn = useAuthSession() !== null;
  const { workoutHistory, resetWorkoutSessions } = useWorkoutSession();
  const meals = useAllMeals().filter(isLogged).length;
  const weighIns = useWeighIns().length;
  const photos = useProgressPhotos().length;
  const hasMealPlan = useMealPlan() !== null;
  const hasWorkoutPlan = useWorkoutPlan() !== null;
  const inFamily = useFamily() !== null;
  const { isPaid, source } = useEntitlementState();
  const [typed, setTyped] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  // Deleting signs out first; stay here until onboarding takes over.
  if (!isSignedIn && !isDeleting) return <Redirect href="/app/(settings)/account" />;

  const goes = deletionList({
    meals,
    weighIns,
    workouts: workoutHistory.length,
    hasPlans: hasMealPlan || hasWorkoutPlan,
    photos,
    inFamily,
  });

  const remove = async () => {
    setIsDeleting(true);
    setHasFailed(false);
    try {
      await deleteAccount();
      // Only now, so a failed request leaves everything in place.
      scheduleAppDataReset(resetWorkoutSessions);
    } catch (error) {
      logError("deleteAccount", error);
      setHasFailed(true);
      setIsDeleting(false);
    }
  };

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView
        safeAreaProps={{ edges: ["left", "right"] }}
        scrollViewProps={{ keyboardShouldPersistTaps: "handled" }}
      >
        <View style={styles.stack}>
          <Title size="question" accessibilityRole="header">
            Delete your account and all your data?
          </Title>
          <Surface style={styles.card}>
            {goes.map((line) => (
              <View key={line} accessible style={styles.line}>
                <XIcon size={20} color={color("danger")} />
                <Text weight="600" numeric style={styles.flex}>
                  {line}
                </Text>
              </View>
            ))}
            {/* Pro given for free has no subscription to cancel. */}
            {isPaid && source !== "promo" ? (
              <View accessible style={styles.line}>
                <InfoIcon size={20} color={color("textSecondary")} />
                <Text tone="textSecondary" style={styles.flex}>
                  {source === "stripe"
                    ? "Your Ripe Pro subscription is cancelled too"
                    : "Your Ripe Pro subscription is not cancelled here"}
                </Text>
              </View>
            ) : null}
          </Surface>
          <Text tone="textSecondary">{"This can't be undone."}</Text>
          <TextInput
            label={`Type ${DELETE_WORD} to confirm`}
            value={typed}
            onChangeText={setTyped}
            editable={!isDeleting}
            autoCapitalize="characters"
            autoCorrect={false}
            autoComplete="off"
          />
        </View>
      </ScreenMainScrollView>
      <ScreenFooter style={styles.footer}>
        {hasFailed ? (
          <ErrorBanner
            message="Couldn't delete your account. Check your connection and try again."
            onDismiss={() => {
              setHasFailed(false);
            }}
          />
        ) : null}
        <Button
          size="lg"
          variant="destructive"
          disabled={!isDeleteConfirmed(typed) || isDeleting}
          icon={isDeleting ? <ActivityIndicator size="small" color={color("textSecondary")} /> : undefined}
          onPress={() => {
            void remove();
          }}
        >
          {isDeleting ? "Deleting account…" : "Delete account"}
        </Button>
        <Button
          variant="text"
          disabled={isDeleting}
          onPress={() => {
            safeGoBack(router);
          }}
        >
          Keep my account
        </Button>
      </ScreenFooter>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.lg },
  card: { gap: space.md },
  line: { flexDirection: "row", alignItems: "center", gap: space.md },
  flex: { flex: 1, minWidth: 0 },
  footer: { flexDirection: "column" },
});
