import Button from "@/components/workout/ui/Button";
import Text from "@/components/workout/ui/Text";
import getColor from "@/lib/ui/getColor";
import React from "react";
import { Dimensions, Modal, Pressable, StyleSheet, View } from "react-native";
import { haptic } from "@/lib/ui/haptics";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import { useTranslation } from "@/lib/i18n";
import { radius, typeScale } from "@/lib/ui/tokens";

type Props = {
  visible: boolean;
  buttonVariant?: "primary" | "destructive";
  title: string;
  content: string;
  confirmText?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export default function AlertDialog({
  visible,
  buttonVariant = "primary",
  title,
  content,
  confirmText = "OK",
  onCancel,
  onConfirm,
}: Props) {
  const { t } = useTranslation();
  const styles = useThemedStyles(makeStyles);
  return (
    <Modal
      statusBarTranslucent={true}
      navigationBarTranslucent={true}
      transparent={true}
      visible={visible}
      animationType="fade"
      onRequestClose={onCancel}
    >
      <Pressable style={styles.overlay} onPress={onCancel}>
        <View style={styles.dialog} onStartShouldSetResponder={() => true}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{content}</Text>
          <View style={styles.buttons}>
            <Button
              variant="secondary"
              pressableStyle={styles.pressable}
              onPress={onCancel}
            >
              {t("common.cancel")}
            </Button>
            <Button
              variant={buttonVariant}
              pressableStyle={styles.pressable}
              onPress={() => {
                if (buttonVariant === "destructive") haptic.warning();
                onConfirm();
              }}
            >
              {confirmText}
            </Button>
          </View>
        </View>
      </Pressable>
    </Modal>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: getColor("black", 0.5),
    justifyContent: "center",
    alignItems: "center",
  },
  dialog: {
    width: Dimensions.get("window").width - 32,
    backgroundColor: getColor("bg"),
    borderRadius: radius.sm,
    padding: 20,
    borderWidth: 1,
    borderColor: getColor("border"),
    elevation: 5,
  },
  title: {
    fontSize: typeScale.title2.fontSize,
    fontWeight: 700,
    marginBottom: 8,
  },
  message: {
    marginBottom: 20,
  },
  buttons: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
  },
  pressable: {
    paddingVertical: 10,
  },
});
