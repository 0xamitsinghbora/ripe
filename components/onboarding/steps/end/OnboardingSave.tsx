import { CheckIcon, MailIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import GoogleMark from "@/components/auth/GoogleMark";
import LegalLinks from "@/components/legal/LegalLinks";
import Button from "@/components/ui/Button";
import Surface from "@/components/ui/Surface";
import ErrorBanner from "@/components/ui/ErrorBanner";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { openAuthSheet } from "@/lib/auth/authModalBus";
import useSocialSignIn from "@/lib/auth/useSocialSignIn";
import { radius, shadowFor, space } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useColors from "@/lib/ui/useColors";
import { useAdvance } from "../../OnboardingAdvance";
import OnboardingStep from "../../OnboardingStep";
import useAfterSignIn from "../../useAfterSignIn";

/** Sign-in after the plan, not before: there is something worth keeping now. */
export default function OnboardingSave() {
  const { data } = useOnboardingContext();
  const { color, scheme } = useColors();
  const { ink } = useColorFamily("fiber");
  const advance = useAdvance();
  const afterSignIn = useAfterSignIn(advance);
  const social = useSocialSignIn({ active: true, region: data.country, onSignedIn: afterSignIn });

  // The main way to save when it is the only one.
  const hasOthers = social.google || social.apple !== undefined;

  return (
    <View style={styles.container}>
      <Surface tint="fiber" padding="none" style={styles.mark}>
        <CheckIcon size={30} strokeWidth={2.6} color={ink} />
      </Surface>
      <OnboardingStep
        title={"Your plan is ready.\nSave it?"}
        description="So it's there on a new phone, and meals sync across devices."
      >
        <View style={styles.buttons}>
          {social.google ? (
            <Button
              size="lg"
              variant="outline"
              disabled={social.busy}
              icon={<GoogleMark fill={color("text")} />}
              style={[styles.raised, { boxShadow: shadowFor("card", scheme) }]}
              onPress={() => void social.signIn("google")}
            >
              Continue with Google
            </Button>
          ) : null}
          {social.apple ? (
            <Button size="lg" disabled={social.busy} onPress={() => void social.signIn("apple")}>
              Continue with Apple
            </Button>
          ) : null}
          <Button
            size="lg"
            variant={hasOthers ? "secondary" : "primary"}
            disabled={social.busy}
            icon={<MailIcon size={18} color={color(hasOthers ? "text" : "onAccent")} />}
            onPress={() => {
              openAuthSheet({
                reason: "Your plan and meals stay with you on any phone.",
                onSignedIn: afterSignIn,
              });
            }}
          >
            Continue with email
          </Button>
          {social.error ? <ErrorBanner message={social.error} onDismiss={social.clearError} /> : null}
        </View>
        <LegalLinks lead="By continuing you agree to the" pages={["terms", "privacy"]} />
      </OnboardingStep>
    </View>
  );
}

export function NotNowFooter() {
  const advance = useAdvance();
  return (
    <Button variant="text" onPress={advance}>
      Not now, keep it on this phone
    </Button>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, paddingTop: space["3xl"], gap: space.xl },
  mark: { width: 64, height: 64, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  buttons: { gap: 10 },
  raised: { borderWidth: 0 },
});
