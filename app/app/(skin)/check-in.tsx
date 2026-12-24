import { useCameraPermissions } from "expo-camera";
import { Image } from "expo-image";
import { CameraIcon, ImageIcon, Trash2Icon } from "lucide-react-native";
import { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ProUpgradeBanner } from "@/components/pricing/ProUpgradeBanner";
import SkinCameraView from "@/components/skin/SkinCameraView";
import SkinCheckInResultCard from "@/components/skin/SkinCheckInResultCard";
import SkinPhotoCompareCard from "@/components/skin/SkinPhotoCompareCard";
import AlertDialog from "@/components/ui/AlertDialog";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import ErrorBanner from "@/components/ui/ErrorBanner";
import { ScreenMain } from "@/components/ui/screen/ScreenMain";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import { progressPhotoSource } from "@/lib/api/client";
import { useEntitlementState } from "@/lib/pricing/entitlementStore";
import useSkin from "@/lib/skin/useSkin";
import useSkinCheckIn from "@/lib/skin/useSkinCheckIn";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { formatLocalDate } from "@/lib/units/temporal";
import type { SkinCheckInSummary, SkinPhotoZone } from "@/shared/api";

const ZONES: readonly { value: SkinPhotoZone; label: string }[] = [
  { value: "full_face", label: "Full face" },
  { value: "cheeks", label: "Cheeks" },
  { value: "forehead", label: "Forehead" },
  { value: "chin", label: "Chin" },
];

/**
 * Guided daylight skin photo check-in & server-backed progress timeline
 * (stored privately in the persistent `ripe-progress` bucket, no 7-day expiry).
 */
export default function SkinCheckInScreen() {
  const { color } = useColors();
  const insets = useSafeAreaInsets();
  const { isPaid } = useEntitlementState();
  const { concerns, routine, saveConcerns, pauseActives } = useSkin();
  const onRedFlagEscalation = useCallback(() => {
    if (routine.activeKeys.length === 0) return;
    pauseActives(routine.activeKeys);
    Toast.show({
      text: "Active treatments paused — check in with a dermatologist before restarting.",
      variant: "default",
    });
  }, [pauseActives, routine.activeKeys]);
  const checkIn = useSkinCheckIn(concerns, { onRedFlagEscalation });
  const [cameraPerm, requestCameraPerm] = useCameraPermissions();
  const [cameraOpen, setCameraOpen] = useState(false);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);

  const openCamera = async () => {
    const granted = cameraPerm?.granted ? true : (await requestCameraPerm()).granted;
    if (!granted) {
      Toast.show({ text: "Camera access is needed for live skin check-ins.", variant: "error" });
      return;
    }
    setCameraOpen(true);
  };

  const startCapture = (source: "camera" | "library") => {
    if (source === "camera") {
      void openCamera();
      return;
    }
    void checkIn.captureAndAnalyze("library");
  };

  const renderHistoryItem = ({ item }: { item: SkinCheckInSummary }) => {
    const localUri = checkIn.localUriByCheckInId[item.id];
    const thumbSource = localUri
      ? { uri: localUri }
      : item.progressPhotoId
        ? progressPhotoSource(item.progressPhotoId)
        : undefined;
    return (
      <Surface padding="md" style={styles.historyCard}>
        {thumbSource ? (
          <Image
            source={thumbSource}
            style={styles.thumb}
            contentFit="cover"
            accessibilityLabel={`Skin check-in photo from ${item.zone}`}
          />
        ) : null}
        <View style={styles.flex}>
          <Text variant="subhead" weight="700">
            {formatLocalDate(new Date(item.createdAt), { month: "short", day: "numeric", year: "numeric" })}
          </Text>
          <Text variant="caption" tone="textSecondary" numberOfLines={2}>
            {item.summary}
          </Text>
        </View>
        <Chip
          compact
          label="Delete"
          icon={<Trash2Icon size={14} color={color("danger")} />}
          accessibilityRole="button"
          accessibilityLabel="Delete check-in"
          onPress={() => {
            void checkIn.removeCheckIn(item.id).then((ok) => {
              if (ok) Toast.show({ text: "Check-in deleted", variant: "success" });
            });
          }}
        />
      </Surface>
    );
  };

  const listHeader = (
    <View style={styles.stack}>
      <Surface padding="md" style={styles.card}>
        <Text variant="headline" weight="700">
          Daylight photo check-in
        </Text>
        <Text variant="subhead" tone="textSecondary">
          Face a window in even natural light, without heavy filters. Stored privately on your
          account until you delete it.
        </Text>
        <View style={styles.chips}>
          {ZONES.map((z) => (
            <Chip
              key={z.value}
              compact
              label={z.label}
              selected={checkIn.zone === z.value}
              accessibilityRole="radio"
              onPress={() => {
                checkIn.setZone(z.value);
              }}
            />
          ))}
        </View>

        {checkIn.isAnalyzing ? (
          <View style={styles.loading}>
            <ActivityIndicator color={color("accent")} />
            <Text variant="caption" tone="textSecondary">
              Checking visible skin traits…
            </Text>
          </View>
        ) : (
          <View style={styles.actions}>
            <Button
              icon={<CameraIcon size={18} color={color("onAccent")} />}
              onPress={() => {
                startCapture("camera");
              }}
            >
              Take photo
            </Button>
            <Button
              variant="secondary"
              icon={<ImageIcon size={18} color={color("text")} />}
              onPress={() => {
                startCapture("library");
              }}
            >
              Choose from library
            </Button>
          </View>
        )}
      </Surface>

      {!isPaid ? (
        <ProUpgradeBanner
          feature="skin"
          reason="pro"
          variant="secondary"
          message="Includes a limited free preview. Upgrade to Ripe Pro for daily photo check-ins and adaptive routines."
        />
      ) : null}

      {checkIn.error ? <ErrorBanner message={checkIn.error} /> : null}

      {checkIn.qualityWarning ? (
        <Surface padding="md" style={styles.card}>
          <View style={styles.qualityRow}>
            <Image
              source={{ uri: checkIn.qualityWarning.compressedUri }}
              style={styles.qualityThumb}
              contentFit="cover"
              accessibilityLabel="Captured skin photo preview"
            />
            <View style={styles.flex}>
              <Text variant="subhead" weight="700">
                Check lighting before uploading
              </Text>
              <Text variant="caption" tone="textSecondary">
                {checkIn.qualityWarning.quality.hint ??
                  "This photo may be too dark or soft for reliable observations."}
              </Text>
            </View>
          </View>
          <View style={styles.actions}>
            <Button
              onPress={() => {
                checkIn.dismissQualityWarning();
                void openCamera();
              }}
            >
              Retake photo
            </Button>
            <Button
              variant="secondary"
              onPress={() => {
                void checkIn.proceedWithQualityWarning();
              }}
            >
              Use anyway
            </Button>
          </View>
        </Surface>
      ) : null}

      {checkIn.latest ? (
        <SkinCheckInResultCard
          result={checkIn.latest}
          onApplyConcerns={(suggested) => {
            const merged = [...new Set([...concerns, ...suggested])];
            saveConcerns(merged);
            Toast.show({ text: "Skin concerns updated", variant: "success" });
          }}
        />
      ) : null}

      {checkIn.history.length > 0 ? (
        <View style={styles.timelineSection}>
          <SkinPhotoCompareCard
            history={checkIn.history}
            localUriByCheckInId={checkIn.localUriByCheckInId}
          />
          <View style={styles.timelineHeader}>
            <View style={styles.flex}>
              <Text variant="headline" weight="700">
                Progress timeline
              </Text>
              {checkIn.isOfflineHistory ? (
                <Text variant="caption" tone="textSecondary">
                  Showing saved on-device check-ins
                </Text>
              ) : null}
            </View>
            <Chip
              compact
              label="Delete all"
              accessibilityRole="button"
              accessibilityLabel="Delete all skin photos"
              onPress={() => {
                setConfirmDeleteAll(true);
              }}
            />
          </View>
        </View>
      ) : null}
    </View>
  );

  return (
    <ScreenMain edges={["left", "right"]}>
      <FlatList
        data={checkIn.history}
        keyExtractor={(item) => item.id}
        renderItem={renderHistoryItem}
        ListHeaderComponent={listHeader}
        ListHeaderComponentStyle={checkIn.history.length > 0 ? styles.listHeaderGap : undefined}
        ItemSeparatorComponent={HistorySeparator}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: Math.max(insets.bottom, space.md) + space["2xl"] },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={10}
        windowSize={7}
      />

      <SkinCameraView
        visible={cameraOpen}
        zone={checkIn.zone}
        onClose={() => {
          setCameraOpen(false);
        }}
        onCapture={(uri) => {
          setCameraOpen(false);
          void checkIn.analyzeCapturedUri(uri);
        }}
      />

      <AlertDialog
        open={confirmDeleteAll}
        onOpenChange={setConfirmDeleteAll}
        destructive
        title="Delete all skin photos?"
        description="Every check-in photo will be removed from your account and this phone. This can't be undone."
        confirmText="Delete all"
        cancelText="Keep"
        onConfirm={() => {
          setConfirmDeleteAll(false);
          void checkIn.removeAllCheckIns().then((ok) => {
            if (ok) Toast.show({ text: "All skin photos deleted", variant: "success" });
          });
        }}
      />
    </ScreenMain>
  );
}

function HistorySeparator() {
  return <View style={styles.itemGap} />;
}

const styles = StyleSheet.create({
  listContent: { paddingTop: space.md, flexGrow: 1 },
  listHeaderGap: { marginBottom: space.sm },
  itemGap: { height: space.sm },
  stack: { gap: space.lg },
  card: { gap: space.md },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  actions: { gap: space.sm },
  loading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
    paddingVertical: space.md,
  },
  timelineSection: { gap: space.sm },
  timelineHeader: { flexDirection: "row", alignItems: "center", gap: space.md },
  historyCard: { flexDirection: "row", alignItems: "center", gap: space.md },
  thumb: { width: 56, height: 56, borderRadius: radius.sm },
  qualityRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  qualityThumb: { width: 72, height: 72, borderRadius: radius.md },
  flex: { flex: 1, minWidth: 0, gap: 2 },
});
