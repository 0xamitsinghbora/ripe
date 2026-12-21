import { LockIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import FilledImage from "@/components/body/FilledImage";
import PictureCard from "@/components/body/PictureCard";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { getAvatar } from "@/lib/body/avatars";
import { applySexSelection } from "@/lib/onboarding/sexSwitch";
import { space } from "@/lib/ui/tokens";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";
import OnboardingNote from "../../OnboardingNote";
import OnboardingStep from "../../OnboardingStep";

const SEXES = [
  { key: "female", label: "Female" },
  { key: "male", label: "Male" },
] as const;

export default function OnboardingSex() {
  const { data, setData } = useOnboardingContext();
  const advance = useAdvanceAfterPick();

  return (
    <OnboardingStep title="What sex should we use for your plan?" description="It changes how many calories your body uses.">
      <View style={styles.container}>
        <View style={styles.row} accessibilityRole="radiogroup">
          {SEXES.map(({ key, label }) => (
            <PictureCard
              key={key}
              label={label}
              size="lg"
              selected={data.sex === key}
              onPress={() => {
                setData((prev) => applySexSelection(prev, key));
                advance();
              }}
            >
              <FilledImage source={getAvatar(key, "average", "never").source} style={styles.picture} />
            </PictureCard>
          ))}
        </View>
        <OnboardingNote icon={LockIcon}>Used for your plan and your answers. Never sold.</OnboardingNote>
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "space-between", gap: space.lg },
  row: { flexDirection: "row", gap: 10 },
  picture: { width: "100%", height: 240 },
});
