import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import FullScreenModal from "@/components/ui/FullScreenModal";
import ModalHeader from "@/components/ui/ModalHeader";
import Stepper from "@/components/ui/Stepper";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { space } from "@/lib/ui/tokens";
import { formatLoad } from "@/lib/workout/loads";
import { nextDumbbellLimit } from "@/lib/workout/planSetup";
import type { WorkoutEquipment } from "@/shared/domain";
import EquipmentPicker from "../EquipmentPicker";

export type Kit = { equipment: WorkoutEquipment[]; maxDumbbellKg: number | undefined };

type Props = { visible: boolean; kit: Kit; onClose: () => void; onSave: (kit: Kit) => void };

/** TR-03: what there is to train with. Nothing changes until Save. */
export default function EquipmentModal({ visible, kit, onClose, onSave }: Props) {
  return (
    <FullScreenModal
      modalVisible={visible}
      setModalVisible={(open) => {
        if (!open) onClose();
      }}
    >
      {/* Mounted with the modal, so it opens on the saved kit every time. */}
      {visible ? <EquipmentForm kit={kit} onClose={onClose} onSave={onSave} /> : null}
    </FullScreenModal>
  );
}

function EquipmentForm({ kit, onClose, onSave }: Omit<Props, "visible">) {
  const unit = useWeightUnit();
  const [equipment, setEquipment] = useState(kit.equipment);
  const [maxKg, setMaxKg] = useState(kit.maxDumbbellKg);
  const step = (direction: 1 | -1) => {
    setMaxKg((kg) => nextDumbbellLimit(kg, direction, unit));
  };

  return (
    <>
      <ModalHeader title="Equipment" kind="back" onClose={onClose} />
      <ScrollView style={styles.flex} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <EquipmentPicker value={equipment} onChange={setEquipment} />
        {equipment.includes("dumbbell") ? (
          <Surface style={styles.limit}>
            <View style={styles.text}>
              <Text weight="600">Heaviest dumbbell</Text>
              <Text variant="caption" tone="textSecondary">
                So we never ask for more
              </Text>
            </View>
            <Stepper
              accessibilityLabel="Heaviest dumbbell"
              value={maxKg ?? 0}
              label={maxKg === undefined ? "Any" : formatLoad(maxKg, unit)}
              min={0}
              onDecrement={() => {
                step(-1);
              }}
              onIncrement={() => {
                step(1);
              }}
            />
          </Surface>
        ) : null}
      </ScrollView>
      <View style={styles.footer}>
        <Button
          size="lg"
          onPress={() => {
            onSave({ equipment, maxDumbbellKg: equipment.includes("dumbbell") ? maxKg : undefined });
          }}
        >
          Save
        </Button>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { paddingVertical: space.lg, paddingHorizontal: space.xs, gap: space.lg },
  limit: { flexDirection: "row", alignItems: "center", gap: space.md },
  text: { flex: 1, minWidth: 0, gap: 2 },
  footer: { paddingVertical: space.md, paddingHorizontal: space.xs },
});
