import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import ModalHeader from "@/components/ui/ModalHeader";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import FullScreenModal from "@/components/ui/FullScreenModal";
import * as api from "@/lib/api/client";
import { trackEvent } from "@/lib/analytics";
import { handleAuthRequiredError } from "@/lib/auth/authModalBus";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";

type Props = {
  visible: boolean;
  onClose: () => void;
};

/** Sends a food the app couldn't find to the server, to add to the catalog. */
export default function RequestFoodModal({ visible, onClose }: Props) {
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [isSending, setIsSending] = useState(false);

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
      trackEvent("food_requested", { has_note: Boolean(note.trim()) });
      haptic.success();
      Toast.show({ text: "Thanks! We'll look into adding it.", variant: "success" });
      close();
    } catch (error: unknown) {
      if (handleAuthRequiredError(error, "Sign in to request new foods.")) {
        close();
        return;
      }
      Toast.show({ text: "Couldn't send your request. Check your connection.", variant: "error" });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <FullScreenModal modalVisible={visible} setModalVisible={(v) => { if (!v) close(); }}>
      <View style={styles.container}>
        <ModalHeader title="Request a food" onClose={close} />
        <Text variant="subhead" tone="textSecondary">
          Tell us what&apos;s missing and we&apos;ll add it to the food database.
        </Text>
        <TextInput
          label="Food name"
          placeholder="e.g. Thalipeeth"
          value={name}
          onChangeText={setName}
          autoFocus
        />
        <TextInput
          label="Details (optional)"
          placeholder="Brand, region, how it's made"
          value={note}
          onChangeText={setNote}
          multiline
          style={styles.multiline}
        />
        <Button onPress={() => void send()} disabled={!name.trim() || isSending}>
          {isSending ? "Sending..." : "Send request"}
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
