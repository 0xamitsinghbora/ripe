import { StyleSheet, View } from "react-native";
import { Href, useRouter } from "expo-router";
import { useState } from "react";
import { CheckIcon } from "lucide-react-native";

import Button from "@/components/ui/Button";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import {
  ScreenHeader,
  ScreenHeaderBackButton,
  ScreenHeaderTitle,
} from "@/components/ui/screen/ScreenHeader";
import {
  ScreenMain,
  ScreenMainScrollView,
  ScreenMainTitle,
} from "@/components/ui/screen/ScreenMain";
import {
  ScreenFooter,
  ScreenFooterButton,
} from "@/components/ui/screen/ScreenFooter";
import useScrollY from "@/lib/hooks/reanimated/useScrollY";
import {
  getScaleUnit,
  setScaleUnit,
} from "@/lib/db/repositories/settingsRepository";
import { UNIT_LABEL, type ScaleUnit } from "@/lib/scale/units";
import useLegacyColor from "@/lib/ui/useLegacyColor";

/**
 * Picks the unit the user's kitchen scale is set to.
 *
 * The scale reader needs this because unit glyphs on a scale's display are tiny
 * and inconsistent between models — asking once is far more reliable than trying
 * to OCR them off the panel.
 */

const OPTIONS: { unit: ScaleUnit; description: string }[] = [
  { unit: "g", description: "Grams" },
  { unit: "kg", description: "Kilograms" },
  { unit: "oz", description: "Ounces" },
  { unit: "lb", description: "Pounds" },
  { unit: "ml", description: "Millilitres (assumes 1 g/ml)" },
  { unit: "floz", description: "Fluid ounces (assumes 1 g/ml)" },
];

export default function ScaleUnitScreen() {
  const getColor = useLegacyColor();
  const router = useRouter();
  const { scrollY, onScroll } = useScrollY();
  const [selected, setSelected] = useState<ScaleUnit>(getScaleUnit);

  const handleSave = () => {
    setScaleUnit(selected);
    Toast.show({ text: "Scale unit saved", variant: "success" });
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/app" as Href);
    }
  };

  return (
    <ScreenMain edges={[]}>
      <ScreenHeader scrollY={scrollY}>
        <ScreenHeaderBackButton />
        <ScreenHeaderTitle revealOnScroll title="Scale Unit" />
      </ScreenHeader>

      <ScreenMainScrollView
        scrollViewProps={{ onScroll }}
        safeAreaProps={{ edges: ["left", "right"] }}
      >
        <ScreenMainTitle
          title="Scale unit"
          description="Set this to match your kitchen scale so scanned weights are read correctly."
        />

        <View style={styles.options}>
          {OPTIONS.map((option) => {
            const isSelected = option.unit === selected;
            return (
              <Button
                key={`scale-unit-${option.unit}`}
                variant="base"
                size="base"
                onPress={() => {
                  setSelected(option.unit);
                }}
              >
                <Surface style={styles.card}>
                  <View style={styles.cardText}>
                    <Text weight="600">{UNIT_LABEL[option.unit]}</Text>
                    <Text size="14" color={getColor("mutedForeground")}>
                      {option.description}
                    </Text>
                  </View>
                  {isSelected && (
                    <CheckIcon size={20} color={getColor("primary")} />
                  )}
                </Surface>
              </Button>
            );
          })}
        </View>
      </ScreenMainScrollView>

      <ScreenFooter>
        <ScreenFooterButton onPress={handleSave}>Save</ScreenFooterButton>
      </ScreenFooter>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  options: {
    gap: 8,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    gap: 16,
  },
  cardText: {
    gap: 2,
  },
});
