import { Pressable, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { format } from "date-fns";
import { CameraIcon } from "lucide-react-native";

import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { progressPhotoSource } from "@/lib/api/client";
import { compareCaption, type ProgressPhoto } from "@/lib/progress/progressPhotos";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import useWeightUnit from "@/lib/units/useWeightUnit";

export type CompareSlot = "before" | "after";

type Props = {
  before?: ProgressPhoto;
  after?: ProgressPhoto;
  /** The slot a tap in the strip below fills. */
  activeSlot: CompareSlot;
  onSlotPress: (slot: CompareSlot) => void;
};

const dateLabel = (photo: ProgressPhoto) => format(photo.takenAt, "d MMM yyyy");

/** The first and latest photo of a pose side by side, with how far apart they are. */
export default function PhotoCompare({ before, after, activeSlot, onSlotPress }: Props) {
  const { color } = useColors();
  const unit = useWeightUnit();
  const comparing = before !== undefined && after !== undefined;

  const slot = (which: CompareSlot, photo: ProgressPhoto | undefined) => {
    const active = comparing && activeSlot === which;
    const label = which === "before" ? "Before" : "After";
    return (
      <View style={styles.slot}>
        <Pressable
          disabled={!comparing}
          onPress={() => {
            onSlotPress(which);
          }}
          accessibilityRole="button"
          accessibilityState={{ selected: active, disabled: !comparing }}
          accessibilityLabel={photo ? `${label} photo, ${dateLabel(photo)}` : `${label}: no photo yet`}
          accessibilityHint={comparing ? "Then pick a photo below to show here" : undefined}
          style={[
            styles.frame,
            // The resting border is the card's own colour, so it doesn't draw a ring.
            { backgroundColor: color("fill"), borderColor: active ? color("accent") : color("surface") },
          ]}
        >
          {photo && (photo.uri || photo.remoteId) ? (
            <Image
              source={photo.uri ? { uri: photo.uri } : progressPhotoSource(photo.remoteId ?? "")}
              style={styles.image}
              contentFit="cover"
              transition={150}
            />
          ) : (
            <CameraIcon size={28} color={color("textTertiary")} />
          )}
        </Pressable>
        <Text variant="caption" tone={active ? "text" : "textSecondary"}>
          {photo ? dateLabel(photo) : label}
        </Text>
      </View>
    );
  };

  return (
    <Surface padding="lg" style={styles.card}>
      <View style={styles.row}>
        {slot("before", before)}
        {slot("after", after)}
      </View>
      {comparing ? (
        <Text variant="headline">{compareCaption(before, after, unit)}</Text>
      ) : (
        <Text tone="textSecondary">
          {before ? "Take another in 2 weeks to compare." : "Take your first photo to start."}
        </Text>
      )}
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.md,
  },
  row: {
    flexDirection: "row",
    gap: space.md,
  },
  slot: {
    flex: 1,
    gap: space.xs,
  },
  frame: {
    aspectRatio: 3 / 4,
    borderRadius: radius.lg,
    borderWidth: 2,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  image: {
    width: "100%",
    height: "100%",
  },
});
