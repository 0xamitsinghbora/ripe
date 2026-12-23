import { ShieldCheckIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import ModalHeader from "@/components/ui/ModalHeader";
import ModalSheet from "@/components/ui/ModalSheet";
import Text from "@/components/ui/Text";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  visible: boolean;
  onClose: () => void;
  onAccept: () => void;
};

/** One-time privacy & non-diagnostic consent sheet before the first face photo upload. */
export default function SkinPhotoConsentSheet({ visible, onClose, onAccept }: Props) {
  const { color } = useColors();

  return (
    <ModalSheet visible={visible} onClose={onClose} style={styles.sheet}>
      <ModalHeader title="Before your first check-in" onClose={onClose} />
      <View style={styles.points}>
        <View style={styles.row}>
          <ShieldCheckIcon size={18} color={color("textSecondary")} style={styles.icon} />
          <Text variant="subhead" tone="textSecondary" style={styles.flex}>
            Your photo is stored privately on your account so you can track progress over time. It
            is never public, never used to train models, and you can delete it anytime.
          </Text>
        </View>
        <Text variant="caption" tone="textSecondary">
          Check-ins describe visible traits only (like shine, dryness, or visible breakouts) — not
          a medical diagnosis or prescription advice.
        </Text>
      </View>
      <Button
        onPress={() => {
          onAccept();
          onClose();
        }}
      >
        I understand, continue
      </Button>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: space.md },
  points: { gap: space.sm },
  row: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  icon: { marginTop: 2 },
  flex: { flex: 1, minWidth: 0 },
});
