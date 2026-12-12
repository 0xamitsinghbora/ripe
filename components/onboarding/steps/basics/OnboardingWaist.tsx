import Button from "@/components/ui/Button";
import WheelPicker, { WHEEL_ROW_HEIGHT, useFittedWheelRows } from "@/components/ui/WheelPicker";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { getCurrentTrouser, neutralTrouserSize } from "@/lib/body/assessBody";
import { useTranslation } from "@/lib/i18n";
import { minTouch, space } from "@/lib/ui/tokens";
import { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { useAdvanceAfterPick } from "../../OnboardingAdvance";
import OnboardingStep from "../../OnboardingStep";

/** Trouser waist sizes, inches: every size, odd ones too, up to big sizes. */
const SIZES = {
  male: { min: 24, max: 56 },
  female: { min: 22, max: 52 },
};

/**
 * Trouser waist size, from memory. It tells fat from muscle where height and
 * weight can't, and needs no tape. The centered size is what Next saves. The
 * wheel starts at the size height and weight already suggest (saved on
 * arrival), so a quick Next changes nothing; "I'm not sure" clears it and
 * moves on.
 */
export default function OnboardingWaist() {
  const { data, setData, picked, markPicked } = useOnboardingContext();
  const { t } = useTranslation();
  const advance = useAdvanceAfterPick();
  const selected = getCurrentTrouser(data);
  const { min, max } = SIZES[data.sex ?? "male"];
  const start = Math.min(max, Math.max(min, neutralTrouserSize(data)));
  const sizes = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const label = (size: number) => t("onboarding.waist.size", { size });
  const isInRange = selected !== undefined && selected >= min && selected <= max;
  const shown = isInRange ? selected : start;

  // Once, on first arrival: the wheel shows a size, so that size is the
  // answer unless they say they're not sure. Not again on Back, which would
  // overwrite "I'm not sure" (ISS-004).
  const savedOnArrival = useRef(false);
  useEffect(() => {
    if (savedOnArrival.current) return;
    savedOnArrival.current = true;
    if (picked.waist) return;
    markPicked("waist");
    if (isInRange) return;
    setData((prev) => ({ ...prev, trouser: { size: start, weight: prev.weight } }));
  }, [isInRange, start, setData, picked.waist, markPicked]);

  // Room left for the "not sure" button and its gap.
  const wheelFit = useFittedWheelRows(72);

  return (
    <OnboardingStep title={t("onboarding.waist.title")} description={t("onboarding.waist.description")}>
      <View style={styles.container} onLayout={wheelFit.onLayout}>
        {wheelFit.rows === null ? null : (
          <View style={{ height: WHEEL_ROW_HEIGHT * wheelFit.rows }}>
            <WheelPicker
              data={sizes.map(label)}
              initialValue={label(shown)}
              visibleRows={wheelFit.rows}
              accessibilityLabel={t("onboarding.waist.title")}
              onValueChange={(text) => {
                const size = sizes.find((s) => label(s) === text);
                if (size === undefined) return;
                setData((prev) => ({ ...prev, trouser: { size, weight: prev.weight } }));
              }}
            />
          </View>
        )}
        {/* Always shown, so the layout never changes height. */}
        <Button
          variant="secondary"
          size="md"
          style={styles.notSure}
          onPress={() => {
            setData((prev) => ({ ...prev, trouser: undefined }));
            advance();
          }}
        >
          {t("onboarding.waist.notSure")}
        </Button>
      </View>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    gap: space.lg,
  },
  notSure: {
    alignSelf: "center",
    minHeight: minTouch,
  },
});
