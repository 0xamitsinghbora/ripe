import Button from "@/components/workout/ui/Button";
import Text from "@/components/workout/ui/Text";
import getColor from "@/lib/workout/getColor";
import { XIcon } from "lucide-react-native";
import React from "react";
import { Dimensions, Modal, Pressable, StyleSheet, View } from "react-native";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import { useTranslation } from "@/lib/i18n";

type Props = {
  visible: boolean;
  title: string;
  content: string;
  onClose: () => void;
}

export default function SimpleDialog({
  visible,
  title,
  content,
  onClose,
}: Props) {
  const { t } = useTranslation();
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  return (
    <Modal
      transparent={true}
      statusBarTranslucent={true}
      navigationBarTranslucent={true}
      visible={visible}
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.overlay} onPress={onClose}>
        <View style={styles.dialog} onStartShouldSetResponder={() => true}>
          <Text style={styles.title}>{title}</Text>
          <Text>{content}</Text>
          <Button accessibilityLabel={t("common.close")}
            variant="ghost"
            containerStyle={styles.closeButtonContainer}
            pressableStyle={styles.closeButton}
            onPress={onClose}
          >
            <XIcon color={getColor("foreground")} />
          </Button>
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
    backgroundColor: getColor("background"),
    borderRadius: 8,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 20,
    borderWidth: 1,
    borderColor: getColor("border"),
    elevation: 5,
    position: "relative",
  },
  title: {
    fontSize: 20,
    fontWeight: 700,
    marginBottom: 8,
  },
  closeButtonContainer: {
    position: "absolute",
    top: 6,
    right: 6,
    borderRadius: 999,
    height: 36,
    width: 36,
  },
  closeButton: {
    padding: 10,
  },
});
