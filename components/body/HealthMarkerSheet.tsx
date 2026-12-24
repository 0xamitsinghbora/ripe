import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import ModalSheet from "@/components/ui/ModalSheet";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import { addHealthMarker } from "@/lib/db/repositories/healthMarkerRepository";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import { HEALTH_MARKER_KEYS, type HealthMarkerKey } from "@/shared/domain";
import { HEALTH_MARKER_META } from "@/shared/progress/healthMarkers";

type Props = {
  visible: boolean;
  initialKey?: HealthMarkerKey;
  onClose: () => void;
};

function MarkerForm({ initialKey, onClose }: { initialKey?: HealthMarkerKey; onClose: () => void }) {
  const [selectedKey, setSelectedKey] = useState<HealthMarkerKey>(initialKey ?? "fasting_glucose");
  const [valueText, setValueText] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();

  const meta = HEALTH_MARKER_META[selectedKey];

  const save = () => {
    const parsed = Number(valueText.trim().replace(",", "."));
    const result = addHealthMarker({
      key: selectedKey,
      value: parsed,
      note: note.trim() || undefined,
    });
    if (!result.ok) {
      setError(result.message);
      haptic.warning();
      return;
    }
    haptic.success();
    Toast.show({ text: `${meta.shortLabel} saved`, variant: "success" });
    onClose();
  };

  return (
    <View style={styles.form}>
      <Text variant="title2" accessibilityRole="header">
        Add reading
      </Text>
      <View style={styles.chips}>
        {HEALTH_MARKER_KEYS.map((key) => (
          <Chip
            key={key}
            label={HEALTH_MARKER_META[key].shortLabel}
            selected={key === selectedKey}
            onPress={() => {
              setSelectedKey(key);
              setError(undefined);
            }}
          />
        ))}
      </View>
      <TextInput
        label={`${meta.label} (${meta.unit})`}
        value={valueText}
        onChangeText={(text) => {
          setValueText(text);
          if (error) setError(undefined);
        }}
        keyboardType="decimal-pad"
        placeholder={`${meta.min}–${meta.max}`}
        autoFocus
      />
      <TextInput
        label="Note (optional)"
        value={note}
        onChangeText={setNote}
        placeholder="e.g., morning fasting lab"
        maxLength={240}
      />
      {error ? (
        <Text variant="caption" tone="danger">
          {error}
        </Text>
      ) : null}
      <Button size="lg" onPress={save}>
        Save reading
      </Button>
    </View>
  );
}

/** Modal sheet for recording a blood, cardiovascular, or VO₂ max marker reading. */
export default function HealthMarkerSheet({ visible, initialKey, onClose }: Props) {
  return (
    <ModalSheet visible={visible} onClose={onClose}>
      <MarkerForm initialKey={initialKey} onClose={onClose} />
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.md },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
});
