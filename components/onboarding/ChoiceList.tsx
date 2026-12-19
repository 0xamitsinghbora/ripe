import { StyleSheet, View } from "react-native";
import { space } from "@/lib/ui/tokens";

/** A column of `Choice` cards. `multi` when several can be picked. */
export default function ChoiceList({ children, multi = false }: { children: React.ReactNode; multi?: boolean }) {
  return (
    <View style={styles.list} accessibilityRole={multi ? undefined : "radiogroup"}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
});
