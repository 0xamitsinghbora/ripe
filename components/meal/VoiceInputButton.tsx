import { StyleSheet } from "react-native";
import { MicIcon, SquareIcon } from "lucide-react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { continuousCurve, minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  isListening: boolean;
  onPress: () => void;
  disabled?: boolean;
};

/** Compact voice dictation pill placed below meal description inputs. */
export default function VoiceInputButton({ isListening, onPress, disabled = false }: Props) {
  const { color } = useColors();
  const label = isListening ? "Listening… tap to stop" : "Speak meal";

  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: isListening, disabled }}
      style={[
        styles.pill,
        continuousCurve,
        isListening
          ? {
              backgroundColor: color("danger", 0.14),
              borderColor: color("danger"),
              borderWidth: 1,
            }
          : {
              backgroundColor: color("surface"),
              borderColor: color("border", 0.65),
              borderWidth: 1,
            },
      ]}
    >
      {isListening ? (
        <SquareIcon size={14} color={color("danger")} fill={color("danger")} />
      ) : (
        <MicIcon size={16} color={color("text")} />
      )}
      <Text
        variant="subhead"
        weight="600"
        color={isListening ? color("danger") : color("text")}
      >
        {label}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: space.sm,
    minHeight: minTouch - 4,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.full,
  },
});
