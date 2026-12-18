import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import Title from "@/components/ui/Title";
import { Toast } from "@/components/ui/Toast";
import { openAuthSheet } from "@/lib/auth/authModalBus";
import { space } from "@/lib/ui/tokens";
import WelcomeLivePreview from "./WelcomeLivePreview";

/**
 * The first screen: a live preview of Ripe in action inside a slender phone
 * frame, paired with an editorial serif headline right above "Let's start".
 */
export default function OnboardingWelcome() {
  const router = useRouter();

  return (
    <View style={styles.container}>
      <View style={styles.previewWrap}>
        <WelcomeLivePreview />
      </View>

      <View style={styles.bottomBlock}>
        <View style={styles.headlineWrap}>
          <Title variant="title1" style={styles.headline}>
            Eat what you love.
          </Title>
          <Title
            variant="title1"
            highlight="goal"
            highlightTone="diet"
            style={styles.headline}
          >
            Reach your goal.
          </Title>
        </View>
        <Button
          variant="text"
          size="sm"
          onPress={() => {
            openAuthSheet({
              reason: "Sign in to restore your cloud backup and Ripe Pro subscription.",
              onSignedIn: (res) => {
                if (res.syncResult === "restored") {
                  if (router.canDismiss()) router.dismissAll();
                  router.replace("/app");
                } else {
                  Toast.show({
                    text: "Signed in! Finish setup to build your plan.",
                    variant: "success",
                  });
                }
              },
            });
          }}
        >
          Already have an account? Sign in
        </Button>
      </View>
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
  bottomBlock: {
    alignItems: "center",
    gap: space.xs,
  },
  headlineWrap: {
    alignItems: "center",
    paddingHorizontal: space.md,
  },
  headline: {
    textAlign: "center",
  },
});
