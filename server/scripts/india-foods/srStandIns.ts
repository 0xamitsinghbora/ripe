/**
 * Amino acid stand-ins for INDB recipe ingredients that come from the UK or
 * US tables (no amino acids there): the closest USDA SR Legacy food, by exact
 * description (the build fails on a typo). Only ingredients that bring real
 * protein to recipes are listed; spices, oils and sugar don't move a recipe's
 * amino acid profile.
 *
 * Keys are INDB `food_code`s (recipes.xlsx).
 */
export const SR_STAND_INS: Record<string, string> = {
  // Besan is ground chickpea: same protein, same profile (SR has no amino acids for besan).
  A504: "Chickpeas (garbanzo beans, bengal gram), mature seeds, raw",
  L520: "Yogurt, plain, whole milk",
  O502: "Lamb, ground, raw",
  // Toasting changes water, not the amino acid profile; the untoasted rows have none.
  U511: "Bread, white, commercially prepared, toasted",
  L505: "Cheese, pasteurized process, American, without added vitamin D",
  L519: "Cream, fluid, light (coffee cream or table cream)",
  L515: "Cream, fluid, light (coffee cream or table cream)",
  L512: "Cream, fluid, heavy whipping",
  K504: "Gelatins, dry powder, unsweetened",
  A507: "Pasta, dry, unenriched",
  O501: "Ham, sliced, regular (approximately 11% fat)",
  B509: "Chickpeas (garbanzo beans, bengal gram), mature seeds, raw",
  B500: "Chickpeas (garbanzo beans, bengal gram), mature seeds, raw",
  L508: "Milk, canned, condensed, sweetened",
  G516: "Spices, chili powder",
  L500: "Cheese, cheddar (Includes foods for USDA's Food Distribution Program)",
  N500: "Chicken, broilers or fryers, meat and skin, raw",
  V501: "Cocoa, dry powder, unsweetened",
  L502: "Cheese, cottage, creamed, large or small curd",
  L516: "Milk, dry, nonfat, regular, without added vitamin A and vitamin D",
  L510: "Milk, dry, nonfat, regular, with added vitamin A and vitamin D",
  A505: "Rice flour, white, unenriched",
  U501: "Bread, whole-wheat, commercially prepared, toasted",
  U508: "Bread, whole-wheat, commercially prepared, toasted",
  U507: "Bread, white, commercially prepared, toasted",
  A510: "Bulgur, dry",
  D500: "Kale, raw",
  G510: "Spices, fennel seed",
  B506: "Tofu, raw, firm, prepared with calcium sulfate",
  D503: "Corn, sweet, yellow, raw",
  L503: "Cheese, mozzarella, whole milk",
  C500: "Broccoli, raw",
  G554: "Spices, ginger, ground",
  G523: "Spices, curry powder",
  T501: "Butter, without salt",
};

/**
 * Ingredients left out of a recipe's amino acid profile. Stock cubes are
 * listed by the cup of stock in INDB's recipes, so their weight would count
 * a cup of cube; water carries no protein.
 */
export const NO_PROTEIN_WEIGHT = new Set(["K506", "K507"]);
