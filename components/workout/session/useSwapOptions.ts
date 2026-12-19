import { useProfile } from "@/lib/db/hooks";
import { activeWorkoutKit } from "@/lib/travel/travelMode";
import { normalizeEquipment } from "@/lib/workout/workoutEquipment";

/** What the user can train with and what hurts, for picking another exercise. */
export default function useSwapOptions() {
  const data = useProfile().data;
  const kit = activeWorkoutKit(data).equipment;
  return { equipment: kit ? normalizeEquipment(kit) : undefined, injuries: data?.injuries ?? [] };
}
