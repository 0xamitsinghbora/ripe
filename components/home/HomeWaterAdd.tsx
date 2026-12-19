import { format, startOfDay } from "date-fns";
import { CheckIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useMMKVNumber } from "react-native-mmkv";
import Button from "@/components/ui/Button";
import ModalSheet from "@/components/ui/ModalSheet";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import { trackEvent } from "@/lib/analytics";
import {
  flOzToMl,
  formatFluid,
  getDailyHydration,
  getQuickWaterMl,
  QUICK_WATER_KEY,
  logHydration,
  removeHydrationLog,
  setQuickWaterMl,
} from "@/lib/nutrition/hydration";
import type { MeasurementSystem } from "@/shared/domain";
import { parseLocaleFloat } from "@/shared/math";
import useKeyboardHeight from "@/lib/ui/useKeyboardHeight";
import { storage } from "@/lib/storage/mmkv";
import { haptic } from "@/lib/ui/haptics";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

/** No glass is bigger than this; a typo like 2500 for 250 shouldn't count. */
const MAX_ML = 3000;

/** Adds water to a day with a toast to undo it; a stronger buzz when it reaches the target. */
export function addWater(
  amountMl: number,
  date: Date,
  system: MeasurementSystem,
  targetMl: number,
  source: "home_quick" | "home_sheet",
) {
  const dayKey = format(date, "yyyy-MM-dd");
  const before = getDailyHydration(dayKey).totalMl;
  const log = logHydration(amountMl, dayKey);
  const entryId = log.entries[0]?.id;
  const goalReached = log.totalMl >= targetMl;
  if (before < targetMl && goalReached) haptic.success();
  else haptic.light();
  trackEvent("water_logged", {
    amount_ml: Math.round(amountMl),
    total_ml: Math.round(log.totalMl),
    target_ml: Math.round(targetMl),
    goal_reached: goalReached,
    source,
  });
  Toast.show({
    text: `Logged ${formatFluid(amountMl, system)} water`,
    action: entryId
      ? {
          label: "Undo",
          onPress: () => {
            removeHydrationLog(entryId, dayKey);
          },
        }
      : undefined,
  });
}

/** The usual glass: the size last picked on the sheet, live. */
export function useQuickWaterMl(system: MeasurementSystem): number {
  const [stored] = useMMKVNumber(QUICK_WATER_KEY, storage);
  return stored && stored > 0 ? stored : getQuickWaterMl(system);
}

/** Days that haven't happened yet take no water. */
export function canAddWater(date: Date): boolean {
  return startOfDay(date).getTime() <= startOfDay(new Date()).getTime();
}

type Props = {
  /** The day shown (local midnight): water goes on that day. */
  date: Date;
  system: MeasurementSystem;
  targetMl: number;
};

/** The sheet's sizes: named the way people think of them, the amount underneath. */
function waterSizes(system: MeasurementSystem) {
  return [
    { key: "glass", label: "Glass", amountMl: system === "imperial" ? Math.round(flOzToMl(8)) : 250 },
    { key: "small", label: "Small bottle", amountMl: 500 },
    { key: "large", label: "Large bottle", amountMl: 1000 },
  ] as const;
}

/**
 * Hold on +: glass, small bottle, large bottle, or a custom amount. A pick is
 * added and becomes what + adds.
 */
export function WaterSheet({
  visible,
  date,
  system,
  targetMl,
  onClose,
}: Props & {
  visible: boolean;
  onClose: () => void;
}) {
  const { color } = useColors();
  const [other, setOther] = useState("");
  const [customOpen, setCustomOpen] = useState(false);
  const selectedMl = useQuickWaterMl(system);
  const keyboardHeight = useKeyboardHeight();
  const sizes = waterSizes(system);
  const unit = system === "imperial" ? "fl oz" : "ml";
  // A default that isn't one of the three is a custom one: show it on the Custom tile.
  const customSelected = !sizes.some((size) => size.amountMl === Math.round(selectedMl));

  const close = () => {
    setOther("");
    setCustomOpen(false);
    onClose();
  };
  const onPick = (amountMl: number) => {
    setQuickWaterMl(amountMl);
    close();
    addWater(amountMl, date, system, targetMl, "home_sheet");
  };

  const parsed = parseLocaleFloat(other);
  const otherMl = Number.isFinite(parsed) && parsed > 0 ? (system === "imperial" ? flOzToMl(parsed) : parsed) : 0;
  const otherValid = otherMl > 0 && otherMl <= MAX_ML;

  const tile = (key: string, label: string, amount: string, selected: boolean, onPress: () => void) => (
    <PressableScale
      key={key}
      scaleTo={0.95}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${label}, ${amount}`}
      onPress={onPress}
      style={[
        styles.size,
        {
          backgroundColor: color(selected ? "info" : "fill", selected ? 0.14 : 1),
          borderColor: selected ? color("info") : "transparent",
        },
      ]}
    >
      <Text variant="headline" numberOfLines={1}>
        {label}
      </Text>
      <Text variant="subhead" weight="600" numeric color={color("info")} numberOfLines={1}>
        {amount}
      </Text>
      {selected ? (
        <View style={[styles.check, { backgroundColor: color("info") }]}>
          <CheckIcon size={10} strokeWidth={3} color={color("surface")} />
        </View>
      ) : null}
    </PressableScale>
  );

  return (
    <ModalSheet visible={visible} onClose={close}>
      <View style={styles.sheetHeader}>
        <Text variant="title2">Add water</Text>
        <Text variant="subhead" tone="textSecondary">
          Pick a size to add it. The + button adds that size from now on.
        </Text>
      </View>
      <View style={styles.sizes}>
        {sizes.map((size) =>
          tile(
            size.key,
            size.label,
            formatFluid(size.amountMl, system),
            !customOpen && size.amountMl === Math.round(selectedMl),
            () => {
              onPick(size.amountMl);
            }
          )
        )}
        {tile(
          "custom",
          "Custom",
          customSelected ? formatFluid(selectedMl, system) : "Any amount",
          customOpen || customSelected,
          () => {
            haptic.selection();
            setCustomOpen(true);
          }
        )}
      </View>
      {customOpen ? (
        <View style={styles.other}>
          <TextInput
            autoFocus
            label="Amount"
            suffix={unit}
            value={other}
            onChangeText={setOther}
            keyboardType="decimal-pad"
            returnKeyType="done"
            onSubmitEditing={() => {
              if (otherValid) onPick(otherMl);
            }}
            containerStyle={styles.otherInput}
          />
          <Button
            style={styles.otherAdd}
            disabled={!otherValid}
            onPress={() => {
              onPick(otherMl);
            }}
          >
            Add
          </Button>
        </View>
      ) : null}
      {/* Lifts the field and Add above the keyboard (the sheet's own bottom inset sits under it). */}
      {customOpen && keyboardHeight > 0 ? <View style={{ height: keyboardHeight - space["2xl"] }} /> : null}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  sheetHeader: {
    gap: space.xs,
  },
  // Two by two: room for "Small bottle" and "Any amount" at full size.
  sizes: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
  },
  size: {
    flexGrow: 1,
    flexBasis: "45%",
    minWidth: 0,
    paddingHorizontal: space.sm,
    minHeight: minTouch + space.lg,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    paddingVertical: space.sm,
  },
  check: {
    position: "absolute",
    top: space.xs,
    end: space.xs,
    width: 16,
    height: 16,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  other: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: space.sm,
  },
  // As tall as the field beside it.
  otherAdd: {
    height: "auto",
    alignSelf: "stretch",
  },
  otherInput: {
    flex: 1,
  },
});
