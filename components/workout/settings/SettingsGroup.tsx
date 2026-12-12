import React from "react";
import getColor from "@/lib/ui/getColor";
import { StyleSheet, View } from "react-native";
import type { SettingsItemProps } from "./SettingsItem";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import { radius } from "@/lib/ui/tokens";

type Props = {
  children?:
    | React.ReactElement<SettingsItemProps>
    | React.ReactElement<SettingsItemProps>[];
}

export default function SettingsGroup({ children }: Props) {
  const styles = useThemedStyles(makeStyles);
  const items = React.Children.toArray(
    children
  ) as React.ReactElement<SettingsItemProps>[];
  return (
    <View style={styles.container}>
      {items.map((child, index) =>
        React.cloneElement(child, {
          isFirst: index === 0,
          isLast: index === items.length - 1,
        })
      )}
    </View>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  // A grouped card like the main ListSection: surface fill, no outline.
  container: {
    backgroundColor: getColor("surface"),
    width: "100%",
    borderRadius: radius.lg,
    overflow: "hidden",
  },
});
