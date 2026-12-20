/** Keeps a number with its unit: "2.8 L" never breaks before the L. */
export const keepUnits = (text: string) => text.replace(/(\d) (ml|L|fl oz|kg|lbs|g|kcal)\b/g, "$1\u00A0$2");
