import { continuousCurve, radius, shadowFor, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import React from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import { ROW_INSET } from "./ListRow";
import Text from "./Text";

type Props = {
  title?: string;
  /** Small grey note under the section. */
  footer?: string;
  children: React.ReactNode;
  style?: ViewStyle;
};

/** A grouped list: an optional small header, then rows on one card with a divider between them. */
export default function ListSection({ title, footer, children, style }: Props) {
  const { color, scheme } = useColors();
  const rows = React.Children.toArray(children).filter(Boolean);

  return (
    <View style={[styles.section, style]}>
      {title ? (
        <Text variant="overline" tone="textSecondary" style={styles.title}>
          {title}
        </Text>
      ) : null}
      <View style={[styles.group, { backgroundColor: color("surface"), boxShadow: shadowFor("card", scheme) }]}>
        {rows.map((row, i) => (
          <View key={i}>
            {i > 0 ? (
              <View style={[styles.separator, { backgroundColor: color("border") }]} />
            ) : null}
            {row}
          </View>
        ))}
      </View>
      {footer ? (
        <Text variant="caption" tone="textTertiary" style={styles.footer}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: space.sm,
  },
  title: {
    paddingHorizontal: space.xs,
    paddingTop: space.xs,
  },
  group: {
    borderRadius: radius.lg,
    overflow: "hidden",
    ...continuousCurve,
  },
  separator: {
    height: 1,
    marginStart: ROW_INSET,
  },
  footer: {
    paddingHorizontal: space.xs,
  },
});
