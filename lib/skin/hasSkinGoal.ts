import { normalizeSkinConcerns, type ProfileData } from "@/shared/domain";

/** True when the user opted into skin goals in onboarding/settings or already tracks face photos. */
export function hasSkinGoal(
  data: Pick<ProfileData, "motivations" | "skinConcerns"> | undefined,
  facePhotoCount = 0,
): boolean {
  if (facePhotoCount > 0) return true;
  if (!data) return false;
  if (data.motivations?.includes("skin")) return true;
  return normalizeSkinConcerns(data.skinConcerns).length > 0;
}
