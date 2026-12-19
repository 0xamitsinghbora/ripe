"use no memo"; // The widget library runs these as plain functions, so the React Compiler must leave them alone.

import { FlexWidget, TextWidget } from "react-native-android-widget";
import { ADD_WATER, BigNumber, Card, Label, WIDGET_LINKS, type WidgetColors } from "./parts";
import type { WidgetSnapshot } from "./snapshot";

/** Water so far, and a glass more without opening the app. */
export default function WaterWidget({ snapshot, c }: { snapshot: WidgetSnapshot; c: WidgetColors }) {
  const { total, target, unit } = snapshot.water;
  const { tint, ink } = c.family("water");
  return (
    <Card c={c} uri={WIDGET_LINKS.open}>
      <FlexWidget style={{ flexDirection: "column" }} accessibilityLabel={`Water, ${total} of ${target} ${unit}`}>
        <Label c={c} text={`Water, ${unit}`} />
        <FlexWidget style={{ flexDirection: "row", alignItems: "flex-end", flexGap: 4 }}>
          <BigNumber c={c} text={total} />
          <TextWidget text={`of ${target}`} maxLines={1} style={{ color: c.color("textSecondary"), fontSize: 12, marginBottom: 5 }} />
        </FlexWidget>
      </FlexWidget>
      <FlexWidget
        clickAction={ADD_WATER}
        accessibilityLabel="Add a glass of water"
        style={{
          width: "match_parent",
          height: 44,
          borderRadius: 22,
          backgroundColor: tint,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <TextWidget text="+ Glass" style={{ color: ink, fontSize: 14, fontWeight: "700" }} />
      </FlexWidget>
    </Card>
  );
}
