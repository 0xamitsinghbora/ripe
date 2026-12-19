import { ScrollView, StyleSheet } from "react-native";
import Button from "@/components/ui/Button";
import ModalSheet from "@/components/ui/ModalSheet";
import Text from "@/components/ui/Text";
import { space } from "@/lib/ui/tokens";

type Props = {
  visible: boolean;
  title: string;
  detail: string;
  onClose: () => void;
  children: React.ReactNode;
};

/** One setup answer in a sheet. Answers save as they're tapped; Done closes it. */
export default function AnswerSheet({ visible, title, detail, onClose, children }: Props) {
  return (
    <ModalSheet visible={visible} onClose={onClose} style={styles.sheet}>
      <Text variant="title2" weight="800" accessibilityRole="header">
        {title}
      </Text>
      <Text tone="textSecondary">{detail}</Text>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {children}
      </ScrollView>
      <Button size="lg" onPress={onClose}>
        Done
      </Button>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: space.sm },
  scroll: { flexShrink: 1 },
  body: { paddingVertical: space.md },
});
