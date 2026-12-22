import { InfoIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import LegalLinks from "@/components/legal/LegalLinks";
import OnboardingNote from "@/components/onboarding/OnboardingNote";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import { space } from "@/lib/ui/tokens";
import ShareUsageRow from "./ShareUsageRow";

const USES = [
  { title: "Ripe", subtitle: "Uses your body, food and training details, and any condition you choose to share" },
  { title: "Google's AI", subtitle: "Reads your meal photos and answers your questions. It isn't given your email." },
] as const;

/** Who uses health details and what for: the same words in onboarding and in the app. */
export default function HealthConsentDetails() {
  return (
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
  );
}

const styles = StyleSheet.create({
  container: { gap: space.md },
});
