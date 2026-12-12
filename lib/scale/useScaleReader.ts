import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CameraView } from "expo-camera";
import { initExecutorch, OCR_ENGLISH, useOCR, type OCRDetection } from "react-native-executorch";
import { ExpoResourceFetcher } from "react-native-executorch-expo-resource-fetcher";

import logError from "../utils/logError";
import cropDisplayRegion from "./cropDisplayRegion";
import parseScaleReading, { type ScaleReading } from "./parseScaleReading";
import createReadingStabilizer, { type StabilizerState } from "./stabilizer";
import type { ScaleUnit } from "./units";

// Only the scale reader / label reader uses on-device OCR, so initialize lazily here
// rather than during app startup.
initExecutorch({ resourceFetcher: ExpoResourceFetcher });

/**
 * Reads a weight off a kitchen-scale display using on-device OCR.
 *
 * expo-camera has no frame-processor API, so instead of ExecuTorch's
 * `runOnFrame` worklet (which needs VisionCamera) this polls
 * `takePictureAsync`. That caps throughput at roughly one to three reads per
 * second — fine here, because the useful signal is a value holding steady, not
 * a high frame rate.
 */

type Params = {
  cameraRef: React.RefObject<CameraView | null>;
  /** Unit the scale is set to, used when the display's own glyph is unreadable. */
  unit: ScaleUnit;
  /** Skips model download/load until the scale mode is actually opened. */
  preventLoad?: boolean;
  /** Consecutive agreeing frames required before a reading is accepted. */
  requiredMatches?: number;
  /** Called once a reading holds steady. */
  onStable?: (reading: ScaleReading) => void;
};

/** Ignore detections the recognizer itself has little confidence in. */
const MIN_DETECTION_SCORE = 0.1;

/** Pause between capture attempts, keeping the UI responsive. */
const CAPTURE_INTERVAL_MS = 120;

function detectionsToText(detections: OCRDetection[]): string {
  return detections
    .filter((detection) => detection.score >= MIN_DETECTION_SCORE)
    .slice()
    // Left-to-right, so a split "1" "43" reads as "1 43" not "43 1".
    .sort((a, b) => a.bbox.x1 - b.bbox.x1)
    .map((detection) => detection.text)
    .join(" ");
}

export default function useScaleReader({
  cameraRef,
  unit,
  preventLoad = false,
  requiredMatches = 3,
  onStable,
}: Params) {
  const ocr = useOCR({ model: OCR_ENGLISH, preventLoad });

  const [isScanning, setIsScanning] = useState(false);
  const [state, setState] = useState<StabilizerState>({
    isStable: false,
    reading: null,
    streak: 0,
    required: requiredMatches,
  });
  /** Last raw OCR text, surfaced so the display can be debugged on real scales. */
  const [lastText, setLastText] = useState<string | null>(null);

  const stabilizer = useMemo(
    () => createReadingStabilizer({ requiredMatches }),
    [requiredMatches]
  );

  const scanningRef = useRef(false);
  const mountedRef = useRef(true);
  const onStableRef = useRef(onStable);
  const unitRef = useRef(unit);

  onStableRef.current = onStable;
  unitRef.current = unit;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      scanningRef.current = false;
    };
  }, []);

  /** Captures one frame and returns its parsed reading, or null. */
  const readOnce = useCallback(async (): Promise<ScaleReading | null> => {
    const camera = cameraRef.current;
    if (!camera) return null;

    const photo = await camera.takePictureAsync({
      quality: 1,
      // The frame goes straight to OCR, so skip the orientation/EXIF work.
      skipProcessing: true,
      shutterSound: false,
    });
    if (!photo.uri) return null;

    const cropped = await cropDisplayRegion({ uri: photo.uri });
    const detections = await ocr.forward(cropped);
    const text = detectionsToText(detections);

    if (mountedRef.current) setLastText(text);

    return parseScaleReading(text, unitRef.current);
  }, [cameraRef, ocr]);

  const stop = useCallback(() => {
    scanningRef.current = false;
    setIsScanning(false);
  }, []);

  const reset = useCallback(() => {
    stabilizer.reset();
    setState(stabilizer.peek());
    setLastText(null);
  }, [stabilizer]);

  const start = useCallback(() => {
    if (scanningRef.current || !ocr.isReady) return;

    scanningRef.current = true;
    setIsScanning(true);
    stabilizer.reset();

    // Read through a function so the loop re-checks the refs each pass instead
    // of reusing a value narrowed at the top of the closure.
    const shouldContinue = () => scanningRef.current && mountedRef.current;

    void (async () => {
      while (shouldContinue()) {
        let reading: ScaleReading | null = null;
        try {
          reading = await readOnce();
        } catch (error) {
          logError("Scale read failed", error);
        }

        if (!shouldContinue()) break;

        const next = stabilizer.push(reading);
        setState(next);

        if (next.isStable && next.reading) {
          scanningRef.current = false;
          setIsScanning(false);
          onStableRef.current?.(next.reading);
          break;
        }

        await new Promise((resolve) =>
          setTimeout(resolve, CAPTURE_INTERVAL_MS)
        );
      }
    })();
  }, [ocr.isReady, readOnce, stabilizer]);

  /** Runs the same OCR model on any photo; the camera's label mode reads nutrition tables with it (ISS-039). */
  const readText = useCallback((uri: string) => ocr.forward(uri), [ocr]);

  return {
    readText,
    /** Both OCR models are downloaded and loaded. */
    isReady: ocr.isReady,
    /** Model download progress, 0 to 1, for first launch. */
    downloadProgress: ocr.downloadProgress,
    error: ocr.error,
    isScanning,
    state,
    lastText,
    start,
    stop,
    reset,
  };
}
