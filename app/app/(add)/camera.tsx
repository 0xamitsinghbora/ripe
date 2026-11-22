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
import { ArrowLeftIcon, PencilIcon } from "lucide-react-native";

import Button from "@/components/ui/Button";
import Text from "@/components/ui/Text";
import SafeArea from "@/components/ui/SafeArea";
import getColor from "@/lib/ui/getColor";
import logError from "@/lib/utils/logError";

import CameraControls from "@/components/camera/CameraControls";
import PhotoOverlay from "@/components/camera/PhotoOverlay";
import ScaleOverlay from "@/components/camera/ScaleOverlay";
import { getScaleUnit } from "@/lib/db/repositories/settingsRepository";
import useScaleReader from "@/lib/scale/useScaleReader";
import type { ScaleReading } from "@/lib/scale/parseScaleReading";
import { prepareFoodRecognition } from "@/lib/vision/identifyFood";

export default function CameraScreen() {
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();

  const [enableTorch, setEnableTorch] = useState(false);
  const [scaleActive, setScaleActive] = useState(false);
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

  const handleToggleScale = () => {
    if (scaleActive) {
      scaleReader.stop();
      scaleReader.reset();
      setScaleActive(false);
    } else {
      setScaleActive(true);
    }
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
    <View style={styles.container}>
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
          <Button
            size="sm"
            style={styles.roundButton}
            onPress={() => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace("/app" as Href);
              }
            }}
          >
            <ArrowLeftIcon color={getColor("white")} size={22} />
          </Button>

          <Button
            size="sm"
            style={styles.manualButton}
            onPress={() => {
              router.push("/app/(add)/manual-meal");
            }}
          >
            <PencilIcon color={getColor("white")} size={18} />
            <Text size="14" weight="600" color={getColor("white")}>
              Enter manually
            </Text>
          </Button>
        </View>

        {scaleActive ? (
          <ScaleOverlay
            isReady={scaleReader.isReady}
            downloadProgress={scaleReader.downloadProgress}
            isScanning={scaleReader.isScanning}
            state={scaleReader.state}
          />
        ) : (
          <PhotoOverlay />
        )}

        <View style={styles.bottomContainer}>
          <CameraControls
            enableTorch={enableTorch}
            scaleActive={scaleActive}
            onToggleTorch={() => {
              setEnableTorch((prev) => !prev);
            }}
            onToggleScale={handleToggleScale}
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
    backgroundColor: getColor("background"),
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
    zIndex: 10,
  },
  roundButton: {
    aspectRatio: 1,
    backgroundColor: getColor("black", 0.4),
    borderRadius: 999,
  },
  manualButton: {
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 16,
    backgroundColor: getColor("black", 0.4),
    borderRadius: 999,
  },
  bottomContainer: {
    paddingBottom: 50,
  },
});
