import { useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { CircleQuestionMarkIcon } from "lucide-react-native";
import Button from "@/components/ui/Button";
import ModalSheet from "@/components/ui/ModalSheet";
import Text from "@/components/ui/Text";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

/** What each part of the plan rests on, with the source to read. */
const SOURCES: readonly { topic: string; claim: string; cite: string; url: string }[] = [
  {
    topic: "Basal Metabolic Rate (BMR)",
    claim: "Calculated using the Mifflin-St Jeor equation.",
    cite: "(Mifflin et al., 1990)",
    url: "https://pubmed.ncbi.nlm.nih.gov/2305711/",
  },
  {
    topic: "Energy Expenditure",
    claim: "Estimated using the Compendium of Physical Activities.",
    cite: "(Ainsworth et al., 2011)",
    url: "https://pubmed.ncbi.nlm.nih.gov/21681120/",
  },
  {
    topic: "Calorie limits",
    claim: "Minimum calorie limits are based on the",
    cite: "ICMR-NIN Dietary Guidelines for Indians (2024)",
    url: "https://www.nin.res.in/dietaryguidelines/pdfjs/locale/DGI07052024P.pdf",
  },
];

export default function PlanInfoSheet() {
  const { color } = useColors();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        accessibilityLabel="How this plan works"
        variant="base"
        size="base"
        hitSlop={12}
        onPress={() => {
          setOpen(true);
        }}
      >
        <CircleQuestionMarkIcon size={20} color={color("textSecondary")} />
      </Button>
      <ModalSheet
        visible={open}
        onClose={() => {
          setOpen(false);
        }}
      >
        <View style={styles.list}>
          <Text variant="body" weight="600">
            Methodology and sources
          </Text>
          {SOURCES.map((source) => (
            <Text key={source.topic} variant="subhead">
              &bull;{" "}
              <Text variant="subhead" weight="600">
                {`${source.topic}:`}
              </Text>{" "}
              {source.claim}{" "}
              <Text variant="subhead" style={styles.link} onPress={() => void Linking.openURL(source.url)}>
                {source.cite}
              </Text>
              .
            </Text>
          ))}
        </View>
      </ModalSheet>
    </>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: space.sm,
  },
  link: {
    textDecorationLine: "underline",
  },
});
