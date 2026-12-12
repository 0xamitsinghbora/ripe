import { StyleSheet, View } from "react-native";
import { Href, useRouter } from "expo-router";
import { useState } from "react";
import { CheckIcon } from "lucide-react-native";

import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import {
  ScreenMain,
  ScreenMainScrollView,
  ScreenMainTitle,
} from "@/components/ui/screen/ScreenMain";
import {
  ScreenFooter,
  ScreenFooterButton,
} from "@/components/ui/screen/ScreenFooter";
import {
  getScaleUnit,
  setScaleUnit,
} from "@/lib/db/repositories/settingsRepository";
import { UNIT_LABEL, type ScaleUnit } from "@/lib/scale/units";
import { useTranslation } from "@/lib/i18n";
import { haptic } from "@/lib/ui/haptics";
import { minTouch, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

/**
 * Picks the unit the user's kitchen scale is set to.
 *
 * The scale reader needs this because unit glyphs on a scale's display are tiny
 * and inconsistent between models — asking once is far more reliable than trying
 * to OCR them off the panel.
 */

const OPTIONS: ScaleUnit[] = ["g", "kg", "oz", "lb", "ml", "floz"];

export default function ScaleUnitScreen() {
  const { color } = useColors();
  const router = useRouter();
  const [selected, setSelected] = useState<ScaleUnit>(getScaleUnit);
  const { t } = useTranslation();

  const handleSave = () => {
    setScaleUnit(selected);
    haptic.success();
    Toast.show({ text: t("scaleUnit.saved"), variant: "success" });
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/app" as Href);
    }
  };

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView
        safeAreaProps={{ edges: ["left", "right"] }}
      >
        <ScreenMainTitle
          description={t("scaleUnit.description")}
        />

        <View style={styles.options}>
          {OPTIONS.map((option) => {
            const isSelected = option === selected;
            return (
              <PressableScale
                key={`scale-unit-${option}`}
                feedback="selection"
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
                onPress={() => {
                  setSelected(option);
                }}
              >
                <Surface style={styles.card}>
                  <View style={styles.cardText}>
                    <Text weight="600">{UNIT_LABEL[option]}</Text>
                    <Text variant="subhead" tone="textSecondary">
                      {t(`scaleUnit.unit.${option}`)}
                    </Text>
                  </View>
                  {isSelected && (
                    <CheckIcon size={20} color={color("accent")} />
                  )}
                </Surface>
              </PressableScale>
            );
          })}
        </View>
      </ScreenMainScrollView>

      <ScreenFooter>
        <ScreenFooterButton onPress={handleSave}>{t("common.save")}</ScreenFooterButton>
      </ScreenFooter>
    </ScreenMain>
  );
}

const styles = StyleSheet.create({
  options: {
    gap: space.sm,
  },
  card: {
    minHeight: minTouch,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: space.lg,
    gap: 16,
  },
  cardText: {
    gap: 2,
  },
});
