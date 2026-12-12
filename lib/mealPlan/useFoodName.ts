import { useProfile } from "@/lib/db/hooks";
import foodDisplayName from "@/shared/plans/foodDisplayName";

/** Turns a plan food's name into what to show this user (see `foodDisplayName`). */
export default function useFoodName(): (name: string) => string {
  const diet = useProfile().data?.dietaryPreference;
  return (name: string) => foodDisplayName(name, diet);
}
