import { space } from "@/lib/ui/tokens";

/**
 * Bottom padding for a tab screen's scroll content. Both tab bars keep
 * screens above themselves (Android's JS bar is in layout flow; iOS insets
 * scroll views automatically), so this is only breathing room at the end.
 */
export function useTabScreenBottomInset(extra: number = space["2xl"]): number {
  // Plus room for the coach floating bottom-right, so the last row can scroll clear of it.
  return extra + COACH_CLEARANCE;
}

/** Diameter of the floating coach button, shared with `CoachFab`. */
export const COACH_FAB_SIZE = 52;

/** The coach button and its gap above the bar, less the usual breathing room it overlaps. */
const COACH_CLEARANCE = COACH_FAB_SIZE - 12;
