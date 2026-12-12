import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { XIcon } from "lucide-react-native";
import Button from "@/components/ui/Button";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import FullScreenModal from "@/components/workout/ui/FullScreenModal";
import * as api from "@/lib/api/client";
import { useTranslation } from "@/lib/i18n";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Prefills the name, e.g. from what the user typed. */
  initialName?: string;
};

/** Sends a food the app couldn't find to the server, to add to the catalog. */
export default function RequestFoodModal({ visible, onClose, initialName = "" }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  const [name, setName] = useState(initialName);
  const [note, setNote] = useState("");
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    if (visible) setName(initialName);
  }, [visible, initialName]);

  const close = () => {
    setName("");
    setNote("");
    onClose();
  };

  const send = async () => {
    if (!name.trim() || isSending) return;
    setIsSending(true);
    try {
      await api.requestFood({ name: name.trim(), note: note.trim() || undefined });
      haptic.success();
      Toast.show({ text: t("requestFood.sent"), variant: "success" });
      close();
    } catch {
      Toast.show({ text: t("requestFood.failed"), variant: "error" });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <FullScreenModal modalVisible={visible} setModalVisible={(v) => { if (!v) close(); }}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text variant="title2" style={styles.flex}>
            {t("requestFood.title")}
          </Text>
          <PressableScale hitSlop={8} onPress={close} accessibilityRole="button" accessibilityLabel={t("common.close")}>
            <XIcon size={22} color={color("text")} />
          </PressableScale>
        </View>
        <Text variant="subhead" tone="textSecondary">
          {t("requestFood.description")}
        </Text>
        <TextInput
          label={t("requestFood.name")}
          placeholder={t("requestFood.namePlaceholder")}
          value={name}
          onChangeText={setName}
          autoFocus
        />
        <TextInput
          label={t("requestFood.note")}
          placeholder={t("requestFood.notePlaceholder")}
          value={note}
          onChangeText={setNote}
          multiline
          style={styles.multiline}
        />
        <Button onPress={() => void send()} disabled={!name.trim() || isSending}>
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
