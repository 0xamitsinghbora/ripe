import { StyleSheet, View } from "react-native";
import Text from "../ui/Text";
import { space } from "@/lib/ui/tokens";

type Props = {
  children: React.ReactNode;
  title: string;
  description?: string;
};

/** One onboarding question: big title, grey subtitle, then the input. */
export default function OnboardingStep({ children, title, description }: Props) {
  return (
    <View style={styles.container}>
      <View style={styles.heading}>
        <Text variant="title1">{title}</Text>
        {description ? (
          <Text variant="body" tone="textSecondary">
            {description}
          </Text>
        ) : null}
      </View>
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    gap: space.xl,
  },
  heading: {
    gap: space.sm,
  },
  content: {
    flexGrow: 1,
  },
});
