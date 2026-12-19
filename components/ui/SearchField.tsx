import { SearchIcon, XIcon } from "lucide-react-native";
import { StyleSheet, TextInput, View } from "react-native";
import { fontFamilyFor } from "@/lib/ui/fonts";
import { radius, shadowFor, space, typeScale } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import PressableScale from "./PressableScale";

type Props = {
  value: string;
  onChange: (value: string) => void;
  /** Also what screen readers call the field: "Search foods". */
  placeholder: string;
};

/** A round search field with a button to clear it. */
export default function SearchField({ value, onChange, placeholder }: Props) {
  const { color, scheme } = useColors();
  return (
    <View style={[styles.field, { backgroundColor: color("surface"), boxShadow: shadowFor("card", scheme) }]}>
      <SearchIcon size={20} color={color("textSecondary")} />
      <TextInput
        value={value}
        onChangeText={onChange}
        accessibilityLabel={placeholder}
        placeholder={placeholder}
        placeholderTextColor={color("textTertiary")}
        cursorColor={color("text")} selectionColor={color("text", 0.2)}
        returnKeyType="search"
        autoCorrect={false}
        style={[styles.input, { color: color("text") }]}
      />
      {value ? (
        <PressableScale
          hitSlop={13}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          onPress={() => {
            onChange("");
          }}
        >
          <XIcon size={18} color={color("textSecondary")} />
        </PressableScale>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: 18,
    borderRadius: radius.full,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    paddingVertical: 0,
    fontFamily: fontFamilyFor("text", 500),
    fontSize: typeScale.body.fontSize,
  },
});
