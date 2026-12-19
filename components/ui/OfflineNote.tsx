import { CameraIcon, CloudOffIcon, type LucideIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import useOnline from "@/lib/api/useOnline";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import Surface from "./Surface";
import Text from "./Text";

function Note({ icon: Icon, children }: { icon: LucideIcon; children: string }) {
  const { color } = useColors();
  return (
    <Surface tone="fill" padding="md">
      <View accessible accessibilityLiveRegion="polite" style={styles.row}>
        <Icon size={18} color={color("textSecondary")} />
        <Text variant="caption" style={styles.text}>
          {children}
        </Text>
      </View>
    </Surface>
  );
}

/** Says what still works while the server can't be reached. Nothing when it can. */
export default function OfflineNote({ hasWaitingPhoto }: { hasWaitingPhoto: boolean }) {
  if (useOnline()) return null;
  return (
    <>
      <Note icon={CloudOffIcon}>Offline. Saved on this phone, syncs later.</Note>
      {hasWaitingPhoto ? (
        <Note icon={CameraIcon}>Photos are read when you are back online. Typed meals work now.</Note>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  text: { flex: 1, minWidth: 0 },
});
