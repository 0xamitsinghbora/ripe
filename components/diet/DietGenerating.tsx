import { StyleSheet, View } from "react-native";
import { CheckIcon } from "lucide-react-native";
import Animated, { FadeIn, FadeInDown, FadeOut, FadeOutUp } from "react-native-reanimated";
import ProgressRing from "../ui/ProgressRing";
import SafeArea from "../ui/SafeArea";
import Text from "../ui/Text";
import ListSection from "../ui/ListSection";
import ListRow from "../ui/ListRow";
import { space, radius } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { useTranslation } from "@/lib/i18n";

type Props = {
  /** Status line for the current stage. */
  stage: string;
  /** Checklist items, in order. */
  checklist: readonly string[];
  /** How many checklist items are done. */
  completed: number;
};

/** Staged plan generation: big progress ring, status line, ticking checklist. */
export default function DietGenerating({ stage, checklist, completed }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  const progress = checklist.length > 0 ? completed / checklist.length : 0;

  return (
    <SafeArea edges={["top", "left", "right"]} style={styles.screen}>
      <View style={styles.hero}>
        <ProgressRing progress={progress} size={132} strokeWidth={10}>
          <Text variant="title1" numeric>
            {Math.round(progress * 100)}%
          </Text>
        </ProgressRing>
        <Text variant="title1" style={styles.center}>
          {t("dietPlan.building")}
        </Text>
        <Animated.View key={stage} entering={FadeInDown.duration(260)} exiting={FadeOutUp.duration(160)}>
          <Text variant="subhead" tone="textSecondary" style={styles.center}>
            {stage}
          </Text>
        </Animated.View>
      </View>

      <ListSection title={t("dietPlan.configuration")}>
        {checklist.map((item, i) => {
          const done = i < completed;
          const active = i === completed;
          return (
            <ListRow
              key={item}
              title={item}
              trailing={
                <Animated.View key={done ? "done" : active ? "active" : "wait"} entering={FadeIn} exiting={FadeOut}>
                  {done ? (
                    <CheckIcon size={18} strokeWidth={2.5} color={color("success")} />
                  ) : (
                    <View
                      style={[
                        styles.pending,
                        { borderColor: active ? color("text") : color("border") },
                      ]}
                    />
                  )}
                </Animated.View>
              }
            />
          );
        })}
      </ListSection>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  screen: {
    gap: space["2xl"],
    paddingTop: space["2xl"],
  },
  hero: {
    alignItems: "center",
    gap: space.lg,
  },
  center: {
    textAlign: "center",
  },
  pending: {
    width: 16,
    height: 16,
    borderRadius: radius.full,
    borderWidth: 2,
  },
});
