import { usePathname, useRouter } from "expo-router";
import { Modal, StyleSheet, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import Button from "@/components/ui/Button";
import { ScreenFooter } from "@/components/ui/screen/ScreenFooter";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { useProfile } from "@/lib/db/hooks";
import { saveHealthConsent } from "@/lib/db/repositories/profileRepository";
import { needsHealthConsent } from "@/lib/profile/healthConsent";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import HealthConsentDetails from "./HealthConsentDetails";

/** Asks people who set up Ripe before onboarding asked. It stays until they agree or go to delete their data. */
export default function HealthConsentGate() {
  const router = useRouter();
  const isAsking = needsHealthConsent(useProfile(), usePathname());

  return (
    <Modal visible={isAsking} animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => undefined}>
      <SafeAreaProvider>
        <ScreenMain edges={["top"]} testID="health-consent">
          <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right"] }}>
            <View style={styles.stack}>
              <View style={styles.words}>
                <Title size="question" accessibilityRole="header">
                  Can we use your health details?
                </Title>
                <Text tone="textSecondary">
                  {"Your plan is built from them, so Ripe can't work without them. Nothing you've logged changes."}
                </Text>
              </View>
              <HealthConsentDetails />
            </View>
          </ScreenMainScrollView>
          <ScreenFooter style={styles.footer}>
            <Button
              size="lg"
              onPress={() => {
                haptic.success();
                saveHealthConsent();
              }}
            >
              I agree
            </Button>
            <Button
              variant="text"
              onPress={() => {
                router.push("/app/(settings)/account");
              }}
            >
              Delete my data instead
            </Button>
          </ScreenFooter>
        </ScreenMain>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.lg, paddingTop: space.lg, paddingBottom: space.lg },
  words: { gap: space.sm },
  footer: { flexDirection: "column" },
});
