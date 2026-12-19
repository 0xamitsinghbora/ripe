import type { PantryStaple } from "@/shared/domain";

const GLYPHS: Record<string, number> = { "¼": 1 / 4, "½": 1 / 2, "¾": 3 / 4, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 1 / 8 };
const GLYPH = `[${Object.keys(GLYPHS).join("")}]`;
/** "1 1/2", "1½", "1/2", "½", "2.5" or "200". */
const NUMBER_RE = new RegExp(String.raw`\d+\s+\d+\/\d+|\d+\s*${GLYPH}|\d+\/\d+|${GLYPH}|\d+(?:\.\d+)?`, "g");

function parseNumber(text: string): number {
  return text
    .replace(new RegExp(GLYPH), (glyph) => ` ${GLYPHS[glyph]}`)
    .trim()
    .split(/\s+/)
    .reduce((sum, part) => {
      const [top, bottom] = part.split("/").map(Number);
      return sum + (bottom ? top / bottom : top);
    }, 0);
}

/** Kitchen numbers: whole from 10 up, else to the nearest fraction a spoon or cup has. */
function formatNumber(value: number): string {
  if (value >= 10) return String(Math.round(value));
  const whole = Math.floor(value + 0.06);
  const rest = value - whole;
  if (rest < 0.06) return String(whole);
  const [glyph] = Object.entries(GLYPHS).reduce((best, next) =>
    Math.abs(next[1] - rest) < Math.abs(best[1] - rest) ? next : best,
  );
  return whole > 0 ? `${whole}${glyph}` : glyph;
}

/** An ingredient's amount for more or fewer servings: "1 1/2 tbsp" twice is "3 tbsp". Words stay. */
export function scaleAmount(text: string, factor: number): string {
  if (factor === 1) return text;
  return text.replace(NUMBER_RE, (match) => formatNumber(parseNumber(match) * factor));
}

/** Things nearly every kitchen has, so nobody is told to buy them. */
const BASICS = /\b(?:water|salt|namak|sugar|turmeric|haldi|jeera|cumin|masala|chilli powder|chili powder|pepper|mustard seeds?|rai|hing|asafoetida)\b/i;

const STAPLE_WORDS: Record<PantryStaple, RegExp> = {
  atta: /\batta\b|whole wheat flour/i,
  millets: /\b(?:jowar|bajra|ragi|millet)\b/i,
  besan: /\bbesan\b|gram flour/i,
  oats: /\boats\b/i,
  white_rice: /^(?!.*brown).*\brice\b/i,
  brown_rice: /\bbrown rice\b/i,
  toor_dal: /\b(?:toor|arhar)\b/i,
  moong_dal: /\bmoong\b/i,
  masoor_dal: /\bmasoor\b/i,
  chana: /\b(?:chana|chickpeas?|chole)\b/i,
  rajma: /\b(?:rajma|kidney beans?)\b/i,
  mustard_oil: /\boil\b/i,
  groundnut_oil: /\boil\b/i,
  coconut_oil: /\boil\b/i,
  sesame_oil: /\boil\b/i,
  ghee: /\bghee\b/i,
  olive_oil: /\boil\b/i,
};

/** Whether an ingredient is likely at home already: a kitchen basic, or a staple they said they stock. */
export function isLikelyAtHome(ingredient: string, pantry: readonly PantryStaple[] | undefined): boolean {
  return BASICS.test(ingredient) || (pantry ?? []).some((staple) => STAPLE_WORDS[staple].test(ingredient));
}
