import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, StyleSheet, View } from "react-native";
import {
  BarcodeScanningResult,
  CameraView,
  useCameraPermissions,
} from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import * as Haptics from "expo-haptics";
import { Href, useRouter } from "expo-router";
import { CameraOffIcon, PencilLineIcon, XIcon } from "lucide-react-native";

import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import SafeArea from "@/components/ui/SafeArea";
import useColors from "@/lib/ui/useColors";
import { radius, space } from "@/lib/ui/tokens";
import logError from "@/lib/utils/logError";

import CameraControls, { type CameraMode } from "@/components/camera/CameraControls";
import BarcodeEntry from "@/components/camera/BarcodeEntry";
import PhotoOverlay from "@/components/camera/PhotoOverlay";
import ScaleOverlay from "@/components/camera/ScaleOverlay";
import { getScaleUnit } from "@/lib/db/repositories/settingsRepository";
import useScaleReader from "@/lib/scale/useScaleReader";
import type { ScaleReading } from "@/lib/scale/parseScaleReading";
import { useTranslation } from "@/lib/i18n";
import { usePauseSessionReplay } from "@/lib/analytics";
import { Toast } from "@/components/ui/Toast";
import { readNutritionLabel } from "@/lib/nutrition/readNutritionLabel";
import { logNutritionLabel } from "@/lib/meal/analyzeMeal";

export default function CameraScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { color } = useColors();
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  // A live camera feed can show the user's home or face: keep it out of replays.
  usePauseSessionReplay();

  const [enableTorch, setEnableTorch] = useState(false);
  const [mode, setMode] = useState<CameraMode>("food");
  const scaleActive = mode === "scale";
  const labelActive = mode === "label";
  const [readingLabel, setReadingLabel] = useState(false);
  const [scaleUnit] = useState(getScaleUnit);

  const cameraRef = useRef<CameraView>(null);
  const isBusyRef = useRef(false);

  const handleStableReading = useCallback((_reading: ScaleReading) => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, []);

  const scaleReader = useScaleReader({
    cameraRef,
    unit: scaleUnit,
    // The same on-device OCR model reads scale displays and nutrition labels.
    preventLoad: !scaleActive && !labelActive,
    onStable: handleStableReading,
  });

  // Ask once per visit, as soon as the first status is known. After a denial the
  // fallback screen stays up until the user taps "Allow camera" (ISS-036).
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


  /** Label mode: read the printed nutrition table on the device and log it (ISS-039). */
  const readLabel = async (uri: string) => {
    setReadingLabel(true);
    try {
      const label = await readNutritionLabel(uri, scaleReader.readText);
      if (!label) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        Toast.show({ text: t("camera.labelUnreadable"), variant: "error" });
        return;
      }
      const mealId = logNutritionLabel(label);
      router.replace({ pathname: "/app/(meal)/meal", params: { mealId } });
    } finally {
      setReadingLabel(false);
    }
  };

  const takePhoto = async () => {
    if (!cameraRef.current || isBusyRef.current) return;

    isBusyRef.current = true;

    try {
      const photo = await cameraRef.current.takePictureAsync(labelActive ? { quality: 1, shutterSound: false } : undefined);
      if (photo.uri && labelActive) {
        await readLabel(photo.uri);
      } else if (photo.uri) {
        router.replace({
          pathname: "/app/(meal)/meal",
          params: { photoUri: photo.uri, source: "camera" },
        });
      }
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

      if (labelActive) {
        await readLabel(asset.uri);
        return;
      }

      router.replace({
        pathname: "/app/(meal)/meal",
        params: { photoUri: asset.uri, source: "library" },
      });
    } catch (error) {
      logError("Error picking photo", error);
    } finally {
      isBusyRef.current = false;
    }
  };

  /** A scanned or typed barcode (ISS-034): look the product up. */
  const openBarcode = (data: string) => {
    if (isBusyRef.current) return;
    isBusyRef.current = true;

    try {
      router.replace({
        pathname: "/app/(meal)/meal",
        params: { barcode: data, source: "camera" },
      });
    } catch (error) {
      logError("Error scanning barcode", error);
    } finally {
      setTimeout(() => {
        isBusyRef.current = false;
      }, 1000);
    }
  };

  const handleModeChange = (next: CameraMode) => {
    if (scaleActive && next !== "scale") {
      scaleReader.stop();
      scaleReader.reset();
    }
    setMode(next);
  };

  const handleToggleScaleScan = () => {
    if (scaleReader.isScanning) {
      scaleReader.stop();
      return;
    }
    scaleReader.reset();
    scaleReader.start();
  };

  /** The label reader's state, while it isn't simply waiting for a photo. */
  const labelHint = (): string | undefined => {
    if (readingLabel) return t("camera.labelReading");
    if (scaleReader.isReady) return undefined;
    const percent = Math.round(scaleReader.downloadProgress * 100);
    return percent > 0 && percent < 100 ? t("scaleReader.preparingPct", { percent }) : t("scaleReader.preparing");
  };

  const close = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/app" as Href);
    }
  };

  // Still asking: a plain black screen, as the camera would show.
  if (!permission) {
    return <View style={[styles.container, { backgroundColor: color("black") }]} />;
  }

  // Denied: say why, and offer ways to log without the camera (ISS-036).
  if (!permission.granted) {
    return (
      <SafeArea edges={["top", "left", "right", "bottom"]} style={[styles.container, { backgroundColor: color("bg") }]}>
        <View style={styles.topBar}>
          <PressableScale
            accessibilityLabel={t("camera.close")}
            accessibilityRole="button"
            style={[styles.roundButton, { backgroundColor: color("fill") }]}
            onPress={close}
          >
            <XIcon color={color("text")} size={22} />
          </PressableScale>
        </View>
        <View style={styles.denied}>
          <EmptyState
            icon={CameraOffIcon}
            title={t("camera.permissionTitle")}
            message={t("camera.permissionMessage")}
            actionLabel={permission.canAskAgain ? t("camera.allowCamera") : t("camera.openSettings")}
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
          <View style={styles.deniedActions}>
            <Button variant="secondary" onPress={() => void handleUpload()}>
              {t("camera.chooseFromGallery")}
            </Button>
            <Button
              variant="secondary"
              onPress={() => {
                router.replace("/app/(add)/manual-meal");
              }}
            >
              {t("camera.describeInstead")}
            </Button>
          </View>
        </View>
      </SafeArea>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: color("black") }]}>
      <CameraView
        style={styles.camera}
        ref={cameraRef}
        facing="back"
        enableTorch={enableTorch}
        onBarcodeScanned={({ data }: BarcodeScanningResult) => {
          openBarcode(data);
        }}
        barcodeScannerSettings={{
          barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e"],
        }}
      />

      <SafeArea edges={["top", "left", "right"]} style={styles.safeArea}>
        <View style={styles.topBar}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={t("camera.close")}
            style={[styles.roundButton, { backgroundColor: color("black", 0.45) }]}
            onPress={close}
          >
            <XIcon color={color("white")} size={22} />
          </PressableScale>

          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={t("camera.describeInstead")}
            style={[styles.manualButton, { backgroundColor: color("black", 0.45) }]}
            onPress={() => {
              router.push("/app/(add)/manual-meal");
            }}
          >
            <PencilLineIcon color={color("white")} size={16} />
            <Text variant="subhead" color={color("white")} style={styles.manualText}>
              {t("camera.describeInstead")}
            </Text>
          </PressableScale>
        </View>

        {mode === "barcode" ? (
          <BarcodeEntry
            onSubmit={(barcode) => {
              openBarcode(barcode);
            }}
          />
        ) : null}

        {scaleActive ? (
          <ScaleOverlay
            isReady={scaleReader.isReady}
            downloadProgress={scaleReader.downloadProgress}
            isScanning={scaleReader.isScanning}
            state={scaleReader.state}
          />
        ) : (
          <PhotoOverlay
            variant={mode === "barcode" ? "barcode" : labelActive ? "label" : "food"}
            hint={labelActive ? labelHint() : undefined}
          />
        )}

        <View style={styles.bottomContainer}>
          <CameraControls
            mode={mode}
            onModeChange={handleModeChange}
            enableTorch={enableTorch}
            onToggleTorch={() => {
              setEnableTorch((prev) => !prev);
            }}
            onTakePhoto={() => void takePhoto()}
            onUpload={() => void handleUpload()}
            onToggleScaleScan={handleToggleScaleScan}
            isScanningScale={scaleReader.isScanning}
            scaleDisabled={!scaleReader.isReady}
            labelDisabled={!scaleReader.isReady || readingLabel}
          />
        </View>
      </SafeArea>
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
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  manualButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    height: 44,
    paddingHorizontal: space.lg,
    borderRadius: radius.full,
  },
  manualText: {
    fontWeight: "600",
  },
  bottomContainer: {
    paddingBottom: space["2xl"],
  },
  denied: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: space.xl,
    gap: space.xl,
  },
  deniedActions: {
    gap: space.md,
  },
});

// A crash on this screen shows a retry instead of taking the app down.
export { default as ErrorBoundary } from "@/components/errors/ScreenErrorBoundary";
