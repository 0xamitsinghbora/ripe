import { CameraOffIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import ModalHeader from "@/components/ui/ModalHeader";
import SafeArea from "@/components/ui/SafeArea";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  /** The phone will still show its question; otherwise only its settings help. */
  canAsk: boolean;
  onAllow: () => void;
  onType: () => void;
  onUpload: () => void;
  onClose: () => void;
};

/** No camera: how to allow it, and two ways on without it. */
export default function CameraDenied({ canAsk, onAllow, onType, onUpload, onClose }: Props) {
  const { color } = useColors();
  return (
    <SafeArea edges={["top", "left", "right", "bottom"]} style={[styles.screen, { backgroundColor: color("bg") }]}>
      <ModalHeader title="Scan" onClose={onClose} />
      <View style={styles.body}>
        <EmptyState
          icon={CameraOffIcon}
          title="Camera is off for Ripe"
          message="Ripe needs the camera to scan food, barcodes, and labels. You can also pick a photo or type what you ate."
        />
        <View style={styles.actions}>
          <Button size="lg" onPress={onAllow}>
            {canAsk ? "Allow camera" : "Open settings"}
          </Button>
          <Button size="lg" variant="secondary" onPress={onType}>
            Type it instead
          </Button>
          <Button variant="ghost" onPress={onUpload}>
            Choose from gallery
          </Button>
        </View>
      </View>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { flex: 1, justifyContent: "center", gap: space["2xl"] },
  actions: { gap: 10 },
});
