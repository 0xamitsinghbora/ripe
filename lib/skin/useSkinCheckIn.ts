import * as ImagePicker from "expo-image-picker";
import { useCallback, useEffect, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import {
  analyzeSkinPhoto,
  deleteSkinCheckIn,
  getSkinCheckIns,
} from "@/lib/api/client";
import { ApiRequestError } from "@/lib/api/errors";
import {
  hasSkinPhotoConsent,
  setSkinPhotoConsent,
} from "@/lib/db/repositories/skinRepository";
import { manipulateImageToJpeg } from "@/lib/image/manipulateImage";
import type {
  SkinCheckInSummary,
  SkinPhotoAnalysisResponse,
  SkinPhotoZone,
} from "@/shared/api";
import type { SkinConcern } from "@/shared/domain";

function userMessageForError(err: unknown): string {
  if (err instanceof ApiRequestError) {
    if (err.code === "offline" || err.code === "timeout") {
      return "You're offline. Your routine and check-offs still work — try again when back online.";
    }
    if (err.code === "rate_limited") {
      return "You've reached today's photo check limit. Try again later or upgrade to Ripe Pro.";
    }
    if (err.code === "unauthorized") {
      return "Sign in to save skin check-ins across devices.";
    }
    return err.message || "Couldn't analyze that photo right now.";
  }
  return "Couldn't analyze that photo right now.";
}

/**
 * Manages one-time consent, guided image capture + compression (`<= 1024 px` JPEG),
 * AI photo observation requests, and the user's server-backed check-in timeline.
 */
export default function useSkinCheckIn(concerns: readonly SkinConcern[]) {
  const [consented, setConsented] = useState<boolean>(() => hasSkinPhotoConsent());
  const [zone, setZone] = useState<SkinPhotoZone>("full_face");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [latest, setLatest] = useState<SkinPhotoAnalysisResponse | null>(null);
  const [history, setHistory] = useState<SkinCheckInSummary[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setIsLoadingHistory(true);
    try {
      const res = await getSkinCheckIns(20);
      setHistory(res.checkIns);
    } catch {
      // Unauthenticated or offline users simply see an empty server timeline.
    } finally {
      setIsLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const acceptConsent = useCallback(() => {
    setSkinPhotoConsent(true);
    setConsented(true);
  }, []);

  const captureAndAnalyze = useCallback(
    async (source: "camera" | "library") => {
      setError(null);
      if (source === "camera") {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          setError("Camera access is needed to take a skin check-in photo.");
          return null;
        }
      }
      const picked =
        source === "camera"
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: "images",
              cameraType: ImagePicker.CameraType.front,
              quality: 0.85,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: "images",
              quality: 0.85,
            });
      const uri = picked.canceled ? undefined : picked.assets.at(0)?.uri;
      if (!uri) return null;

      setIsAnalyzing(true);
      try {
        const compressedUri = await manipulateImageToJpeg(uri, {
          label: "skin-check-in",
          compress: 0.75,
          transform: (base, ctx) => {
            if (base.width <= 1024) return true;
            ctx.resize({ width: 1024 });
            return true;
          },
        });
        const response = await analyzeSkinPhoto({
          photoUri: compressedUri,
          zone,
          currentConcerns: concerns,
        });
        setLatest(response);
        trackEvent("skin_photo_checked", {
          photo_quality: response.photoQuality,
          escalate_to_derm: response.escalateToDerm,
        });
        if (response.checkInId) {
          void loadHistory();
        }
        return response;
      } catch (err) {
        setError(userMessageForError(err));
        return null;
      } finally {
        setIsAnalyzing(false);
      }
    },
    [concerns, loadHistory, zone],
  );

  const removeCheckIn = useCallback(async (id: string) => {
    try {
      await deleteSkinCheckIn(id);
      setHistory((prev) => prev.filter((item) => item.id !== id));
      setLatest((prev) => (prev?.checkInId === id ? null : prev));
      return true;
    } catch (err) {
      setError(userMessageForError(err));
      return false;
    }
  }, []);

  return {
    consented,
    acceptConsent,
    zone,
    setZone,
    isAnalyzing,
    isLoadingHistory,
    latest,
    history,
    error,
    captureAndAnalyze,
    removeCheckIn,
    refreshHistory: loadHistory,
  };
}
