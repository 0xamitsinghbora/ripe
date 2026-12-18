import { format, startOfDay } from "date-fns";
import { CheckIcon, DropletIcon, PlusIcon } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Keyboard, Platform, StyleSheet, View } from "react-native";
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
  formatFluidParts,
  getDailyHydration,
  getQuickWaterMl,
  QUICK_WATER_KEY,
  logHydration,
  removeHydrationLog,
  setQuickWaterMl,
} from "@/lib/nutrition/hydration";
import useDayWater from "@/lib/nutrition/useDayWater";
import type { MeasurementSystem } from "@/shared/domain";
import { parseLocaleFloat } from "@/shared/math";
import { storage } from "@/lib/storage/mmkv";
import { haptic } from "@/lib/ui/haptics";
import { continuousCurve, minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

/** The disc's size; hitSlop takes the touch area to minTouch. */
export const WATER_ADD_SIZE = 26;
/** No glass is bigger than this; a typo like 2500 for 250 shouldn't count. */
const MAX_ML = 3000;

/** Adds water to a day with a toast to undo it; a stronger buzz when it reaches the target. */
function addWater(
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
function useQuickWaterMl(system: MeasurementSystem): number {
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

/**
 * Water in one tap, on the Today card. Tap adds the usual glass, with a toast
 * to undo a mis-tap; hold opens the sheet (rendered by the card, outside its
 * pressable) to pick another size, which becomes the usual one.
 */
export default function HomeWaterAdd({ date, system, targetMl, onHold }: Props & { onHold: () => void }) {
  const { color } = useColors();
  const quickMl = useQuickWaterMl(system);

  return (
    <PressableScale
      scaleTo={0.85}
      hitSlop={(minTouch - WATER_ADD_SIZE) / 2}
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityLabel={`Add ${formatFluid(quickMl, system)} water`}
      accessibilityHint="Hold to choose another amount"
      accessibilityActions={[{ name: "longpress", label: "Add water" }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === "longpress") onHold();
      }}
      onPress={() => {
        addWater(quickMl, date, system, targetMl, "home_quick");
      }}
      onLongPress={() => {
        haptic.medium();
        onHold();
      }}
      style={[styles.disc, { backgroundColor: color("sleep", 0.18) }]}
    >
      <PlusIcon size={16} strokeWidth={2.5} color={color("sleep")} />
    </PressableScale>
  );
}

/**
 * Vibrant Hydration-pillar bento card for the Home bento grid.
 * Tap logs the usual glass (`quickMl`) with an undo toast; hold or tap Sizes opens `WaterSheet`.
 */
export function HomeWaterBentoCard({ date }: { date: Date }) {
  const { color } = useColors();
  const water = useDayWater(date);
  const quickMl = useQuickWaterMl(water.system);
  const [sheetVisible, setSheetVisible] = useState(false);

  if (!canAddWater(date)) return null;

  const valueParts = formatFluidParts(water.totalMl, water.system);
  const targetParts = formatFluidParts(water.targetMl, water.system);
  const ratio = water.targetMl > 0 ? Math.min(1, water.totalMl / water.targetMl) : 0;
  const fg = color("white");
  const fgMuted = color("white", 0.82);
  const badgeBg = color("white", 0.18);

  return (
    <View style={styles.bentoWrap}>
      <PressableScale
        scaleTo={0.98}
        delayLongPress={350}
        accessibilityRole="button"
        accessibilityLabel={`Hydration: ${valueParts.value} of ${targetParts.value} ${targetParts.unit}. Tap to add ${formatFluid(quickMl, water.system)}`}
        accessibilityHint="Hold to choose another water amount"
        onPress={() => {
          addWater(quickMl, date, water.system, water.targetMl, "home_quick");
        }}
        onLongPress={() => {
          haptic.medium();
          setSheetVisible(true);
        }}
        style={[
          styles.bentoCard,
          continuousCurve,
          { backgroundColor: color("sleep") },
        ]}
      >
        <View style={styles.bentoTop}>
          <View style={[styles.bentoIconTile, continuousCurve, { backgroundColor: badgeBg }]}>
            <DropletIcon size={17} strokeWidth={2.2} color={fg} />
          </View>
          <View style={[styles.bentoQuickPill, { backgroundColor: badgeBg }]}>
            <PlusIcon size={13} strokeWidth={2.5} color={fg} />
            <Text variant="caption" weight="700" color={fg} numeric>
              {formatFluid(quickMl, water.system)}
            </Text>
          </View>
        </View>

        <View style={styles.bentoBody}>
          <Text variant="overline" color={fgMuted} numberOfLines={1}>
            Hydration
          </Text>
          <Text variant="title2" weight="700" color={fg} numeric numberOfLines={1}>
            {valueParts.value}
            <Text variant="subhead" color={fgMuted} numeric>
              {` / ${targetParts.value} ${targetParts.unit}`}
            </Text>
          </Text>
          <View style={[styles.bentoTrack, { backgroundColor: color("white", 0.24) }]}>
            <View
              style={[
                styles.bentoFill,
                { width: `${Math.round(ratio * 100)}%`, backgroundColor: fg },
              ]}
            />
          </View>
        </View>
      </PressableScale>

      <WaterSheet
        visible={sheetVisible}
        date={date}
        system={water.system}
        targetMl={water.targetMl}
        onClose={() => {
          setSheetVisible(false);
        }}
      />
    </View>
  );
}

/** Hold on +: every glass size and a field for any other amount. A pick is added and becomes the usual glass. */
/**
 * The keyboard's height while it's up. The sheet lives in a Modal, which the
 * window doesn't resize for the keyboard, so the sheet makes room itself.
 */
function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", (e) => {
      setHeight(e.endCoordinates.height);
    });
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => {
      setHeight(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}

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
      {customOpen && keyboardHeight > 0 ? <View style={{ height: keyboardHeight - space.xl }} /> : null}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  disc: {
    width: WATER_ADD_SIZE,
    height: WATER_ADD_SIZE,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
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
  bentoWrap: {
    flex: 1,
    minWidth: 0,
  },
  bentoCard: {
    flex: 1,
    padding: space.lg,
    borderRadius: radius.lg,
    justifyContent: "space-between",
    gap: space.md,
    minHeight: 132,
  },
  bentoTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
  },
  bentoIconTile: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  bentoQuickPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderRadius: radius.full,
  },
  bentoBody: {
    gap: space.sm,
  },
  bentoTrack: {
    height: 5,
    borderRadius: radius.full,
    overflow: "hidden",
  },
  bentoFill: {
    height: "100%",
    borderRadius: radius.full,
  },
});
