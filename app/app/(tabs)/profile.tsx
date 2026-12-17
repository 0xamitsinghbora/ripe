import { useTabScreenBottomInset } from "@/components/tabs/constants";
import ProfileAccountSection from "@/components/profile/ProfileAccountSection";
import ProfileBodySummary from "@/components/profile/ProfileBodySummary";
import ProfileDataSection from "@/components/profile/ProfileDataSection";
import ProfileHeader from "@/components/profile/ProfileHeader";
import ProfilePlanSection from "@/components/profile/ProfilePlanSection";
import ProfilePreferencesSection from "@/components/profile/ProfilePreferencesSection";
import { ProfileProSection } from "@/components/pricing/ProUpgradeBanner";
import EmptyState from "@/components/ui/EmptyState";
import SafeArea from "@/components/ui/SafeArea";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { useCycleLog } from "@/lib/body/cycleStore";
import { useProfile } from "@/lib/db/hooks";
import useCheckIn from "@/lib/nutrition/useCheckIn";
import { scheduleAppDataReset } from "@/lib/profile/resetAppData";
import { gutter, space } from "@/lib/ui/tokens";
import getAge from "@/lib/utils/getAge";
import { useRouter } from "expo-router";
import { UserRoundIcon } from "lucide-react-native";
import { ScrollView, StyleSheet } from "react-native";

export default function ProfileScreen() {
  const bottomInset = useTabScreenBottomInset();
  const router = useRouter();
  const profile = useProfile();
  const data = profile.data;
  const cycle = useCycleLog();
  const { trendWeight, burn } = useCheckIn();
  const { resetWorkoutSessions } = useWorkoutSession();

  const handleResetData = () => {
    scheduleAppDataReset(resetWorkoutSessions);
  };

  const age = data ? getAge(new Date(data.birthDate)) : 25;

  return (
    <SafeArea testID="screen-tabs-profile" edges={["top"]}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.scrollView, { paddingBottom: bottomInset }]}
        showsVerticalScrollIndicator={false}
      >
        <ProfileHeader
          data={data}
          age={age}
        />

        {/* Where you are and where you're headed; the charts and the journey live on Home. */}
        {data ? (
          <ProfileBodySummary
            data={data}
            trendWeight={trendWeight}
            burn={burn}
          />
        ) : (
          <EmptyState
            icon={UserRoundIcon}
            title="Finish setting up your targets"
            message="Add your details to unlock personalized calorie, macro, and body trend tracking."
            actionLabel="Change my goal"
            onAction={() => {
              router.push("/app/(settings)/generateMacroTargets");
            }}
          />
        )}

        <ProfileProSection />

        <ProfileAccountSection region={data?.country ?? "IN"} />

        <ProfilePlanSection
          profile={profile}
          cycleEnabled={cycle.enabled}
        />

        <ProfilePreferencesSection
          measurementSystem={data?.measurementSystem}
        />

        <ProfileDataSection onResetData={handleResetData} />
      </ScrollView>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  scrollView: {
    flexGrow: 1,
    paddingHorizontal: gutter,
    gap: space.xl,
    paddingBottom: space["3xl"],
  },
});
