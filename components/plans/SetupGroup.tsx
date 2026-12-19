import { StyleSheet, View } from "react-native";
import Text from "@/components/ui/Text";
import { space } from "@/lib/ui/tokens";

type Props = { label: string; hint?: string; children: React.ReactNode };

/** One labelled answer in plan setup. */
export default function SetupGroup({ label, hint, children }: Props) {
  return (
    <View style={styles.group}>
      <Text variant="caption" weight="700" tone="textSecondary" accessibilityRole="header">
        {label}
      </Text>
      {children}
      {hint ? (
        <Text variant="caption" tone="textSecondary">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ group: { gap: space.sm, marginTop: space.xl } });
