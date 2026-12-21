import { FootprintsIcon, LightbulbIcon, PackageIcon, SmartphoneIcon, type LucideIcon } from "lucide-react-native";
import { Platform, StyleSheet, View } from "react-native";
import Choice from "@/components/ui/Choice";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { space, type FamilyKey } from "@/lib/ui/tokens";
import { DAILY_MOVEMENTS, type DailyMovement } from "@/shared/domain";
import { DAILY_MOVEMENT_COPY } from "../../activityOptions";
import ChoiceList from "../../ChoiceList";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";
import OnboardingNote from "../../OnboardingNote";
import OnboardingStep from "../../OnboardingStep";

const TILES: Record<DailyMovement, { family: FamilyKey | "neutral"; icon: LucideIcon }> = {
  desk: { family: "neutral", icon: SmartphoneIcon },
  walking: { family: "water", icon: FootprintsIcon },
  on_feet: { family: "fiber", icon: FootprintsIcon },
  manual: { family: "carbs", icon: PackageIcon },
};

/**
 * The day outside exercise: a job on your feet burns more than a gym hour,
 * and the activity step only counts exercise.
 */
export default function OnboardingDailyMovement() {
  const { data, setData } = useOnboardingContext();
  const advance = useAdvanceAfterPick();

  return (
    <OnboardingStep title="What's your day like?" description="Apart from exercise.">
      <View style={styles.container}>
        <ChoiceList>
          {DAILY_MOVEMENTS.map((movement) => (
            <Choice
              key={movement}
              title={DAILY_MOVEMENT_COPY[movement].label}
              subtitle={DAILY_MOVEMENT_COPY[movement].desc}
              family={TILES[movement].family}
              icon={TILES[movement].icon}
              selected={data.dailyMovement === movement}
              onPress={() => {
                setData((prev) => ({ ...prev, dailyMovement: movement }));
                advance();
              }}
            />
          ))}
        </ChoiceList>
        <OnboardingNote icon={LightbulbIcon}>
          {Platform.OS === "android"
            ? "Connect Health Connect later and we'll use your real steps."
            : "Connect Apple Health later and we'll use your real steps."}
        </OnboardingNote>
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.lg },
});
