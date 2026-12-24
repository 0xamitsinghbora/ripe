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
  clearSkinPendingDeletes,
  EMPTY_LOCAL_TIMELINE,
  getSkinLocalTimeline,
  getSkinPendingDeletes,
  queueSkinPendingDeletes,
  removeSkinLocalTimeline,
  SKIN_LOCAL_TIMELINE_KEY,
  upsertSkinLocalTimeline,
  type SkinLocalTimelineEntry,
} from "@/lib/db/repositories/skinRepository";
import {
  localTimelineUriMap,
  offlineCheckInsFromLocalTimeline,
} from "@/lib/db/repositories/skinTimeline";
import { manipulateImageToJpeg } from "@/lib/image/manipulateImage";
import { checkLocalPhotoQuality } from "@/lib/skin/checkLocalPhotoQuality";
import type { LocalPhotoQualityResult } from "@/lib/skin/photoQuality";
import { useStoredJson } from "@/lib/storage/mmkv";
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

export type SkinQualityWarning = {
  compressedUri: string;
  quality: LocalPhotoQualityResult;
};

/**
 * Manages guided image capture + compression (`<= 1024 px` JPEG),
 * pre-upload local brightness/blur gating, AI photo observation requests,
 * and the user's server-backed check-in timeline (with offline delete queue).
 */
export default function useSkinCheckIn(
  concerns: readonly SkinConcern[],
  options?: { onRedFlagEscalation?: () => void },
) {
  const onRedFlagEscalation = options?.onRedFlagEscalation;
  const [zone, setZone] = useState<SkinPhotoZone>("full_face");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [latest, setLatest] = useState<SkinPhotoAnalysisResponse | null>(null);
  const [qualityWarning, setQualityWarning] = useState<SkinQualityWarning | null>(null);
  const [history, setHistory] = useState<SkinCheckInSummary[]>([]);
  const [isOfflineHistory, setIsOfflineHistory] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localTimeline] = useStoredJson<SkinLocalTimelineEntry[]>(
    SKIN_LOCAL_TIMELINE_KEY,
    EMPTY_LOCAL_TIMELINE,
  );
  const localUriByCheckInId = localTimelineUriMap(localTimeline);

  const loadHistory = useCallback(async () => {
    setIsLoadingHistory(true);
    try {
      const pending = getSkinPendingDeletes();
      const res = await getSkinCheckIns(20);
      if (pending.length > 0) {
        const outcomes = await Promise.allSettled(pending.map((id) => deleteSkinCheckIn(id)));
        const resolved: string[] = [];
        outcomes.forEach((outcome, index) => {
          const id = pending[index];
          if (!id) return;
          if (outcome.status === "fulfilled") {
            resolved.push(id);
          } else if (
            outcome.reason instanceof ApiRequestError &&
            outcome.reason.code === "not_found"
          ) {
            resolved.push(id);
          }
        });
        if (resolved.length > 0) clearSkinPendingDeletes(resolved);
      }
      const stillPending = new Set(getSkinPendingDeletes());
      setHistory(
        stillPending.size > 0
          ? res.checkIns.filter((item) => !stillPending.has(item.id))
          : res.checkIns,
      );
      setIsOfflineHistory(false);
    } catch {
      // Unauthenticated or offline users fall back to cached on-device check-ins.
      setHistory(offlineCheckInsFromLocalTimeline(getSkinLocalTimeline()));
      setIsOfflineHistory(true);
    } finally {
      setIsLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const uploadCompressedUri = useCallback(
    async (compressedUri: string) => {
      setIsAnalyzing(true);
      setError(null);
      try {
        const response = await analyzeSkinPhoto({
          photoUri: compressedUri,
          zone,
          currentConcerns: concerns,
        });
        setLatest(response);
        setQualityWarning(null);
        trackEvent("skin_photo_checked", {
          photo_quality: response.photoQuality,
          escalate_to_derm: response.escalateToDerm,
        });
        if (response.escalateToDerm) {
          onRedFlagEscalation?.();
        }
        if (response.checkInId) {
          upsertSkinLocalTimeline({
            checkInId: response.checkInId,
            localUri: compressedUri,
            zone,
            createdAt: new Date().toISOString(),
            summary: response.summary,
            ...(response.observations ? { observations: response.observations } : {}),
          });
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
    [concerns, loadHistory, onRedFlagEscalation, zone],
  );

  const analyzeCapturedUri = useCallback(
    async (rawUri: string, options?: { skipQualityGate?: boolean }) => {
      setError(null);
      setQualityWarning(null);
      setIsAnalyzing(true);
      try {
        const compressedUri = await manipulateImageToJpeg(rawUri, {
          label: "skin-check-in",
          compress: 0.75,
          transform: (base, ctx) => {
            if (base.width <= 1024) return true;
            ctx.resize({ width: 1024 });
            return true;
          },
        });
        if (!options?.skipQualityGate) {
          const quality = await checkLocalPhotoQuality(compressedUri);
          if (quality.status !== "ok") {
            setQualityWarning({ compressedUri, quality });
            return null;
          }
        }
        return await uploadCompressedUri(compressedUri);
      } catch (err) {
        setError(userMessageForError(err));
        return null;
      } finally {
        setIsAnalyzing(false);
      }
    },
    [uploadCompressedUri],
  );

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
      return analyzeCapturedUri(uri);
    },
    [analyzeCapturedUri],
  );

  const dismissQualityWarning = useCallback(() => {
    setQualityWarning(null);
  }, []);

  const proceedWithQualityWarning = useCallback(async () => {
    if (!qualityWarning) return null;
    return uploadCompressedUri(qualityWarning.compressedUri);
  }, [qualityWarning, uploadCompressedUri]);

  const removeCheckIn = useCallback(
    async (id: string) => {
      try {
        if (isOfflineHistory) {
          queueSkinPendingDeletes([id]);
        } else {
          await deleteSkinCheckIn(id);
        }
        removeSkinLocalTimeline(id);
        setHistory((prev) => prev.filter((item) => item.id !== id));
        setLatest((prev) => (prev?.checkInId === id ? null : prev));
        return true;
      } catch (err) {
        setError(userMessageForError(err));
        return false;
      }
    },
    [isOfflineHistory],
  );

  const removeAllCheckIns = useCallback(async () => {
    const ids = history.map((item) => item.id);
    if (ids.length === 0) return true;
    if (isOfflineHistory) {
      queueSkinPendingDeletes(ids);
      for (const id of ids) removeSkinLocalTimeline(id);
      setHistory([]);
      setLatest(null);
      return true;
    }
    const outcomes = await Promise.allSettled(ids.map((id) => deleteSkinCheckIn(id)));
    const deletedIds = new Set<string>();
    let firstError: unknown = null;
    outcomes.forEach((outcome, index) => {
      const id = ids[index];
      if (outcome.status === "fulfilled" && id) {
        deletedIds.add(id);
        removeSkinLocalTimeline(id);
      } else if (outcome.status === "rejected" && firstError === null) {
        firstError = outcome.reason;
      }
    });
    if (deletedIds.size > 0) {
      setHistory((prev) => prev.filter((item) => !deletedIds.has(item.id)));
      setLatest((prev) => (prev?.checkInId && deletedIds.has(prev.checkInId) ? null : prev));
    }
    if (firstError !== null) {
      setError(userMessageForError(firstError));
      return false;
    }
    return true;
  }, [history, isOfflineHistory]);

  return {
    zone,
    setZone,
    isAnalyzing,
    isLoadingHistory,
    latest,
    qualityWarning,
    history,
    isOfflineHistory,
    localUriByCheckInId,
    error,
    analyzeCapturedUri,
    captureAndAnalyze,
    dismissQualityWarning,
    proceedWithQualityWarning,
    removeCheckIn,
    removeAllCheckIns,
    refreshHistory: loadHistory,
  };
}
