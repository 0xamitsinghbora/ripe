import { useState } from "react";
import { StyleSheet, View } from "react-native";
import coverRect from "@/lib/meal/coverRect";
import { radius } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { MenuScanPick } from "@/shared/api";

type Size = { width: number; height: number };

/** Marks the picked lines on a menu photo, as a highlighter would. Only those the reading could place. */
export default function MenuPickBoxes({ picks, photo }: { picks: readonly MenuScanPick[]; photo?: Size }) {
  const { color } = useColors();
  const [frame, setFrame] = useState<Size>();
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={({ nativeEvent }) => {
        setFrame({ width: nativeEvent.layout.width, height: nativeEvent.layout.height });
      }}
    >
      {photo && frame && photo.width > 0
        ? picks.map((pick) => {
            const rect = pick.box ? coverRect(pick.box, photo, frame) : undefined;
            return rect && rect.width > 0 && rect.height > 0 ? (
              <View
                key={pick.name}
                style={[styles.mark, rect, { backgroundColor: color("black", 0.14), borderColor: color("black", 0.6) }]}
              />
            ) : null;
          })
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { position: "absolute", borderWidth: 1.5, borderRadius: radius.xs },
});
