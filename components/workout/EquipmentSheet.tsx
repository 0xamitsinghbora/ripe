import React, { useEffect, useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SparklesIcon, XIcon } from "lucide-react-native";

import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import Button from "@/components/ui/Button";
import getColor from "@/lib/ui/getColor";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import { useTranslation } from "@/lib/i18n";
import type { WorkoutEquipment } from "@/shared/domain";
import { normalizeEquipment } from "@/lib/workout/workoutEquipment";
import EquipmentPicker from "./EquipmentPicker";

type Props = {
  visible: boolean;
  /** Last answer, preselected so a repeat generation is one tap. */
  initial: WorkoutEquipment[] | undefined;
  onClose: () => void;
  onConfirm: (equipment: WorkoutEquipment[]) => void;
};

/** Asks what the user can train with, right before a plan is generated. */
export default function EquipmentSheet({ visible, initial, onClose, onConfirm }: Props) {
  const getColor = useLegacyColor();
  const { t } = useTranslation();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const [equipment, setEquipment] = useState(() => normalizeEquipment(initial));

  // Start from the saved answer each time the sheet opens.
  useEffect(() => {
    if (visible) setEquipment(normalizeEquipment(initial));
  }, [visible, initial]);

  return (
    <Modal
      visible={visible}
      animationType={Platform.OS === "android" ? "fade" : "slide"}
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={styles.backdropPressable} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
          <View style={styles.headerRow}>
            <View style={styles.titleWrapper}>
              <Title size="20">{t("wequip.title")}</Title>
              <Text size="12" color={getColor("mutedForeground")}>
                {t("wequip.subtitle")}
              </Text>
            </View>
            <TouchableOpacity
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t("common.close")}
              onPress={onClose}
              style={styles.closeButton}
              activeOpacity={0.7}
            >
              <XIcon size={18} color={getColor("foreground")} />
            </TouchableOpacity>
          </View>

          <View style={styles.body}>
            <EquipmentPicker value={equipment} onChange={setEquipment} />
          </View>

          <View style={styles.footer}>
            <Button variant="primary" size="lg" style={styles.button} onPress={() => { onConfirm(equipment); }}>
              <SparklesIcon size={16} color={getColor("background")} />
              <Text size="14" weight="600" color={getColor("background")}>
                {t("aiSplit.generate")}
              </Text>
            </Button>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = () =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: getColor("black", 0.7),
      justifyContent: "flex-end",
    },
    backdropPressable: {
      flex: 1,
    },
    sheet: {
      backgroundColor: getColor("background"),
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      borderWidth: 1,
      borderColor: getColor("secondary"),
    },
    headerRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 20,
      paddingTop: 18,
      paddingBottom: 14,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: getColor("secondary"),
    },
    titleWrapper: {
      flex: 1,
      gap: 2,
    },
    closeButton: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: getColor("muted"),
      alignItems: "center",
      justifyContent: "center",
      marginLeft: 12,
    },
    body: {
      paddingHorizontal: 20,
      paddingVertical: 16,
    },
    footer: {
      paddingHorizontal: 20,
      paddingTop: 4,
    },
    button: {
      width: "100%",
    },
  });
