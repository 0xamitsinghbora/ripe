import { Linking, StyleSheet, View } from "react-native";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { space } from "@/lib/ui/tokens";
import logError from "@/lib/utils/logError";
import { legalPageOf, type LegalPage } from "@/shared/legal";
import { plainText, type Block, type Span } from "@/shared/legal/markdown";

type Props = { blocks: readonly Block[]; onOpenPage: (page: LegalPage) => void };

/** The words of a legal page. A table becomes one group per row: columns don't fit a phone. */
export default function LegalText({ blocks, onOpenPage }: Props) {
  const open = (href: string) => {
    const page = legalPageOf(href);
    if (page) onOpenPage(page);
    else {
      Linking.openURL(href).catch((error: unknown) => {
        logError("Open link error", error);
      });
    }
  };

  const spans = (list: readonly Span[]) =>
    list.map(({ text, bold, href }, i) =>
      href ? (
        <Text
          key={i}
          weight="700"
          accessibilityRole="link"
          style={styles.link}
          onPress={() => {
            open(href);
          }}
        >
          {text}
        </Text>
      ) : (
        <Text key={i} weight={bold ? "700" : "500"}>
          {text}
        </Text>
      ),
    );

  return (
    <View style={styles.stack}>
      {blocks.map((block, i) => {
        switch (block.kind) {
          case "heading":
            return (
              <Text key={i} variant="title2" accessibilityRole="header" style={styles.heading}>
                {block.text}
              </Text>
            );
          case "paragraph":
            return <Text key={i}>{spans(block.spans)}</Text>;
          case "list":
            return (
              <View key={i} style={styles.list}>
                {block.items.map((item, n) => (
                  <View key={n} style={styles.item}>
                    <Text tone="textSecondary" numeric>
                      {block.ordered ? `${n + 1}.` : "•"}
                    </Text>
                    <Text style={styles.itemText}>{spans(item)}</Text>
                  </View>
                ))}
              </View>
            );
          case "table":
            return (
              <Surface key={i} style={styles.table}>
                {block.rows.map(([name, ...details], n) => (
                  <View key={n} style={styles.row}>
                    <Text weight="700">{plainText(name)}</Text>
                    {details.map((cell, c) => (
                      <Text key={c} variant="subhead" tone="textSecondary">
                        {details.length > 1 ? `${plainText(block.head[c + 1])}: ${plainText(cell)}` : plainText(cell)}
                      </Text>
                    ))}
                  </View>
                ))}
              </Surface>
            );
        }
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  heading: { paddingTop: space.lg },
  link: { textDecorationLine: "underline" },
  list: { gap: space.sm },
  item: { flexDirection: "row", gap: space.sm },
  itemText: { flex: 1, minWidth: 0 },
  table: { gap: space.lg },
  row: { gap: space.xs },
});
