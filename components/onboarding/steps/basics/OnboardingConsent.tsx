import { InfoIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import LegalLinks from "@/components/legal/LegalLinks";
import Button from "@/components/ui/Button";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { space } from "@/lib/ui/tokens";
import { useAdvance } from "../../OnboardingAdvance";
import OnboardingNote from "../../OnboardingNote";
import OnboardingStep from "../../OnboardingStep";
import ShareUsageRow from "@/components/account/ShareUsageRow";

const USES = [
  { title: "Ripe", subtitle: "Uses your body, food and training details, and any condition you choose to share" },
  { title: "Google's AI", subtitle: "Reads your meal photos and answers your questions. It isn't given your email." },
] as const;

/** Health details need a clear yes before the first question; statistics are a separate, optional one. */
export default function OnboardingConsent() {
  return (
    <OnboardingStep
      title="Can we use your health details?"
      description="Your plan is built from them, so Ripe can't work without them."
    >
      <View style={styles.container}>
        <ListSection>
          {USES.map(({ title, subtitle }) => (
            <ListRow key={title} title={title} subtitle={subtitle} />
          ))}
        </ListSection>
        <ListSection title="Optional">
          <ShareUsageRow />
        </ListSection>
        <OnboardingNote icon={InfoIcon}>
          We never sell your data. You can delete it at any time in You, under Account, data and help.
        </OnboardingNote>
        <LegalLinks pages={["privacy"]} />
      </View>
    </OnboardingStep>
  );
}

export function ConsentFooter() {
  const { setData } = useOnboardingContext();
  const advance = useAdvance();
  return (
    <Button
      size="lg"
      onPress={() => {
        setData((prev) => ({ ...prev, healthConsentAt: Date.now() }));
        advance();
      }}
    >
      I agree
    </Button>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.lg },
});
