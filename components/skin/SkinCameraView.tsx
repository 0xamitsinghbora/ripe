import { CameraView, type CameraType } from "expo-camera";
import { RefreshCwIcon, XIcon } from "lucide-react-native";
import { useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Text from "@/components/ui/Text";
import getColor from "@/lib/ui/getColor";
import { radius, space } from "@/lib/ui/tokens";
import logError from "@/lib/utils/logError";
import type { SkinPhotoZone } from "@/shared/api";

const ZONE_LABELS: Record<SkinPhotoZone, string> = {
  full_face: "Full face",
  cheeks: "Cheeks",
  forehead: "Forehead",
  chin: "Chin",
  other: "Skin area",
};

type Props = {
  visible: boolean;
  zone: SkinPhotoZone;
  onCapture: (uri: string) => void;
  onClose: () => void;
};

/**
 * Full-screen live `expo-camera` viewfinder with a face/zone framing guide,
 * natural-light tip, camera flip, and shutter button.
 */
export default function SkinCameraView({ visible, zone, onCapture, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const cameraRef = useRef<CameraView>(null);
  const [facing, setFacing] = useState<CameraType>("front");
  const [taking, setTaking] = useState(false);

  const onShutter = async () => {
    if (taking || !cameraRef.current) return;
    setTaking(true);
    try {
      const pic = await cameraRef.current.takePictureAsync({
        quality: 0.85,
      });
      if (pic.uri) {
        onCapture(pic.uri);
      }
    } catch (error) {
      logError("skin camera capture", error);
    } finally {
      setTaking(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <CameraView
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          facing={facing}
          autofocus="on"
        />

        <View style={[styles.topBar, { paddingTop: insets.top + space.md }]}>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close camera"
            style={styles.iconButton}
          >
            <XIcon size={22} color={getColor("white")} />
          </Pressable>
          <View style={styles.zonePill}>
            <Text variant="caption" weight="700" style={styles.overlayText}>
              {ZONE_LABELS[zone]}
            </Text>
          </View>
          <Pressable
            onPress={() => {
              setFacing((prev) => (prev === "front" ? "back" : "front"));
            }}
            accessibilityRole="button"
            accessibilityLabel="Flip camera"
            style={styles.iconButton}
          >
            <RefreshCwIcon size={20} color={getColor("white")} />
          </Pressable>
        </View>

        <View pointerEvents="none" style={styles.guideWrap}>
          <View style={zone === "full_face" ? styles.ovalGuide : styles.zoneGuide} />
          <View style={styles.hintPill}>
            <Text variant="caption" weight="600" style={[styles.overlayText, styles.centered]}>
              Face a window in even daylight · No filters
            </Text>
          </View>
        </View>

        <View style={[styles.bottomBar, { paddingBottom: insets.bottom + space.xl }]}>
          <Pressable
            disabled={taking}
            onPress={() => {
              void onShutter();
            }}
            accessibilityRole="button"
            accessibilityLabel="Take check-in photo"
            style={({ pressed }) => [
              styles.shutterOuter,
              { opacity: taking ? 0.5 : pressed ? 0.85 : 1 },
            ]}
          >
            <View style={styles.shutterInner} />
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: getColor("black"),
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space.lg,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    backgroundColor: getColor("black", 0.45),
    alignItems: "center",
    justifyContent: "center",
  },
  zonePill: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.full,
    backgroundColor: getColor("black", 0.5),
  },
  overlayText: {
    color: getColor("white"),
  },
  centered: {
    textAlign: "center",
  },
  guideWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: space.lg,
    paddingHorizontal: space.xl,
  },
  ovalGuide: {
    width: 240,
    height: 310,
    borderRadius: radius.full,
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: getColor("white", 0.85),
  },
  zoneGuide: {
    width: 240,
    height: 200,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: getColor("white", 0.85),
  },
  hintPill: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.full,
    backgroundColor: getColor("black", 0.55),
  },
  bottomBar: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: space.md,
  },
  shutterOuter: {
    width: 76,
    height: 76,
    borderRadius: radius.full,
    borderWidth: 4,
    borderColor: getColor("white"),
    alignItems: "center",
    justifyContent: "center",
    padding: space.xs,
  },
  shutterInner: {
    flex: 1,
    width: "100%",
    borderRadius: radius.full,
    backgroundColor: getColor("white"),
  },
});
