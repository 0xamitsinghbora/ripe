import { normalizeSkinConcerns, type SkinConcern } from "@/shared/domain";
import { SKIN_CONCERN_COPY } from "@/shared/skin/skinFood";

/** Short value shown on the You-tab "Skin" settings row. */
export function skinSettingsValue(concerns: readonly SkinConcern[] | undefined): string {
  if (concerns === undefined) return "Not set";
  const normalized = normalizeSkinConcerns(concerns);
  if (normalized.length === 0) return "None";
  if (normalized.length <= 2) return normalized.map((c) => SKIN_CONCERN_COPY[c].label).join(", ");
  return `${normalized.length} selected`;
}
