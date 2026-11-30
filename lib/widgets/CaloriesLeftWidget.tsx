import { FlexWidget, TextWidget } from "react-native-android-widget";
import type { WidgetSnapshot } from "./snapshot";

type HexColor = `#${string}`;

type Palette = { bg: HexColor; text: HexColor; muted: HexColor; track: HexColor; fill: HexColor; button: HexColor; onButton: HexColor };

const LIGHT: Palette = {
  bg: "#FFFFFF",
  text: "#0E0E10",
  muted: "#6B6B70",
  track: "#ECECEA",
  fill: "#0E0E10",
  button: "#0E0E10",
  onButton: "#FFFFFF",
};

const DARK: Palette = {
  bg: "#1C1C1E",
  text: "#F4F4F2",
  muted: "#9A9AA0",
  track: "#2C2C2E",
  fill: "#F4F4F2",
  button: "#F4F4F2",
  onButton: "#0E0E10",
};

/** Deep links (expo-router drops route groups from URLs). */
export const WIDGET_LINKS = {
  open: "flow://app",
  scan: "flow://app/camera",
  quick: "flow://app/manual-meal?mode=quick",
  again: "flow://app/manual-meal?mode=saved",
} as const;

function Button({ label, uri, c }: { label: string; uri: string; c: Palette }) {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri }}
      accessibilityLabel={label}
      style={{
        flex: 1,
        height: 34,
        borderRadius: 17,
        backgroundColor: c.button,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <TextWidget text={label} style={{ color: c.onButton, fontSize: 13, fontWeight: "600" }} />
    </FlexWidget>
  );
}

function Widget({ snapshot, c, width }: { snapshot: WidgetSnapshot; c: Palette; width: number }) {
  const left = Math.round(snapshot.target - snapshot.eaten);
  const over = left < 0;
  const share = snapshot.target > 0 ? Math.min(1, snapshot.eaten / snapshot.target) : 0;
  // Inner width: the widget minus its padding.
  const barWidth = Math.max(0, width - 32);

  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: WIDGET_LINKS.open }}
      style={{
        height: "match_parent",
        width: "match_parent",
        backgroundColor: c.bg,
        borderRadius: 24,
        padding: 16,
        flexDirection: "column",
        justifyContent: "space-between",
      }}
    >
      <FlexWidget style={{ flexDirection: "column", width: "match_parent" }}>
        <TextWidget text={snapshot.labels.title} style={{ color: c.muted, fontSize: 12 }} />
        <TextWidget
          text={`${Math.abs(left).toLocaleString()} kcal`}
          style={{ color: c.text, fontSize: 26, fontWeight: "700" }}
        />
        <TextWidget
          text={over ? snapshot.labels.over : `${Math.round(snapshot.eaten).toLocaleString()} / ${Math.round(snapshot.target).toLocaleString()} · ${snapshot.labels.protein}`}
          style={{ color: c.muted, fontSize: 12 }}
          maxLines={1}
        />
        <FlexWidget style={{ marginTop: 8, height: 6, width: barWidth, borderRadius: 3, backgroundColor: c.track }}>
          <FlexWidget style={{ height: 6, width: Math.round(barWidth * share), borderRadius: 3, backgroundColor: c.fill }} />
        </FlexWidget>
      </FlexWidget>
      <FlexWidget style={{ flexDirection: "row", width: "match_parent", flexGap: 8, marginTop: 10 }}>
        <Button label={snapshot.labels.scan} uri={WIDGET_LINKS.scan} c={c} />
        <Button label={snapshot.labels.quick} uri={WIDGET_LINKS.quick} c={c} />
        <Button label={snapshot.labels.again} uri={WIDGET_LINKS.again} c={c} />
      </FlexWidget>
    </FlexWidget>
  );
}

/** Light and dark versions; the launcher picks by system theme. */
export function renderCaloriesLeft(snapshot: WidgetSnapshot, width: number) {
  return {
    light: <Widget snapshot={snapshot} c={LIGHT} width={width} />,
    dark: <Widget snapshot={snapshot} c={DARK} width={width} />,
  };
}
