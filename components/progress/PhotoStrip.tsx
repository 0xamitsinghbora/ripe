import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { format } from "date-fns";

import Text from "@/components/ui/Text";
import { progressPhotoSource } from "@/lib/api/client";
import type { ProgressPhoto } from "@/lib/progress/progressPhotos";
import { haptic } from "@/lib/ui/haptics";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  photos: readonly ProgressPhoto[];
  /** Photos showing in the comparison above. */
  shownIds: readonly string[];
  onPick: (photo: ProgressPhoto) => void;
  onDelete: (photo: ProgressPhoto) => void;
};

const THUMB_WIDTH = space["4xl"] + space.lg;

/** Every photo of a pose, oldest first. Tap to compare; hold to delete. */
export default function PhotoStrip({ photos, shownIds, onPick, onDelete }: Props) {
  const { color } = useColors();
  if (photos.length === 0) return null;

  return (
    <View style={styles.wrap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {photos.map((photo) => {
          const shown = shownIds.includes(photo.id);
          const date = format(photo.takenAt, "d MMM yyyy");
          return (
            <Pressable
              key={photo.id}
              onPress={() => {
                haptic.selection();
                onPick(photo);
              }}
              onLongPress={() => {
                onDelete(photo);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Photo from ${date}`}
              accessibilityState={{ selected: shown }}
              accessibilityHint="Shows it in the comparison"
              accessibilityActions={[{ name: "delete", label: "Delete photo" }]}
              onAccessibilityAction={(event) => {
                if (event.nativeEvent.actionName === "delete") onDelete(photo);
              }}
              style={[styles.thumb, { borderColor: shown ? color("accent") : color("border") }]}
            >
              {photo.uri || photo.remoteId ? (
                <Image
                  source={photo.uri ? { uri: photo.uri } : progressPhotoSource(photo.remoteId ?? "")}
                  style={styles.image}
                  contentFit="cover"
                />
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
      <Text variant="caption" tone="textSecondary">
        Tap a photo to compare it. Hold one to delete it.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: space.sm,
  },
  row: {
    gap: space.sm,
  },
  thumb: {
    width: THUMB_WIDTH,
    aspectRatio: 3 / 4,
    borderRadius: radius.sm,
    borderWidth: 2,
    overflow: "hidden",
  },
  image: {
    width: "100%",
    height: "100%",
  },
});
