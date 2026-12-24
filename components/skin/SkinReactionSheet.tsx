import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Choice from "@/components/ui/Choice";
import ModalHeader from "@/components/ui/ModalHeader";
import ModalSheet from "@/components/ui/ModalSheet";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { space } from "@/lib/ui/tokens";
import type { SkinReactionKind } from "@/shared/skin/skinRoutine";

type Props = {
  visible: boolean;
  onClose: () => void;
  onSelect: (kind: SkinReactionKind, note?: string) => void;
};

const REACTION_OPTIONS: readonly { kind: SkinReactionKind; title: string; subtitle: string }[] = [
  { kind: "stinging", title: "Stinging or burning", subtitle: "Pause the newest active and calm the barrier" },
  { kind: "dryness", title: "Dry, tight, or flaky", subtitle: "Step back to gentle cleansing and moisturiser" },
  { kind: "redness", title: "New redness or rash", subtitle: "Pause actives; see a dermatologist if spreading" },
  { kind: "breakout", title: "New breakouts", subtitle: "Pause the newest active and watch for a week" },
];

/** Bottom sheet for reporting skin irritation and stepping down active treatments safely. */
export default function SkinReactionSheet({ visible, onClose, onSelect }: Props) {
  const [note, setNote] = useState("");

  const handleClose = () => {
    setNote("");
    onClose();
  };

  return (
    <ModalSheet visible={visible} onClose={handleClose} style={styles.sheet}>
      <ModalHeader title="Report a reaction" onClose={handleClose} />
      <Text variant="subhead" tone="textSecondary">
        Pick what feels off. We will pause your most recent active right away so your skin can settle.
      </Text>
      <TextInput
        label="Optional note"
        value={note}
        onChangeText={setNote}
        placeholder="e.g. Stung around cheeks after wash"
        maxLength={160}
      />
      <View style={styles.list}>
        {REACTION_OPTIONS.map((option) => (
          <Choice
            key={option.kind}
            title={option.title}
            subtitle={option.subtitle}
            selected={false}
            onPress={() => {
              onSelect(option.kind, note.trim() || undefined);
              setNote("");
              onClose();
            }}
          />
        ))}
      </View>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: space.md },
  list: { gap: space.sm },
});
