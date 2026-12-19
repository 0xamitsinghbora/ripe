import { CheckIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { radius } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

/** The round tick of a list. Done: an ink check. Next up: an ink ring. Otherwise a grey ring. */
export default function TickCircle({ state }: { state: "done" | "next" | "open" }) {
  const { color } = useColors();
  const isDone = state === "done";
  return (
    <View
      style={[
        styles.circle,
        { borderColor: color(state === "open" ? "goalLine" : "text"), backgroundColor: color(isDone ? "text" : "surface") },
      ]}
    >
      {isDone ? <CheckIcon size={13} strokeWidth={3.5} color={color("surface")} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { width: 22, height: 22, borderRadius: radius.full, borderWidth: 2, alignItems: "center", justifyContent: "center", flexShrink: 0 },
});
