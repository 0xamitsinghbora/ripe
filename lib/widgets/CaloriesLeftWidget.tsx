"use no memo"; // The widget library runs these as plain functions, so the React Compiler must leave them alone.

import { FlexWidget, SvgWidget } from "react-native-android-widget";
import { ringSvg } from "@/lib/widgets/ringSvg";
import type { FamilyKey } from "@/lib/ui/theme";
import { BigNumber, Card, Label, WIDGET_LINKS, type WidgetColors } from "./parts";
import type { WidgetSnapshot } from "./snapshot";
import { formatNumber } from "@/shared/math";

const RING = 44;
const RING_WIDTH = 5;

const share = (value: number, target: number) => (target > 0 ? Math.min(1, Math.max(0, value / target)) : 0);

function MacroBar({ c, family, ratio, width }: { c: WidgetColors; family: FamilyKey; ratio: number; width: number }) {
  const { tint, data } = c.family(family);
  return (
    <FlexWidget style={{ height: 5, width, borderRadius: 3, backgroundColor: tint }}>
      <FlexWidget style={{ height: 5, width: Math.round(width * ratio), borderRadius: 3, backgroundColor: data }} />
    </FlexWidget>
  );
}

/** Calories left today, the share eaten and the three macros. Opens Today. */
export default function CaloriesLeftWidget({ snapshot, c, width }: { snapshot: WidgetSnapshot; c: WidgetColors; width: number }) {
  const { eaten, target } = snapshot;
  const left = Math.round(target.calories - eaten.calories);
  // The widget minus its padding, in three with two gaps.
  const barWidth = Math.max(0, Math.floor((width - 32 - 16) / 3));
  return (
    <Card c={c} uri={WIDGET_LINKS.open}>
      <FlexWidget
        accessibilityLabel={`${Math.abs(left)} calories ${left < 0 ? "over" : "left"} today`}
        style={{ flexDirection: "row", width: "match_parent", alignItems: "center", justifyContent: "space-between" }}
      >
        <FlexWidget style={{ flexDirection: "column" }}>
          <Label c={c} text={left < 0 ? "Over today" : "Left today"} />
          <BigNumber c={c} text={formatNumber(Math.abs(left))} />
        </FlexWidget>
        <SvgWidget
          svg={ringSvg({
            size: RING,
            width: RING_WIDTH,
            share: share(eaten.calories, target.calories),
            track: c.color("track"),
            fill: c.color("accent"),
          })}
          style={{ width: RING, height: RING }}
        />
      </FlexWidget>
      <FlexWidget style={{ flexDirection: "row", width: "match_parent", flexGap: 8 }}>
        <MacroBar c={c} family="protein" ratio={share(eaten.protein, target.protein)} width={barWidth} />
        <MacroBar c={c} family="carbs" ratio={share(eaten.carbs, target.carbs)} width={barWidth} />
        <MacroBar c={c} family="fat" ratio={share(eaten.fat, target.fat)} width={barWidth} />
      </FlexWidget>
    </Card>
  );
}
