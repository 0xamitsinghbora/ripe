import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  BarcodeScanningResult,
  CameraView,
  useCameraPermissions,
} from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import * as Haptics from "expo-haptics";
import { Href, useRouter } from "expo-router";
import { PencilLineIcon, XIcon } from "lucide-react-native";

import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import SafeArea from "@/components/ui/SafeArea";
import useColors from "@/lib/ui/useColors";
import { radius, space } from "@/lib/ui/tokens";
import logError from "@/lib/utils/logError";

import CameraControls, { type CameraMode } from "@/components/camera/CameraControls";
import PhotoOverlay from "@/components/camera/PhotoOverlay";
import ScaleOverlay from "@/components/camera/ScaleOverlay";
import { getScaleUnit } from "@/lib/db/repositories/settingsRepository";
import useScaleReader from "@/lib/scale/useScaleReader";
import type { ScaleReading } from "@/lib/scale/parseScaleReading";
import { prepareFoodRecognition } from "@/lib/vision/identifyFood";
import { useTranslation } from "@/lib/i18n";

export default function CameraScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { color } = useColors();
  const [permission, requestPermission] = useCameraPermissions();

  const [enableTorch, setEnableTorch] = useState(false);
  const [mode, setMode] = useState<CameraMode>("food");
  const scaleActive = mode === "scale";
  const [scaleUnit] = useState(getScaleUnit);

  const cameraRef = useRef<CameraView>(null);
  const isBusyRef = useRef(false);

  const handleStableReading = useCallback((_reading: ScaleReading) => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, []);

  const scaleReader = useScaleReader({
    cameraRef,
    unit: scaleUnit,
    preventLoad: !scaleActive,
    onStable: handleStableReading,
  });

  useEffect(() => {
    if (!permission?.granted) {
      requestPermission().catch((error: unknown) => {
        logError("Error requesting camera permission", error);
      });
    }
  }, [permission?.granted, requestPermission]);

  useEffect(() => {
    prepareFoodRecognition().catch((error: unknown) => {
      logError("Food recognition warm-up failed", error);
    });
  }, []);

  const takePhoto = async () => {
    if (!cameraRef.current || isBusyRef.current) return;

    isBusyRef.current = true;

    try {
      const photo = await cameraRef.current.takePictureAsync();
      if (photo.uri) {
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

  const handleBarcodeScanned = ({ data }: BarcodeScanningResult) => {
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

  if (!permission?.granted) {
    return null;
  }

  return (
    <View style={[styles.container, { backgroundColor: color("black") }]}>
      <CameraView
        style={styles.camera}
        ref={cameraRef}
        facing="back"
        enableTorch={enableTorch}
        onBarcodeScanned={(data) => {
          if (!isBusyRef.current) {
            handleBarcodeScanned(data);
          }
        }}
        barcodeScannerSettings={{
          barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e"],
        }}
      />

      <SafeArea edges={["top", "left", "right"]} style={styles.safeArea}>
        <View style={styles.topBar}>
          <PressableScale
            accessibilityLabel={t("camera.close")}
            style={[styles.roundButton, { backgroundColor: color("black", 0.45) }]}
            onPress={() => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace("/app" as Href);
              }
            }}
          >
            <XIcon color={color("white")} size={22} />
          </PressableScale>

          <PressableScale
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

        {scaleActive ? (
          <ScaleOverlay
            isReady={scaleReader.isReady}
            downloadProgress={scaleReader.downloadProgress}
            isScanning={scaleReader.isScanning}
            state={scaleReader.state}
          />
        ) : (
          <PhotoOverlay variant={mode === "barcode" ? "barcode" : "food"} />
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
});
