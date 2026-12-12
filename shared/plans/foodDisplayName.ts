/**
 * What a plan food is called on screen. The food lists' names are keys
 * (nutrients, recipes, saved plans), so they stay as they are; this drops
 * the bits that read like database labels.
 *
 * Qualifiers that change what to cook ("Low-Fat Paneer", "Less Sugar",
 * "Skinless Breast") stay: the plan's numbers assume them.
 */
const RENAMES: Record<string, string> = {
  "Fresh Guava / Apple": "Guava or Apple",
  "Fresh Mango Cubes (Aam)": "Fresh Mango",
  "Hung Curd (Low-Fat Chakka)": "Low-Fat Hung Curd (Chakka)",
  "High-Protein Soya Chunks Curry": "Soya Chunks Curry",
  "Firm Tofu Masala (Pan-Seared)": "Tofu Masala",
  "Tofu Bhurji (Scrambled Spiced Tofu)": "Tofu Bhurji",
  "Spiced Sattu Sharbat (Roasted Gram Drink)": "Spiced Sattu Sharbat",
  "Roasted Soy Nuts (Masala)": "Masala Soy Nuts",
  "Boiled Eggs (Desi / Farm)": "Boiled Eggs",
  "Pure Desi Cow Ghee": "Desi Ghee",
  "Gluten-Free Jowar / Bajra Roti": "Jowar or Bajra Roti",
};

const JAIN_TAG = /\s*\(Jain Friendly\)/i;

/** `diet`: the user's; Jain users keep the "(Jain Friendly)" reassurance. */
export default function foodDisplayName(name: string, diet?: string): string {
  const renamed = RENAMES[name] ?? name;
  return diet === "jain" ? renamed : renamed.replace(JAIN_TAG, "");
}
