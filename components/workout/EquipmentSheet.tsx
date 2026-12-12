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
import { DEFAULT_WORKOUT_SESSION_MINUTES, WORKOUT_SESSION_MINUTES, type WorkoutEquipment } from "@/shared/domain";
import SegmentedControl from "@/components/ui/SegmentedControl";
import { normalizeEquipment } from "@/lib/workout/workoutEquipment";
import EquipmentPicker from "./EquipmentPicker";
import { minTouch, radius, space } from "@/lib/ui/tokens";

type Props = {
  visible: boolean;
  /** Last answer, preselected so a repeat generation is one tap. */
  initial: WorkoutEquipment[] | undefined;
  /** Last session length, preselected; unset shows the default. */
  initialMinutes?: number;
  onClose: () => void;
  onConfirm: (equipment: WorkoutEquipment[], sessionMinutes: number) => void;
};

/** The offered length closest to a saved one (older plans may hold any number). */
function nearestLength(minutes: number | undefined): number {
  const target = minutes ?? DEFAULT_WORKOUT_SESSION_MINUTES;
  return WORKOUT_SESSION_MINUTES.reduce((best, m) => (Math.abs(m - target) < Math.abs(best - target) ? m : best));
}

/** Asks what the user can train with, and for how long, right before a plan is generated. */
export default function EquipmentSheet({ visible, initial, initialMinutes, onClose, onConfirm }: Props) {
  const getColor = useLegacyColor();
  const { t } = useTranslation();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const [equipment, setEquipment] = useState(() => normalizeEquipment(initial));
  const [minutes, setMinutes] = useState(() => nearestLength(initialMinutes));

  // Start from the saved answer each time the sheet opens.
  useEffect(() => {
    if (visible) {
      setEquipment(normalizeEquipment(initial));
      setMinutes(nearestLength(initialMinutes));
    }
  }, [visible, initial, initialMinutes]);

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
              <Title variant="headline" weight="400">{t("wequip.title")}</Title>
              <Text variant="caption" color={getColor("textSecondary")}>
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
              <XIcon size={18} color={getColor("text")} />
            </TouchableOpacity>
          </View>

          <View style={styles.body}>
            <EquipmentPicker value={equipment} onChange={setEquipment} />
            <View style={styles.lengthBlock}>
              <Text variant="subhead" weight="600">
                {t("wequip.sessionLength")}
              </Text>
              <SegmentedControl
                options={WORKOUT_SESSION_MINUTES.map((m) => t("wequip.minutes", { count: m }))}
                selectedOption={t("wequip.minutes", { count: minutes })}
                onChange={(label) => {
                  const picked = WORKOUT_SESSION_MINUTES.find((m) => t("wequip.minutes", { count: m }) === label);
                  if (picked) setMinutes(picked);
                }}
              />
            </View>
          </View>

          <View style={styles.footer}>
            <Button variant="primary" size="lg" style={styles.button} onPress={() => { onConfirm(equipment, minutes); }}>
              <SparklesIcon size={16} color={getColor("bg")} />
              <Text variant="subhead" weight="600" color={getColor("bg")}>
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
      backgroundColor: getColor("bg"),
      borderTopLeftRadius: radius.lg,
      borderTopRightRadius: radius.lg,
      borderWidth: 1,
      borderColor: getColor("border"),
    },
    headerRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 20,
      paddingTop: 18,
      paddingBottom: 14,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: getColor("border"),
    },
    titleWrapper: {
      flex: 1,
      gap: 2,
    },
    closeButton: {
      width: minTouch,
      height: minTouch,
      borderRadius: radius.full,
      backgroundColor: getColor("fill"),
      alignItems: "center",
      justifyContent: "center",
      marginLeft: space.md,
    },
    body: {
      paddingHorizontal: 20,
      paddingVertical: 16,
      gap: 20,
    },
    lengthBlock: {
      gap: 8,
    },
    footer: {
      paddingHorizontal: 20,
      paddingTop: 4,
    },
    button: {
      width: "100%",
    },
  });
