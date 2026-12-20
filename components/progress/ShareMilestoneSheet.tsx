import { useState } from "react";
import { Share, StyleSheet } from "react-native";
import Button from "@/components/ui/Button";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import ModalHeader from "@/components/ui/ModalHeader";
import ModalSheet from "@/components/ui/ModalSheet";
import Surface from "@/components/ui/Surface";
import Switch from "@/components/ui/Switch";
import Text from "@/components/ui/Text";
import { milestoneShareText } from "@/lib/progress/milestones";
import { space } from "@/lib/ui/tokens";
import logError from "@/lib/utils/logError";

type Props = {
  visible: boolean;
  onClose: () => void;
  /** "You've lost 5% of your body weight" and "80.4 to 76.4 kg in 7 weeks.": sent only when switched on. */
  numbers: { title: string; lead: string };
};

/** What will be sent, word for word. Numbers about a body stay out until the user adds them. */
export default function ShareMilestoneSheet({ visible, onClose, numbers }: Props) {
  const [withNumbers, setWithNumbers] = useState(false);
  const message = milestoneShareText(withNumbers ? numbers : undefined);

  const close = () => {
    setWithNumbers(false);
    onClose();
  };
  const share = async () => {
    try {
      const { action } = await Share.share({ message });
      if (action !== Share.dismissedAction) close();
    } catch (error) {
      logError("Share milestone", error);
    }
  };

  return (
    <ModalSheet visible={visible} onClose={close} style={styles.sheet}>
      <ModalHeader title="Share privately" onClose={close} />
      <Surface>
        <Text numeric accessibilityLiveRegion="polite">
          {message}
        </Text>
      </Surface>
      <ListSection>
        <ListRow
          title="Include my numbers"
          subtitle="Your weight then and now"
          trailing={<Switch value={withNumbers} accessibilityLabel="Include my numbers" onValueChange={setWithNumbers} />}
        />
      </ListSection>
      <Button size="lg" onPress={() => void share()}>
        Choose who to send it to
      </Button>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({ sheet: { gap: space.lg } });
