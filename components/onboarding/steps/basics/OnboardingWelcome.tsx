import { StyleSheet, View } from "react-native";
import Text from "@/components/ui/Text";
import { space } from "@/lib/ui/tokens";
import WelcomeLivePreview from "./WelcomeLivePreview";

/**
 * The first screen: a live preview of Ripe in action inside a slender phone
 * frame, paired with one crisp headline right above "Let's start".
 */
export default function OnboardingWelcome() {
  return (
    <View style={styles.container}>
      <View style={styles.previewWrap}>
        <WelcomeLivePreview />
      </View>

      <Text variant="title1" style={styles.headline}>
        {"Eat what you love.\nReach your goal."}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    justifyContent: "space-between",
    alignItems: "center",
    gap: space.md,
    paddingTop: space.sm,
    paddingBottom: space.md,
  },
  previewWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  headline: {
    textAlign: "center",
    paddingHorizontal: space.md,
  },
});
