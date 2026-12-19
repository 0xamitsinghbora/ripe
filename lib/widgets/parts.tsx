"use no memo"; // The widget library runs these as plain functions, so the React Compiler must leave them alone.

import type { ReactNode } from "react";
import { FlexWidget, TextWidget, type ColorProp } from "react-native-android-widget";
import { families, palettes, type ColorName, type ColorScheme, type FamilyKey } from "@/lib/ui/theme";

/** Where a tap goes (expo-router drops route groups from URLs). */
export const WIDGET_LINKS = { open: "ripe://app", food: "ripe://app/diet" } as const;

/** Taps answered without opening the app (see `widgetTaskHandler`). */
export const ADD_WATER = "ADD_WATER";
export const LOG_USUAL = "LOG_USUAL";

const hex = (n: number) => Math.round(n).toString(16).padStart(2, "0");

/** The app's own colours, as the widgets need them. */
export function widgetColors(scheme: ColorScheme) {
  return {
    color: (name: ColorName): ColorProp => {
      const [r, g, b] = palettes[scheme][name];
      return `#${hex(r)}${hex(g)}${hex(b)}`;
    },
    family: (key: FamilyKey) => families[scheme][key] as Record<"tint" | "data" | "ink", ColorProp>,
  };
}

export type WidgetColors = ReturnType<typeof widgetColors>;

/** The card every widget sits on. */
export function Card({ c, uri, row = false, children }: { c: WidgetColors; uri: string; row?: boolean; children: ReactNode }) {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri }}
      style={{
        height: "match_parent",
        width: "match_parent",
        backgroundColor: c.color("surface"),
        borderRadius: 24,
        padding: 16,
        flexDirection: row ? "row" : "column",
        alignItems: row ? "center" : "flex-start",
        justifyContent: row ? "flex-start" : "space-between",
      }}
    >
      {children}
    </FlexWidget>
  );
}

export function Label({ c, text, lines = 1 }: { c: WidgetColors; text: string; lines?: number }) {
  return (
    <TextWidget text={text} maxLines={lines} truncate="END" style={{ color: c.color("textSecondary"), fontSize: 12, fontWeight: "500" }} />
  );
}

export function BigNumber({ c, text }: { c: WidgetColors; text: string }) {
  return <TextWidget text={text} maxLines={1} style={{ color: c.color("text"), fontSize: 28, fontWeight: "800" }} />;
}
