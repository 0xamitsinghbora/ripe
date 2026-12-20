"use no memo"; // The widget library runs these as plain functions, so the React Compiler must leave them alone.

import { FlexWidget, SvgWidget, TextWidget } from "react-native-android-widget";
import { mealTypeLabel } from "@/lib/meal/mealTypes";
import { Card, Label, LOG_USUAL, WIDGET_LINKS, type WidgetColors } from "./parts";
import type { WidgetSnapshot } from "./snapshot";
import { formatNumber } from "@/shared/math";

/** Lucide's "utensils", drawn here because widgets take no React icons. */
const utensils = (stroke: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>`;

/** The usual meal for this time of day, logged in one tap. */
export default function UsualMealWidget({ snapshot, c }: { snapshot: WidgetSnapshot; c: WidgetColors }) {
  const { slot, usual, logged } = snapshot.usual;
  const meal = mealTypeLabel(slot);
  const offer = logged ? null : usual;
  const { tint, ink } = c.family("carbs");
  const line = (name: string, calories: number) => `${name} · ${formatNumber(calories)}`;
  return (
    <Card c={c} uri={WIDGET_LINKS.open} row>
      <FlexWidget
        style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: tint, alignItems: "center", justifyContent: "center" }}
      >
        <SvgWidget svg={utensils(ink)} style={{ width: 20, height: 20 }} />
      </FlexWidget>
      <FlexWidget style={{ flex: 1, flexDirection: "column", alignItems: "flex-start", marginHorizontal: 12 }}>
        <TextWidget
          text={logged ? `${meal} logged` : offer ? `Usual ${meal.toLowerCase()}?` : `${meal}?`}
          maxLines={2}
          style={{ color: c.color("text"), fontSize: 14, fontWeight: "800" }}
        />
        <Label
          c={c}
          lines={2}
          text={logged ? line(logged.name, logged.calories) : offer ? line(offer.name, offer.calories) : "Tap to log it"}
        />
      </FlexWidget>
      {offer ? (
        <FlexWidget
          clickAction={LOG_USUAL}
          accessibilityLabel={`Log ${offer.name}`}
          style={{
            height: 44,
            paddingHorizontal: 18,
            borderRadius: 22,
            backgroundColor: c.color("accent"),
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <TextWidget text="Log" style={{ color: c.color("onAccent"), fontSize: 14, fontWeight: "700" }} />
        </FlexWidget>
      ) : null}
    </Card>
  );
}
