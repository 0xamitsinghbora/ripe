import { Toast } from "@/components/ui/Toast";
import { trackEvent } from "@/lib/analytics";
import { addWeighIn, removeWeighIn } from "@/lib/db/repositories/bodyweightRepository";
import { haptic } from "@/lib/ui/haptics";
import { weightInUnit } from "@/lib/units/conversions";
import type { WeightUnit } from "@/shared/domain";

/** Saves a weigh-in for now and says so, with Undo. */
export function saveWeight(kg: number, unit: WeightUnit): void {
  const id = addWeighIn({ at: Date.now(), kg });
  trackEvent("bodyweight_logged", { unit, source: "manual", count: 1 });
  haptic.success();
  Toast.show({
    text: `Weight saved · ${weightInUnit(kg, unit)} ${unit}`,
    variant: "success",
    action: {
      label: "Undo",
      onPress: () => {
        removeWeighIn(id);
      },
    },
  });
}
