import { useRouter } from "expo-router";
import { UserRoundIcon } from "lucide-react-native";
import { ScrollView, StyleSheet } from "react-native";
import ProfileAccountRows from "@/components/profile/ProfileAccountRows";
import ProfileHeader from "@/components/profile/ProfileHeader";
import ProfilePlanRows from "@/components/profile/ProfilePlanRows";
import ProfileQuickLog from "@/components/profile/ProfileQuickLog";
import ProfileSettingsRows from "@/components/profile/ProfileSettingsRows";
import ProfileTargets from "@/components/profile/ProfileTargets";
import SkinProfileCard from "@/components/skin/SkinProfileCard";
import { useTabScreenBottomInset } from "@/components/tabs/constants";
import EmptyState from "@/components/ui/EmptyState";
import SafeArea from "@/components/ui/SafeArea";
import { useProfile } from "@/lib/db/hooks";
import { useVisitTime } from "@/lib/progress/useProgress";
import { gutter, space } from "@/lib/ui/tokens";

/** YU-01: what people change most on top, every setting with its value, the rest one level down. */
export default function ProfileScreen() {
  const bottomInset = useTabScreenBottomInset();
  const router = useRouter();
  const profile = useProfile();
  const now = useVisitTime();
  const { data } = profile;

  return (
    <SafeArea testID="screen-tabs-profile" edges={["top"]}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.scrollView, { paddingBottom: bottomInset }]}
        showsVerticalScrollIndicator={false}
      >
        <ProfileHeader profile={profile} now={now} />
        {data ? (
          <>
            <ProfileTargets targets={profile.targets} />
            <ProfileQuickLog data={data} now={now} />
            <ProfilePlanRows data={data} now={now} />
          </>
        ) : (
          <EmptyState
            icon={UserRoundIcon}
            title="Finish setting up your targets"
            message="Add your details to get your own calories and macros."
            actionLabel="Set up my plan"
            onAction={() => {
              router.push("/app/(settings)/generateMacroTargets");
            }}
          />
        )}
        <ProfileSettingsRows data={data} now={now} />
        <SkinProfileCard data={data} />
        <ProfileAccountRows />
      </ScrollView>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  scrollView: { flexGrow: 1, paddingHorizontal: gutter, paddingTop: space.sm, gap: space.md },
});
