import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import coverRect from "@/lib/meal/coverRect";
import { useTranslation } from "@/lib/i18n";
import { radius } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

export type OverlayItem = {
  id: string;
  name: string;
  /** [ymin, xmin, ymax, xmax], each 0-1000 of the photo. */
  box?: [number, number, number, number];
  /** Needs a glance (ISS-038): outlined in the warning colour. */
  review?: unknown;
};

type Size = { width: number; height: number };

const MIN_TAP = 28;

/**
 * Light outlines over the meal photo, one per food the photo model placed;
 * tapping one opens that food to fix its amount (ISS-056).
 */
export default function PhotoItemOverlay({ items, photo }: { items: OverlayItem[]; photo?: Size }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { color } = useColors();
  const [frame, setFrame] = useState<Size>();
  const boxed = items.flatMap((item) => (item.box ? [{ ...item, box: item.box }] : []));

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="box-none"
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setFrame({ width, height });
      }}
    >
      {photo && frame && photo.width > 0 && photo.height > 0
        ? boxed.map((item) => {
            const rect = coverRect(item.box, photo, frame);
            if (rect.width < MIN_TAP || rect.height < MIN_TAP) return null;
            const tone = item.review ? color("warning") : color("white", 0.9);
            return (
              <PressableScale
                key={item.id}
                feedback="light"
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={t("meal.fixItem", { name: item.name })}
                onPress={() => {
                  router.push({ pathname: "/app/(mealItem)/mealItem", params: { mealItemId: item.id } });
                }}
                style={[styles.box, rect, { borderColor: tone }]}
              >
                <View style={[styles.label, { backgroundColor: color("black", 0.55) }]}>
                  <Text variant="caption" numberOfLines={1} style={{ color: color("white") }}>
                    {item.name}
                  </Text>
                </View>
              </PressableScale>
            );
          })
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    position: "absolute",
    borderWidth: 1.5,
    borderRadius: radius.md,
  },
  label: {
    position: "absolute",
    top: 4,
    left: 4,
    maxWidth: "90%",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
});
