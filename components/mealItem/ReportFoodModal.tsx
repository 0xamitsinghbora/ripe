import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { CalculatorIcon, CircleHelpIcon, CopyIcon, ScaleIcon, TypeIcon } from "lucide-react-native";
import Button from "@/components/ui/Button";
import ModalHeader from "@/components/ui/ModalHeader";
import Select from "@/components/ui/Select";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import FullScreenModal from "@/components/ui/FullScreenModal";
import * as api from "@/lib/api/client";
import type { FoodIdentity } from "@/shared/domain";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import { FOOD_REPORT_ISSUES, type FoodReportIssue } from "@/shared/api";

const ISSUE_ICONS = {
  wrong_nutrients: CalculatorIcon,
  wrong_name: TypeIcon,
  wrong_serving: ScaleIcon,
  duplicate: CopyIcon,
  other: CircleHelpIcon,
} satisfies Record<FoodReportIssue, unknown>;

const ISSUE_LABELS: Record<FoodReportIssue, string> = {
  wrong_nutrients: "Calories or nutrients are wrong",
  wrong_name: "Wrong name",
  wrong_serving: "Wrong portion or piece size",
  duplicate: "Duplicate food",
  other: "Something else",
};

type Props = {
  visible: boolean;
  onClose: () => void;
  food: { identity: FoodIdentity; name: string };
};

/** Tells the team a food entry looks wrong (nutrients, name, serving), so the catalog can be fixed. */
export default function ReportFoodModal({ visible, onClose, food }: Props) {
  const [issue, setIssue] = useState<FoodReportIssue | null>(null);
  const [note, setNote] = useState("");
  const [isSending, setIsSending] = useState(false);

  const close = () => {
    setIssue(null);
    setNote("");
    onClose();
  };

  const send = async () => {
    if (!issue || isSending) return;
    setIsSending(true);
    try {
      await api.reportFood({
        food: { source: food.identity.source, id: food.identity.id, name: food.name },
        issue,
        note: note.trim() || undefined,
      });
      haptic.success();
      Toast.show({ text: "Thanks! We'll check it.", variant: "success" });
      close();
    } catch {
      Toast.show({ text: "Couldn't send the report. Try again.", variant: "error" });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <FullScreenModal modalVisible={visible} setModalVisible={(v) => { if (!v) close(); }}>
      <View style={styles.container}>
        <ModalHeader title="Report a problem" onClose={close} />
        <Text variant="subhead" tone="textSecondary">
          {`What's wrong with ${food.name}? We check every report and fix the food data.`}
        </Text>
        <Select
          options={FOOD_REPORT_ISSUES.map((name) => ({
            name,
            label: ISSUE_LABELS[name],
            Icon: ISSUE_ICONS[name],
          }))}
          selectedOptions={issue ? [issue] : []}
          onSelectOption={(name) => {
            setIssue(name as FoodReportIssue);
          }}
        />
        <TextInput
          label="Details (optional)"
          placeholder="For example: the label says 12 g protein per 100 g"
          value={note}
          onChangeText={setNote}
          multiline
          maxLength={1000}
          style={styles.multiline}
        />
        <Button onPress={() => void send()} disabled={!issue || isSending}>
          {isSending ? "Sending..." : "Send report"}
        </Button>
      </View>
    </FullScreenModal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: space.lg,
    gap: space.lg,
  },
  multiline: {
    minHeight: 80,
    textAlignVertical: "top",
  },
});
