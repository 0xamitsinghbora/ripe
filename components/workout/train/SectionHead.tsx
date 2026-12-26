import { StyleSheet, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { minTouch, space } from "@/lib/ui/tokens";

type Props = { title: string; action?: { label: string; accessibilityLabel: string; onPress: () => void } };

/** A section's name with a text link beside it ("Routines", "New"). */
export default function SectionHead({ title, action }: Props) {
  return (
    <View style={styles.row}>
      <Text variant="headline" weight="700" accessibilityRole="header">
        {title}
      </Text>
      {action ? (
        <PressableScale
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={action.accessibilityLabel}
          onPress={action.onPress}
          style={styles.action}
        >
          <Text variant="callout" weight="700" style={styles.link}>
            {action.label}
          </Text>
        </PressableScale>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space.xs },
  action: { minHeight: minTouch, minWidth: minTouch, justifyContent: "center", alignItems: "flex-end" },
  link: {},
});
