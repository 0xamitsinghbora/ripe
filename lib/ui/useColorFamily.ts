import { useTheme } from "@/context/ThemeContext";
import { familyFor, type Family, type FamilyKey } from "./theme";

/**
 * A colour family (`tint`, `data`, `ink`) in the current scheme. Named apart
 * from `useFamily` in `lib/family`, which is the family-linking feature.
 */
export default function useColorFamily(key: FamilyKey): Family {
  const { scheme } = useTheme();
  return familyFor(scheme, key);
}
