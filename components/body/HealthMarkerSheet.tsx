import { Trash2Icon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import ModalSheet from "@/components/ui/ModalSheet";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import { trackEvent } from "@/lib/analytics";
import { useHealthMarkers } from "@/lib/db/hooks";
import {
  addHealthMarker,
  removeHealthMarker,
  restoreHealthMarker,
} from "@/lib/db/repositories/healthMarkerRepository";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { formatLocalDate } from "@/lib/units/temporal";
import { HEALTH_MARKER_KEYS, type HealthMarkerEntry, type HealthMarkerKey } from "@/shared/domain";
import { formatHealthMarkerValue, HEALTH_MARKER_META } from "@/shared/progress/healthMarkers";

type Props = {
  visible: boolean;
  initialKey?: HealthMarkerKey;
  onClose: () => void;
};

const shortDate = (at: number) => formatLocalDate(at, { day: "numeric", month: "short", year: "numeric" });

function MarkerForm({ initialKey, onClose }: { initialKey?: HealthMarkerKey; onClose: () => void }) {
  const { color } = useColors();
  const allEntries = useHealthMarkers();
  const [selectedKey, setSelectedKey] = useState<HealthMarkerKey>(initialKey ?? "fasting_glucose");
  const [valueText, setValueText] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  const [isSaving, setIsSaving] = useState(false);

  const meta = HEALTH_MARKER_META[selectedKey];
  const recent = allEntries
    .filter((entry) => entry.key === selectedKey)
    .slice(-5)
    .reverse();

  const save = () => {
    if (isSaving) return;
    const parsed = Number(valueText.trim().replace(",", "."));
    setIsSaving(true);
    try {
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
      trackEvent("health_marker_logged", { key: selectedKey, group: meta.group });
      haptic.success();
      Toast.show({ text: `${meta.shortLabel} saved`, variant: "success" });
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const remove = (entry: HealthMarkerEntry) => {
    removeHealthMarker(entry.id);
    haptic.selection();
    Toast.show({
      text: `${meta.shortLabel} reading removed`,
      action: {
        label: "Undo",
        onPress: () => {
          restoreHealthMarker(entry);
        },
      },
    });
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
      <Button size="lg" disabled={isSaving} onPress={save}>
        Save reading
      </Button>

      {recent.length > 0 ? (
        <View style={styles.history}>
          <Text variant="caption" weight="700" tone="textSecondary">
            Recent readings
          </Text>
          {recent.map((entry) => (
            <View key={entry.id} style={styles.historyRow}>
              <View style={styles.historyText}>
                <Text variant="subhead" weight="700" numeric>
                  {formatHealthMarkerValue(entry.key, entry.value)}
                </Text>
                <Text variant="caption" tone="textTertiary">
                  {entry.note ? `${shortDate(entry.at)} · ${entry.note}` : shortDate(entry.at)}
                </Text>
              </View>
              <PressableScale
                feedback="selection"
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel={`Delete ${meta.shortLabel} reading from ${shortDate(entry.at)}`}
                onPress={() => {
                  remove(entry);
                }}
                style={styles.deleteBtn}
              >
                <Trash2Icon size={16} color={color("textSecondary")} />
              </PressableScale>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Modal sheet for recording or removing a blood, cardiovascular, or VO₂ max marker reading. */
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
  history: { gap: space.xs, paddingTop: space.xs },
  historyRow: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingVertical: space.xs },
  historyText: { flex: 1, minWidth: 0 },
  deleteBtn: { padding: space.xs },
});
