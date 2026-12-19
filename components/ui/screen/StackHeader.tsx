import type { NativeStackHeaderProps } from "@react-navigation/native-stack";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { gutter, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import ModalHeader from "../ModalHeader";

/** Draws the stack's header with the app's own top bar. Screens still set `title` and `headerRight`. */
export default function StackHeader({ navigation, options, back }: NativeStackHeaderProps) {
  const { color } = useColors();
  const insets = useSafeAreaInsets();
  const canGoBack = back !== undefined || navigation.canGoBack();
  return (
    <View style={[styles.bar, { paddingTop: insets.top + space.sm, backgroundColor: color("bg") }]}>
      <ModalHeader
        kind="back"
        title={options.title ?? ""}
        onClose={canGoBack ? navigation.goBack : undefined}
        right={options.headerRight?.({ tintColor: color("text"), canGoBack })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { paddingHorizontal: gutter, paddingBottom: space.sm },
});
