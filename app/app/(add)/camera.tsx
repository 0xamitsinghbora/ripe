import { useEffect, useRef, useState } from "react";
import { AppState, Linking, StyleSheet, View } from "react-native";
import {
  BarcodeScanningResult,
  CameraView,
  useCameraPermissions,
} from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { CameraOffIcon, PencilLineIcon, XIcon } from "lucide-react-native";

import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import PressableScale from "@/components/ui/PressableScale";
import SafeArea from "@/components/ui/SafeArea";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import CameraControls from "@/components/camera/CameraControls";
import CameraModeSwitch, { type CameraMode } from "@/components/camera/CameraModeSwitch";
import DescribeMealSheet from "@/components/camera/DescribeMealSheet";
import getColor from "@/lib/ui/getColor";
import safeGoBack from "@/lib/ui/safeGoBack";
import { continuousCurve, minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import logError from "@/lib/utils/logError";

export default function CameraScreen() {
  const router = useRouter();
  const { color } = useColors();
  const params = useLocalSearchParams<{ mode?: string }>();
  // Food logs a meal from the photo; Label checks a pack from its nutrition table.
  const [mode, setMode] = useState<CameraMode>(params.mode === "label" ? "label" : "food");
  const [permission, requestPermission, getPermission] = useCameraPermissions();

  const [enableTorch, setEnableTorch] = useState(false);
  const [describeOpen, setDescribeOpen] = useState(false);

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

  /** A food photo goes to meal analysis; a label photo to the product check. */
  const openPhoto = (uri: string, source: "camera" | "library") => {
    if (mode === "label") {
      router.replace({ pathname: "/app/(add)/product", params: { photoUri: uri } });
    } else {
      router.replace({ pathname: "/app/(meal)/meal", params: { photoUri: uri, source } });
    }
  };

  const takePhoto = async () => {
    if (!cameraRef.current || isBusyRef.current || describeOpen) return;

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
    if (isBusyRef.current || describeOpen) return;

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
    if (isBusyRef.current || describeOpen) return;
    isBusyRef.current = true;

    try {
      router.replace({ pathname: "/app/(add)/product", params: { barcode: data } });
    } catch (error) {
      logError("Error scanning barcode", error);
    } finally {
      setTimeout(() => {
        isBusyRef.current = false;
      }, 1000);
    }
  };

  const handleDescribedMeal = (mealId: string) => {
    router.replace({ pathname: "/app/(meal)/meal", params: { mealId } });
  };

  const close = () => {
    safeGoBack(router);
  };

  // Still asking: a plain black screen, as the camera would show.
  if (!permission) {
    return <View style={[styles.container, { backgroundColor: color("black") }]} />;
  }

  // Denied: say why, and offer gallery upload or describe sheet.
  if (!permission.granted) {
    return (
      <SafeArea edges={["top", "left", "right", "bottom"]} style={[styles.container, { backgroundColor: color("bg") }]}>
        <View style={styles.topBar}>
          <PressableScale
            accessibilityLabel="Close camera"
            accessibilityRole="button"
            style={[
              styles.roundButton,
              { backgroundColor: color("surface"), borderColor: color("border") },
            ]}
            onPress={close}
          >
            <XIcon color={color("text")} size={22} />
          </PressableScale>
          <PressableScale
            accessibilityLabel="Describe food"
            accessibilityRole="button"
            style={[
              styles.roundButton,
              { backgroundColor: color("surface"), borderColor: color("border") },
            ]}
            onPress={() => {
              setDescribeOpen(true);
            }}
          >
            <PencilLineIcon color={color("text")} size={20} />
          </PressableScale>
        </View>
        <View style={styles.denied}>
          <Surface tone="raised" padding="lg">
            <EmptyState
              icon={CameraOffIcon}
              title="Camera is off for Ripe"
              message="Ripe needs the camera to scan food, barcodes, and labels. You can also upload a photo or describe your meal."
              actionLabel={permission.canAskAgain ? "Allow camera" : "Open settings"}
              onAction={() => {
                if (permission.canAskAgain) {
                  requestPermission().catch((error: unknown) => {
                    logError("Error requesting camera permission", error);
                  });
                } else {
                  void Linking.openSettings();
                }
              }}
            />
          </Surface>
          <View style={styles.deniedActions}>
            <Button variant="secondary" onPress={() => void handleUpload()}>
              Choose from gallery
            </Button>
            <Button
              variant="secondary"
              onPress={() => {
                setDescribeOpen(true);
              }}
            >
              Describe food
            </Button>
          </View>
        </View>
        <DescribeMealSheet
          visible={describeOpen}
          onClose={() => {
            setDescribeOpen(false);
          }}
          onLogged={handleDescribedMeal}
        />
      </SafeArea>
    );
  }

  const overlaySurface = getColor("surface", 0.82, "dark");
  const overlayBorder = getColor("white", 0.18, "dark");
  const overlayForeground = getColor("text", undefined, "dark");

  return (
    <View style={[styles.container, { backgroundColor: color("black") }]}>
      <CameraView
        style={styles.camera}
        ref={cameraRef}
        facing="back"
        enableTorch={enableTorch}
        onBarcodeScanned={
          describeOpen
            ? undefined
            : ({ data }: BarcodeScanningResult) => {
                openBarcode(data);
              }
        }
        barcodeScannerSettings={{
          barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e"],
        }}
      />

      <SafeArea edges={["top", "left", "right", "bottom"]} style={styles.safeArea}>
        <View style={styles.topBar}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Close camera"
            style={[
              styles.roundButton,
              { backgroundColor: overlaySurface, borderColor: overlayBorder },
            ]}
            onPress={close}
          >
            <XIcon color={overlayForeground} size={22} />
          </PressableScale>

          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Describe food"
            style={[
              styles.roundButton,
              { backgroundColor: overlaySurface, borderColor: overlayBorder },
            ]}
            onPress={() => {
              setDescribeOpen(true);
            }}
          >
            <PencilLineIcon color={overlayForeground} size={20} />
          </PressableScale>
        </View>

        <View style={styles.spacer} />

        {mode === "label" ? (
          <View
            style={[
              styles.hintPill,
              {
                backgroundColor: getColor("bg", 0.84, "dark"),
                borderColor: overlayBorder,
              },
            ]}
          >
            <Text
              variant="subhead"
              weight="600"
              color={overlayForeground}
              style={styles.hint}
            >
              Fill the frame with the nutrition table, or scan the barcode
            </Text>
          </View>
        ) : null}

        <View style={styles.bottomContainer}>
          <CameraModeSwitch mode={mode} onChange={setMode} />
          <CameraControls
            enableTorch={enableTorch}
            onToggleTorch={() => {
              setEnableTorch((prev) => !prev);
            }}
            onTakePhoto={() => void takePhoto()}
            onUpload={() => void handleUpload()}
          />
        </View>
      </SafeArea>

      <DescribeMealSheet
        visible={describeOpen}
        onClose={() => {
          setDescribeOpen(false);
        }}
        onLogged={handleDescribedMeal}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  camera: {
    flex: 1,
  },
  safeArea: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "transparent",
  },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    zIndex: 10,
  },
  roundButton: {
    width: minTouch,
    height: minTouch,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    ...continuousCurve,
  },
  spacer: {
    flex: 1,
  },
  bottomContainer: {
    paddingBottom: space["3xl"],
    gap: space["2xl"],
  },
  hintPill: {
    alignSelf: "center",
    marginHorizontal: space["2xl"],
    marginBottom: space.lg,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    ...continuousCurve,
  },
  hint: {
    textAlign: "center",
  },
  denied: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: space.lg,
    gap: space["2xl"],
  },
  deniedActions: {
    gap: space.md,
  },
});

// A crash on this screen shows a retry instead of taking the app down.
export { default as ErrorBoundary } from "@/components/errors/ScreenErrorBoundary";
