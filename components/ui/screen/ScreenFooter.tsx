import { PressableProps, StyleSheet, ViewStyle } from "react-native";
import Button from "../Button";
import SafeArea from "../SafeArea";
import getShadow from "@/lib/ui/getShadow";
import { ComponentProps } from "react";
import Text from "../Text";
import { LucideIcon, LucideProps } from "lucide-react-native";
import { minTouch, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

export function ScreenFooter({
  children,
  shadow = true,
  style,
}: {
  children: React.ReactNode;
  shadow?: boolean;
  style?: ViewStyle;
}) {
  const { color } = useColors();
  return (
    <SafeArea
      edges={["bottom", "left", "right"]}
      style={[
        styles.container,
        shadow && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color("border") },
        !shadow && styles.noShadow,
        style,
      ]}
    >
      {children}
    </SafeArea>
  );
}

export function ScreenFooterButton(props: ComponentProps<typeof Button>) {
  const { style, ...rest } = props;

  const computedStyle: PressableProps["style"] =
    typeof style === "function"
      ? (state) => [styles.button, style(state)]
      : [styles.button, style];

  return <Button style={computedStyle} {...rest} />;
}

export function ScreenFooterButtonText({ text }: { text: string }) {
  return (
    <Text variant="body" weight="600">
      {text}
    </Text>
  );
}

export function ScreenFooterButtonIcon({
  Icon,
  ...props
}: {
  Icon: LucideIcon;
} & LucideProps) {
  const { color } = useColors();
  return <Icon size={16} color={color("text")} {...props} />;
}

const styles = StyleSheet.create({
  container: {
    flex: 0,
    zIndex: 10,
    flexDirection: "row",
    paddingTop: space.md,
    gap: space.sm,
    ...getShadow("floating", { inverted: true }),
  },
  noShadow: {
    boxShadow: "none",
  },
  button: {
    flex: 1,
    minHeight: minTouch,
    flexDirection: "row",
    gap: space.xs,
  },
});
