import { StyleSheet, View } from "react-native";
import Title from "../ui/Title";
import Description from "../ui/Description";

type Props = {
  children: React.ReactNode;
  title: string;
  description?: string;
};

export default function OnboardingStep({ children, title, description }: Props) {
  return (
    <View style={styles.container}>
      <Title size="24">{title}</Title>
      {description && <Description>{description}</Description>}
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    gap: 24,
  },
  content: {
    flexGrow: 1,
  },
});
