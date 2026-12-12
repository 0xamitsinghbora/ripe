import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { CalculatorIcon, CircleHelpIcon, CopyIcon, ScaleIcon, TypeIcon, XIcon } from "lucide-react-native";
import Button from "@/components/ui/Button";
import PressableScale from "@/components/ui/PressableScale";
import Select from "@/components/ui/Select";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import FullScreenModal from "@/components/workout/ui/FullScreenModal";
import * as api from "@/lib/api/client";
import type { FoodIdentity } from "@/lib/db/types";
import { useTranslation } from "@/lib/i18n";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { FOOD_REPORT_ISSUES, type FoodReportIssue } from "@/shared/api";

const ISSUE_ICONS = {
  wrong_nutrients: CalculatorIcon,
  wrong_name: TypeIcon,
  wrong_serving: ScaleIcon,
  duplicate: CopyIcon,
  other: CircleHelpIcon,
} satisfies Record<FoodReportIssue, unknown>;

type Props = {
  visible: boolean;
  onClose: () => void;
  food: { identity: FoodIdentity; name: string };
};

/** Tells the team a food entry looks wrong (nutrients, name, serving), so the catalog can be fixed. */
export default function ReportFoodModal({ visible, onClose, food }: Props) {
  const { t } = useTranslation();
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
      haptic.success();
      Toast.show({ text: t("reportFood.sent"), variant: "success" });
      close();
    } catch {
      Toast.show({ text: t("reportFood.failed"), variant: "error" });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <FullScreenModal modalVisible={visible} setModalVisible={(v) => { if (!v) close(); }}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text variant="title2" style={styles.flex}>
            {t("reportFood.title")}
          </Text>
          <PressableScale hitSlop={8} onPress={close} accessibilityRole="button" accessibilityLabel={t("common.close")}>
            <XIcon size={22} color={color("text")} />
          </PressableScale>
        </View>
        <Text variant="subhead" tone="textSecondary">
          {t("reportFood.description", { name: food.name })}
        </Text>
        <Select
          options={FOOD_REPORT_ISSUES.map((name) => ({
            name,
            label: t(`reportFood.issues.${name}`),
            Icon: ISSUE_ICONS[name],
          }))}
          selectedOptions={issue ? [issue] : []}
          onSelectOption={(name) => {
            setIssue(name as FoodReportIssue);
          }}
        />
        <TextInput
          label={t("reportFood.note")}
          placeholder={t("reportFood.notePlaceholder")}
          value={note}
          onChangeText={setNote}
          multiline
          maxLength={1000}
          style={styles.multiline}
        />
        <Button onPress={() => void send()} disabled={!issue || isSending}>
          {isSending ? t("requestFood.sending") : t("requestFood.send")}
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
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
  },
  flex: {
    flex: 1,
  },
  multiline: {
    minHeight: 80,
    textAlignVertical: "top",
  },
});
