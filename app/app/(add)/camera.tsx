import { useEffect, useRef, useState } from "react";
import { AppState, Linking, StyleSheet, useWindowDimensions, View } from "react-native";
import {
  BarcodeScanningResult,
  CameraView,
  useCameraPermissions,
} from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { XIcon } from "lucide-react-native";

import LightStatusBar from "@/components/ui/LightStatusBar";
import PressableScale from "@/components/ui/PressableScale";
import SafeArea from "@/components/ui/SafeArea";
import ScannerRect from "@/components/ui/ScannerRect";
import Text from "@/components/ui/Text";
import BarcodeEntrySheet from "@/components/camera/BarcodeEntrySheet";
import CameraControls from "@/components/camera/CameraControls";
import CameraDenied from "@/components/camera/CameraDenied";
import CameraModeSwitch, { CAMERA_MODES, type CameraMode } from "@/components/camera/CameraModeSwitch";
import typeInstead from "@/lib/capture/typeInstead";
import { currentSlot } from "@/lib/meal/mealLogged";
import { MEAL_TYPE_OPTIONS, mealTypeLabel } from "@/lib/meal/mealTypes";
import getColor from "@/lib/ui/getColor";
import { haptic } from "@/lib/ui/haptics";
import safeGoBack from "@/lib/ui/safeGoBack";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import logError from "@/lib/utils/logError";

const HINTS: Record<CameraMode, string> = {
  food: "Fit the whole plate in the frame",
  barcode: "Hold steady, it scans by itself",
  label: "Fill the frame with the nutrition table",
  menu: "Fit one page of the menu, flat and in good light",
};

const FRAME = 300;
/** Room for the top row, the hint and the bar under the frame. */
const AROUND_FRAME = 380;

export default function CameraScreen() {
  const router = useRouter();
  const { color } = useColors();
  const window = useWindowDimensions();
  // `barcode`: a pack nobody knows yet, whose label is being read.
  const params = useLocalSearchParams<{ mode?: string; barcode?: string }>();
  // Food logs a meal from the photo; Label checks a pack from its nutrition table.
  const [mode, setMode] = useState<CameraMode>(CAMERA_MODES.find((m) => m === params.mode) ?? "food");
  const [slot, setSlot] = useState(currentSlot);
  const [permission, requestPermission, getPermission] = useCameraPermissions();

  const [enableTorch, setEnableTorch] = useState(false);
  const [isTyping, setIsTyping] = useState(false);

  const cameraRef = useRef<CameraView>(null);
  const isBusyRef = useRef(false);

  // Ask once per visit, as soon as the first status is known. After a denial the
  // fallback screen stays up until the user taps "Allow camera".
  const askedRef = useRef(false);
  useEffect(() => {
    if (!permission || askedRef.current) return;
    askedRef.current = true;
    if (!permission.granted && permission.canAskAgain) {
      requestPermission().catch((error: unknown) => {
        logError("Error requesting camera permission", error);
      });
    }
  }, [permission, requestPermission]);

  // Coming back from the phone's settings with the camera now allowed.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") void getPermission();
    });
    return () => { sub.remove(); };
  }, [getPermission]);

  /** A food photo goes to meal analysis, a label photo to the product check, a menu to its best picks. */
  const openPhoto = (uri: string, source: "camera" | "library") => {
    if (mode === "label") {
      router.replace({ pathname: "/app/(add)/product", params: { photoUri: uri, barcode: params.barcode, slot } });
    } else if (mode === "menu") {
      router.replace({ pathname: "/app/(add)/menu", params: { photoUri: uri, slot } });
    } else {
      router.replace({ pathname: "/app/(meal)/meal", params: { photoUri: uri, source, slot } });
    }
  };

  const takePhoto = async () => {
    if (!cameraRef.current || isBusyRef.current) return;

    isBusyRef.current = true;

    try {
      const photo = await cameraRef.current.takePictureAsync();
      if (photo.uri) openPhoto(photo.uri, "camera");
    } catch (error) {
      logError("Error taking photo", error);
    } finally {
      isBusyRef.current = false;
    }
  };

  const handleUpload = async () => {
    if (isBusyRef.current) return;

    isBusyRef.current = true;

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: "images",
        allowsMultipleSelection: false,
      });

      if (result.canceled || !result.assets.length) return;

      const asset = result.assets.at(0);
      if (!asset?.uri) return;

      openPhoto(asset.uri, "library");
    } catch (error) {
      logError("Error picking photo", error);
    } finally {
      isBusyRef.current = false;
    }
  };

  /** Live barcode detection: check the packaged product before logging it. */
  const openBarcode = (data: string) => {
    if (isBusyRef.current) return;
    isBusyRef.current = true;

    try {
      router.replace({ pathname: "/app/(add)/product", params: { barcode: data, slot } });
    } catch (error) {
      logError("Error scanning barcode", error);
    } finally {
      setTimeout(() => {
        isBusyRef.current = false;
      }, 1000);
    }
  };

  const close = () => {
    safeGoBack(router);
  };

  // Still asking: a plain black screen, as the camera would show.
  if (!permission) {
    return <View style={[styles.container, { backgroundColor: color("black") }]} />;
  }

  if (!permission.granted) {
    return (
      <CameraDenied
        canAsk={permission.canAskAgain}
        onAllow={() => {
          if (permission.canAskAgain) {
            requestPermission().catch((error: unknown) => {
              logError("Error requesting camera permission", error);
            });
          } else {
            void Linking.openSettings();
          }
        }}
        onType={() => {
          typeInstead(router);
        }}
        onSay={() => {
          typeInstead(router, "say");
        }}
        onUpload={() => void handleUpload()}
        onClose={close}
      />
    );
  }

  const white = getColor("white", undefined, "dark");
  const ink = getColor("black", undefined, "dark");
  const frameWidth = Math.min(FRAME, window.width - 60, window.height - AROUND_FRAME);
  const frameHeight = mode === "barcode" ? frameWidth * 0.6 : frameWidth;

  const nextSlot = () => {
    const index = MEAL_TYPE_OPTIONS.findIndex((option) => option.value === slot);
    haptic.selection();
    setSlot(MEAL_TYPE_OPTIONS[(index + 1) % MEAL_TYPE_OPTIONS.length].value);
  };

  return (
    <View style={[styles.container, { backgroundColor: ink }]}>
      <LightStatusBar />
      <View style={styles.preview}>
        <CameraView
          style={StyleSheet.absoluteFill}
          ref={cameraRef}
          facing="back"
          enableTorch={enableTorch}
          // Live in every mode: a pack in view is recognised without switching.
          onBarcodeScanned={({ data }: BarcodeScanningResult) => {
            if (!isTyping) openBarcode(data);
          }}
          barcodeScannerSettings={{
            barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e"],
          }}
        />
        <SafeArea edges={["top", "left", "right"]} style={styles.overlay}>
          <View style={styles.topBar}>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Close camera"
              style={[styles.round, { backgroundColor: getColor("white", 0.9, "dark") }]}
              onPress={close}
            >
              <XIcon color={ink} size={18} strokeWidth={2.4} />
            </PressableScale>
            <PressableScale
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={`Log to ${mealTypeLabel(slot)}. Change`}
              style={[styles.pill, { backgroundColor: getColor("white", 0.9, "dark") }]}
              onPress={nextSlot}
            >
              <Text variant="caption" weight="700" color={ink}>
                {mealTypeLabel(slot)}
              </Text>
            </PressableScale>
            <View style={styles.round} />
          </View>
          <View pointerEvents="none" style={styles.center}>
            <View style={{ width: frameWidth, height: frameHeight }}>
              <ScannerRect borderWidth={4} size={40} />
            </View>
          </View>
          <View pointerEvents="none" style={[styles.pill, styles.hint, { backgroundColor: getColor("black", 0.45, "dark") }]}>
            <Text variant="caption" weight="600" color={white} style={styles.hintText}>
              {HINTS[mode]}
            </Text>
          </View>
        </SafeArea>
      </View>

      <SafeArea edges={["bottom"]} style={[styles.bar, { backgroundColor: getColor("surface", undefined, "dark") }]}>
        <CameraModeSwitch mode={mode} onChange={setMode} />
        <CameraControls
          enableTorch={enableTorch}
          onToggleTorch={() => {
            setEnableTorch((prev) => !prev);
          }}
          onTakePhoto={mode === "barcode" ? undefined : () => void takePhoto()}
          onTypeNumber={
            mode === "barcode"
              ? () => {
                  setIsTyping(true);
                }
              : undefined
          }
          onUpload={() => void handleUpload()}
        />
      </SafeArea>
      <BarcodeEntrySheet
        visible={isTyping}
        onClose={() => {
          setIsTyping(false);
        }}
        onSubmit={openBarcode}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  preview: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "transparent" },
  topBar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  round: { width: minTouch, height: minTouch, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
  pill: { minHeight: 36, paddingHorizontal: space.lg, borderRadius: radius.full, justifyContent: "center" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  hint: { alignSelf: "center", marginBottom: space.lg },
  hintText: { textAlign: "center" },
  bar: { flex: 0, paddingTop: space.md, gap: space.md },
});

// A crash on this screen shows a retry instead of taking the app down.
export { default as ErrorBoundary } from "@/components/errors/ScreenErrorBoundary";
