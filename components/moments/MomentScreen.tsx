import { StyleSheet, View } from "react-native";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import { space } from "@/lib/ui/tokens";

type Props = {
  /** The character. */
  picture: React.ReactNode;
  overline?: string;
  title: string;
  lead?: string;
  centered?: boolean;
  /** Room above the picture. */
  top: number;
  /** Below the words: choices. */
  children?: React.ReactNode;
  /** The buttons, held at the bottom. */
  footer: React.ReactNode;
};

/** One calm full-screen moment: the character, a sentence, and what to do next. */
export default function MomentScreen({ picture, overline, title, lead, centered = false, top, children, footer }: Props) {
  const align = centered ? styles.centeredText : undefined;
  return (
    <ScreenMain edges={["top"]}>
      <ScreenMainScrollView safeAreaProps={{ edges: ["left", "right"] }}>
        <View style={[styles.stack, { paddingTop: top }]}>
          <View style={centered ? styles.centered : null}>{picture}</View>
          <View style={styles.words}>
            {overline ? (
              <Text variant="overline" tone="textSecondary" style={align}>
                {overline}
              </Text>
            ) : null}
            <Title size="question" accessibilityRole="header" style={align}>
              {title}
            </Title>
            {lead ? (
              <Text tone="textSecondary" numeric style={align}>
                {lead}
              </Text>
            ) : null}
          </View>
          {children}
        </View>
      </ScreenMainScrollView>
      {footer}
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.lg, paddingBottom: space.lg },
  words: { gap: space.sm },
  centered: { alignItems: "center" },
  centeredText: { textAlign: "center" },
});
