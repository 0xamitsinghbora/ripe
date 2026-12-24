import { useEffect, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { Linking, StyleSheet, View } from "react-native";
import { LockIcon } from "lucide-react-native";

import PhotoCompare, { type CompareSlot } from "@/components/progress/PhotoCompare";
import PhotoStrip from "@/components/progress/PhotoStrip";
import AlertDialog from "@/components/ui/AlertDialog";
import Button from "@/components/ui/Button";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import { deleteProgressPhoto, useProgressPhotos } from "@/lib/db/repositories/progressPhotoRepository";
import { captureProgressPhoto, syncPendingProgressPhotos } from "@/lib/progress/captureProgressPhoto";
import {
  comparePair,
  isPhotoPose,
  photoDue,
  photosOfPose,
  PHOTO_POSES,
  type PhotoPose,
  type ProgressPhoto,
} from "@/lib/progress/progressPhotos";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import logError from "@/lib/utils/logError";

const POSE_LABELS: Record<PhotoPose, string> = { front: "Front", side: "Side", back: "Back", face: "Face" };
const poseOf = (label: string) => PHOTO_POSES.find((p) => POSE_LABELS[p] === label) ?? "front";

/** NF-03: progress photos (body and face/skin), saved locally and automatically backed up to cloud. */
export default function ProgressPhotosScreen() {
  const { color } = useColors();
  const { pose: poseParam } = useLocalSearchParams<{ pose?: string }>();
  const initialPose: PhotoPose = isPhotoPose(poseParam) ? poseParam : "front";
  const photos = useProgressPhotos();
  const [pose, setPose] = useState<PhotoPose>(initialPose);
  const [picked, setPicked] = useState<{ beforeId?: string; afterId?: string }>({});
  const [activeSlot, setActiveSlot] = useState<CompareSlot>("after");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<ProgressPhoto | null>(null);

  useEffect(() => {
    void syncPendingProgressPhotos();
  }, []);

  useEffect(() => {
    if (isPhotoPose(poseParam)) {
      setPose(poseParam);
      setPicked({});
      setActiveSlot("after");
    }
  }, [poseParam]);

  const ofPose = photosOfPose(photos, pose);
  const pair = comparePair(photos, pose, picked);
  const before = pair?.before ?? ofPose.at(0);
  const after = pair?.after;
  const due = photoDue(ofPose, Date.now());

  const capture = async (source: "camera" | "library") => {
    setBusy(true);
    try {
      const result = await captureProgressPhoto(source, pose);
      if (result.status === "saved") {
        haptic.success();
        // A new photo is the "after" by default.
        setPicked((p) => ({ beforeId: p.beforeId }));
        Toast.show({ text: "Photo saved & backing up", variant: "success" });
      } else if (result.status === "no_permission") {
        Toast.show({
          text: "Ripe needs the camera to take a photo.",
          variant: "error",
          action: { label: "Settings", onPress: () => void Linking.openSettings() },
        });
      }
    } catch (error) {
      logError("progress photo capture", error);
      Toast.show({ text: "Couldn't save that photo. Try again.", variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        <View style={styles.stack}>
          <View style={styles.privacy}>
            <LockIcon size={16} color={color("textSecondary")} />
            <Text variant="caption" tone="textSecondary" style={styles.privacyText}>
              Photos are automatically backed up privately to your account.
            </Text>
          </View>

          <SegmentedControl
            options={PHOTO_POSES.map((p) => POSE_LABELS[p])}
            selectedOption={POSE_LABELS[pose]}
            onChange={(label) => {
              setPose(poseOf(label));
              setPicked({});
              setActiveSlot("after");
            }}
          />

          <PhotoCompare
            before={before}
            after={after}
            activeSlot={activeSlot}
            onSlotPress={setActiveSlot}
          />

          <PhotoStrip
            photos={ofPose}
            shownIds={[before?.id, after?.id].filter((id): id is string => id !== undefined)}
            onPick={(photo) => {
              setPicked((p) => (activeSlot === "before" ? { ...p, beforeId: photo.id } : { ...p, afterId: photo.id }));
            }}
            onDelete={setDeleting}
          />

          <View style={styles.actions}>
            {pose === "face" ? (
              <Text variant="caption" tone="textSecondary">
                Natural light, no filter. Best for tracking skin and face changes over time.
              </Text>
            ) : null}
            {due && ofPose.length > 0 ? (
              <Text variant="caption" tone="textSecondary">
                It&apos;s been 2 weeks: time for a new photo.
              </Text>
            ) : null}
            <Button disabled={busy} onPress={() => void capture("camera")}>
              {`Take a ${POSE_LABELS[pose].toLowerCase()} photo`}
            </Button>
            <Button variant="secondary" disabled={busy} onPress={() => void capture("library")}>
              Choose from gallery
            </Button>
          </View>
        </View>
      </ScreenMainScrollView>

      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        destructive
        title="Delete this photo?"
        description="It's removed from your phone and cloud backup and can't be brought back."
        confirmText="Delete photo"
        cancelText="Keep"
        onConfirm={() => {
          if (deleting) {
            deleteProgressPhoto(deleting.id);
            setPicked((p) => ({
              beforeId: p.beforeId === deleting.id ? undefined : p.beforeId,
              afterId: p.afterId === deleting.id ? undefined : p.afterId,
            }));
            Toast.show({ text: "Photo deleted" });
          }
          setDeleting(null);
        }}
      />
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: {
    paddingTop: space.lg,
    paddingBottom: space["3xl"],
    gap: space.lg,
  },
  privacy: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.sm,
  },
  privacyText: {
    flex: 1,
    minWidth: 0,
  },
  actions: {
    gap: space.sm,
  },
});
