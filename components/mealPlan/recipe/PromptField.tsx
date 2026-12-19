import { ArrowUpIcon } from "lucide-react-native";
import { Keyboard, StyleSheet, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import TextInput from "@/components/ui/TextInput";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  /** What the field is for, for screen readers. */
  label: string;
  sendLabel: string;
  placeholder: string;
  disabled?: boolean;
  isLink?: boolean;
};

/** One line of text with its send button beside it. */
export default function PromptField({ value, onChange, onSend, label, sendLabel, placeholder, disabled = false, isLink = false }: Props) {
  const { color } = useColors();
  const isOff = disabled || value.trim() === "";
  const send = () => {
    if (isOff) return;
    // The keyboard would cover the answer.
    Keyboard.dismiss();
    onSend();
  };
  return (
    <View style={styles.row}>
      <TextInput
        value={value}
        onChangeText={onChange}
        onSubmitEditing={send}
        accessibilityLabel={label}
        placeholder={placeholder}
        returnKeyType="send"
        {...(isLink ? { autoCapitalize: "none" as const, autoCorrect: false, inputMode: "url" as const } : {})}
        containerStyle={styles.field}
      />
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={sendLabel}
        accessibilityState={{ disabled: isOff }}
        disabled={isOff}
        onPress={send}
        style={[styles.send, { backgroundColor: color(isOff ? "fill" : "accent") }]}
      >
        <ArrowUpIcon size={22} strokeWidth={2.25} color={color(isOff ? "textTertiary" : "onAccent")} />
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  field: { flex: 1, minWidth: 0 },
  send: { width: minTouch + 4, height: minTouch + 4, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
});
