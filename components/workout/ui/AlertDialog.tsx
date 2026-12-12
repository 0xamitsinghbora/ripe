import Button from "@/components/workout/ui/Button";
import Text from "@/components/workout/ui/Text";
import getColor from "@/lib/ui/getColor";
import React from "react";
import { Dimensions, Modal, Pressable, StyleSheet, View } from "react-native";
import { haptic } from "@/lib/ui/haptics";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import { useTranslation } from "@/lib/i18n";
import { gutter, radius, space, typeScale } from "@/lib/ui/tokens";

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
              containerStyle={styles.button}
              pressableStyle={styles.pressable}
              onPress={onCancel}
            >
              {t("common.cancel")}
            </Button>
            <Button
              variant={buttonVariant}
              containerStyle={styles.button}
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
    backgroundColor: getColor("black", 0.4),
    justifyContent: "center",
    alignItems: "center",
  },
  // Matches components/ui/AlertDialog; this one is a native Modal so it
  // shows above other Modals (no portal host there).
  dialog: {
    width: Dimensions.get("window").width - gutter * 2,
    backgroundColor: getColor("surface"),
    borderRadius: radius.xl,
    padding: space.xl,
  },
  title: {
    ...typeScale.title2,
    marginBottom: space.sm,
  },
  message: {
    ...typeScale.body,
    color: getColor("textSecondary"),
    marginBottom: space.xl,
  },
  buttons: {
    flexDirection: "row",
    gap: space.sm,
  },
  button: {
    flex: 1,
  },
  pressable: {
    minHeight: 40,
    paddingVertical: space.sm,
  },
});
