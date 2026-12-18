import AlertDialog from "@/components/ui/AlertDialog";
import Text from "@/components/ui/Text";
import { continuousCurve, minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import * as Application from "expo-application";
import { Pressable, StyleSheet, View } from "react-native";

type Props = {
  onResetData: () => void;
};

/**
 * The page's foot: the version, and the device reset kept apart from
 * everything else so it's never hit by accident.
 */
export default function ProfileDataSection({ onResetData }: Props) {
  const { color } = useColors();
  const version = Application.nativeApplicationVersion;

  return (
    <View style={styles.container}>
      {version ? (
        <Text variant="caption" tone="textTertiary" selectable>
          {`Ripe ${version}`}
        </Text>
      ) : null}
      <AlertDialog
        trigger={
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            style={[
              styles.reset,
              continuousCurve,
              { backgroundColor: color("danger", 0.12), borderColor: color("danger", 0.3) },
            ]}
          >
            <Text variant="subhead" weight="600" tone="danger">
              Reset data
            </Text>
          </Pressable>
        }
        destructive
        title="Reset data"
        description="This will delete your profile and all logged meals on this device. This action cannot be undone."
        onConfirm={onResetData}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    gap: space.sm,
  },
  reset: {
    minHeight: minTouch,
    justifyContent: "center",
    paddingHorizontal: space.lg,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
