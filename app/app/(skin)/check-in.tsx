import { Image } from "expo-image";
import { CameraIcon, ImageIcon, Trash2Icon } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { ProUpgradeBanner } from "@/components/pricing/ProUpgradeBanner";
import SkinCheckInResultCard from "@/components/skin/SkinCheckInResultCard";
import SkinPhotoConsentSheet from "@/components/skin/SkinPhotoConsentSheet";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import ErrorBanner from "@/components/ui/ErrorBanner";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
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
import type { SkinPhotoZone } from "@/shared/api";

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
  const { isPaid } = useEntitlementState();
  const { concerns, saveConcerns } = useSkin();
  const checkIn = useSkinCheckIn(concerns);
  const [pendingSource, setPendingSource] = useState<"camera" | "library" | null>(null);

  const startCapture = (source: "camera" | "library") => {
    if (!checkIn.consented) {
      setPendingSource(source);
      return;
    }
    void checkIn.captureAndAnalyze(source);
  };

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right", "bottom"] }}>
        <View style={styles.stack}>
          {!isPaid ? (
            <ProUpgradeBanner
              feature="skin"
              reason="pro"
              message="Guided photo check-ins and your private progress timeline are part of Ripe Pro."
            />
          ) : (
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
          )}

          {checkIn.error ? <ErrorBanner message={checkIn.error} /> : null}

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
              <Text variant="headline" weight="700">
                Progress timeline
              </Text>
              {checkIn.history.map((item) => (
                <Surface key={item.id} padding="md" style={styles.historyCard}>
                  {item.progressPhotoId ? (
                    <Image
                      source={progressPhotoSource(item.progressPhotoId)}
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
              ))}
            </View>
          ) : null}
        </View>
      </ScreenMainScrollView>

      <SkinPhotoConsentSheet
        visible={pendingSource !== null}
        onClose={() => {
          setPendingSource(null);
        }}
        onAccept={() => {
          const source = pendingSource;
          setPendingSource(null);
          checkIn.acceptConsent();
          if (source) void checkIn.captureAndAnalyze(source);
        }}
      />
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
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
  historyCard: { flexDirection: "row", alignItems: "center", gap: space.md },
  thumb: { width: 56, height: 56, borderRadius: radius.sm },
  flex: { flex: 1, minWidth: 0, gap: 2 },
});
