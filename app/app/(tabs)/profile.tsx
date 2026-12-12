import PhysiqueInspectionModal from "@/components/body/PhysiqueInspectionModal";
import HomeJourneyCard from "@/components/home/HomeJourneyCard";
import { useTabScreenBottomInset } from "@/components/tabs/constants";
import ProfileBodySummary from "@/components/profile/ProfileBodySummary";
import ProfileDataSection from "@/components/profile/ProfileDataSection";
import ProfileHeader from "@/components/profile/ProfileHeader";
import ProfilePlanSection from "@/components/profile/ProfilePlanSection";
import ProfilePreferencesSection from "@/components/profile/ProfilePreferencesSection";
import ProfileTrends from "@/components/profile/ProfileTrends";
import TravelSheet from "@/components/travel/TravelSheet";
import EmptyState from "@/components/ui/EmptyState";
import SafeArea from "@/components/ui/SafeArea";
import Surface from "@/components/ui/Surface";
import LogWeightModal from "@/components/weight/LogWeightModal";
import WorkoutSetupModal from "@/components/workout/WorkoutSetupModal";
import { useWorkoutContext } from "@/context/WorkoutContext";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { accountLabel, useAccount } from "@/lib/account/account";
import { exportMyData } from "@/lib/account/exportData";
import assessBody from "@/lib/body/assessBody";
import { useCycleLog } from "@/lib/body/cycleStore";
import useSafetyGate from "@/lib/body/useSafetyGate";
import { useProfile } from "@/lib/db/hooks";
import { useContainers } from "@/lib/food/personal";
import { useTranslation } from "@/lib/i18n";
import { getTargetBfRange } from "@/lib/nutrition/bodyGoal";
import useCheckIn from "@/lib/nutrition/useCheckIn";
import { scheduleAppDataReset } from "@/lib/profile/resetAppData";
import { gutter, space } from "@/lib/ui/theme";
import { calculateBmi } from "@/lib/units/healthStandards";
import getAge from "@/lib/utils/getAge";
import logError from "@/lib/utils/logError";
import { useRouter } from "expo-router";
import { UserRoundIcon } from "lucide-react-native";
import { useState } from "react";
import { ScrollView, StyleSheet } from "react-native";

export default function ProfileScreen() {
  const bottomInset = useTabScreenBottomInset();
  const { t } = useTranslation();
  const router = useRouter();
  const profile = useProfile();
  const data = profile.data;
  const containers = useContainers();
  const cycle = useCycleLog();
  const account = useAccount();
  const safety = useSafetyGate();
  const { trendWeight, burn } = useCheckIn();
  const { resetWorkoutData } = useWorkoutContext();
  const { resetWorkoutSessions } = useWorkoutSession();

  const [weightModalVisible, setWeightModalVisible] = useState(false);
  const [workoutModalVisible, setWorkoutModalVisible] = useState(false);
  const [physiqueModalVisible, setPhysiqueModalVisible] = useState(false);
  const [travelModalVisible, setTravelModalVisible] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    setExportError(null);
    try {
      const shared = await exportMyData();
      if (!shared) setExportError(t("dataExport.unavailable"));
    } catch (error) {
      logError("Data export failed", error);
      setExportError(t("dataExport.failed"));
    } finally {
      setExporting(false);
    }
  };

  const handleResetData = () => {
    scheduleAppDataReset({ resetWorkoutData, resetWorkoutSessions });
  };

  const age = data ? getAge(new Date(data.birthDate)) : 25;
  const sex = data?.sex ?? "male";
  const body = data ? assessBody(data) : undefined;
  const currentBf = body?.bodyFat ?? 18;
  const bodyGoalKey = (data?.bodyGoal ?? "fit");
  const targetBfRange = getTargetBfRange(bodyGoalKey, sex);
  const targetBf = (targetBfRange.min + targetBfRange.max) / 2;
  const bmi = data ? calculateBmi(trendWeight ?? data.weight, data.height) : 0;

  return (
    <SafeArea edges={["top"]}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.scrollView, { paddingBottom: bottomInset }]}
        showsVerticalScrollIndicator={false}
      >
        <ProfileHeader
          data={data}
          age={age}
          accountDisplay={accountLabel(account)}
          safetyGate={safety.gate}
          missedPeriods={safety.missedPeriods}
          hidesTargets={safety.hidesTargets}
        />

        {data ? (
          <>
            <ProfileBodySummary
              data={data}
              trendWeight={trendWeight}
              bmi={bmi}
              burn={burn}
              hidesBodyNumbers={safety.hidesBodyNumbers}
              hidesTargets={safety.hidesTargets}
            />

            <HomeJourneyCard />

            {!safety.hidesBodyNumbers ? (
              <ProfileTrends
                onLogWeight={() => {
                  setWeightModalVisible(true);
                }}
              />
            ) : (
          <Surface padding="none">
            <EmptyState
              icon={UserRoundIcon}
              title={t("profile.incompleteTitle")}
              message={t("profile.incompleteMsg")}
              actionLabel={t("settings.changeGoal")}
              onAction={() => {
                router.push("/app/(settings)/generateMacroTargets");
              }}
            />
          </Surface>
        )}
          </>
        ) : (
          <Surface padding="none">
            <EmptyState
              icon={UserRoundIcon}
              title={t("profile.incompleteTitle")}
              message={t("profile.incompleteMsg")}
              actionLabel={t("settings.changeGoal")}
              onAction={() => {
                router.push("/app/(settings)/generateMacroTargets");
              }}
            />
          </Surface>
        )}

        <ProfilePlanSection
          profile={profile}
          cycleEnabled={cycle.enabled}
          hidesBodyNumbers={safety.hidesBodyNumbers}
          hidesTargets={safety.hidesTargets}
          onOpenWorkoutSetup={() => {
            setWorkoutModalVisible(true);
          }}
          onOpenPhysique={() => {
            setPhysiqueModalVisible(true);
          }}
          onOpenTravel={() => {
            setTravelModalVisible(true);
          }}
        />

        <ProfilePreferencesSection
          measurementSystem={data?.measurementSystem}
          containersCount={containers.length}
        />

        <ProfileDataSection
          account={account}
          hidesUpsells={safety.hidesUpsells}
          exporting={exporting}
          exportError={exportError}
          onDismissExportError={() => {
            setExportError(null);
          }}
          onExport={() => void handleExport()}
          onResetData={handleResetData}
        />
      </ScrollView>

      {/* Modular progressive input sheets */}
      <LogWeightModal visible={weightModalVisible} setVisible={setWeightModalVisible} />
      <WorkoutSetupModal
        visible={workoutModalVisible}
        onClose={() => {
          setWorkoutModalVisible(false);
        }}
      />
      <TravelSheet
        visible={travelModalVisible}
        onClose={() => {
          setTravelModalVisible(false);
        }}
      />

      {data && !safety.hidesBodyNumbers ? (
        <PhysiqueInspectionModal
          visible={physiqueModalVisible}
          onClose={() => {
            setPhysiqueModalVisible(false);
          }}
          sex={sex}
          currentGoal={bodyGoalKey}
          currentBf={currentBf}
          targetBf={data.targetBodyFat ?? targetBf}
          currentWeight={data.weight}
          targetWeight={data.targetWeight}
          currentMuscle={body?.muscle}
          targetMuscle={data.targetMuscle}
          resistanceTrainingExperience={
            data.resistanceTrainingExperience ?? "beginner"
          }
          age={age}
          height={data.height}
          waist={data.waist}
          hip={data.hip}
          neck={data.neck}
          country={data.country}
          measurementSystem={data.measurementSystem}
        />
      ) : null}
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
