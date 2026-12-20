import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { CalculatorIcon, CircleHelpIcon, CopyIcon, ScaleIcon, TypeIcon } from "lucide-react-native";
import Button from "@/components/ui/Button";
import Choice from "@/components/ui/Choice";
import FullScreenModal from "@/components/ui/FullScreenModal";
import ModalHeader from "@/components/ui/ModalHeader";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import * as api from "@/lib/api/client";
import { trackEvent } from "@/lib/analytics";
import { handleAuthRequiredError } from "@/lib/auth/authModalBus";
import type { FoodIdentity } from "@/shared/domain";
import { haptic } from "@/lib/ui/haptics";
import { gutter, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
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
  const { color } = useColors();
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
      trackEvent("food_reported", { issue, source: food.identity.source });
      haptic.success();
      Toast.show({ text: "Thanks. We'll check it.", variant: "success" });
      close();
    } catch (error: unknown) {
      if (handleAuthRequiredError(error, "Sign in to report food data issues.")) {
        close();
        return;
      }
      Toast.show({ text: "Couldn't send the report. Try again.", variant: "error" });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <FullScreenModal modalVisible={visible} setModalVisible={(v) => { if (!v) close(); }}>
      <ScrollView
        style={[styles.scroll, { backgroundColor: color("bg") }]}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <ModalHeader title="Report a problem" onClose={close} />
        <Text tone="textSecondary">
          {`What's wrong with ${food.name}? We check every report and fix the food data.`}
        </Text>
        <View style={styles.issues} accessibilityRole="radiogroup">
          {FOOD_REPORT_ISSUES.map((name) => (
            <Choice
              key={name}
              title={ISSUE_LABELS[name]}
              icon={ISSUE_ICONS[name]}
              family="neutral"
              selected={issue === name}
              onPress={() => {
                setIssue(name);
              }}
            />
          ))}
        </View>
        <TextInput
          label="Details (optional)"
          placeholder="For example: the label says 12 g protein per 100 g"
          value={note}
          onChangeText={setNote}
          multiline
          maxLength={1000}
          style={styles.multiline}
        />
        <Button size="lg" onPress={() => void send()} disabled={!issue || isSending}>
          {isSending ? "Sending…" : "Send report"}
        </Button>
      </ScrollView>
    </FullScreenModal>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  container: {
    paddingHorizontal: gutter,
    paddingBottom: space["2xl"],
    gap: space.lg,
  },
  issues: {
    gap: space.sm,
  },
  multiline: {
    minHeight: space["4xl"] + space["3xl"],
    textAlignVertical: "top",
  },
});
