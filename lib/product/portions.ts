export type PortionChoice = { key: "serving" | "hundred" | "custom"; label: string; grams?: number };

/** The pack's own size first, then 100, then any amount. One pack of 100 g isn't offered twice. */
export function portionChoices(servingGrams: number, unit: "g" | "ml"): PortionChoice[] {
  const serving = Math.round(servingGrams);
  const choices: PortionChoice[] = [
    { key: "hundred", label: `100 ${unit}`, grams: 100 },
    { key: "custom", label: "Custom" },
  ];
  if (serving > 0 && serving !== 100) choices.unshift({ key: "serving", label: `${serving} ${unit}`, grams: serving });
  return choices;
}

/** "8901 2345 6789": a long code is easier to check against the pack in fours. */
export function spacedBarcode(code: string): string {
  return code.replace(/\D/g, "").replace(/(\d{4})(?=\d)/g, "$1 ");
}
