/**
 * Deterministic extractor for `<script type="application/ld+json">` `@type: "Recipe"`
 * blocks on public recipe web pages. Costs zero AI tokens when present.
 */

export type JsonLdRecipe = {
  name: string;
  ingredients: string[];
  instructions: string[];
  prepMinutes?: number;
  cookMinutes?: number;
  rawText: string;
};

const LD_JSON_RE = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;

function parseIsoDurationMinutes(value: unknown): number | undefined {
  if (typeof value !== "string") return undefined;
  const match = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/i.exec(value.trim());
  if (!match) return undefined;
  const days = Number(match[1] || 0);
  const hours = Number(match[2] || 0);
  const mins = Number(match[3] || 0);
  const total = days * 1440 + hours * 60 + mins;
  return total > 0 && total <= 720 ? total : undefined;
}

function isRecipeNode(node: unknown): node is Record<string, unknown> {
  if (!node || typeof node !== "object") return false;
  const type = (node as Record<string, unknown>)["@type"];
  if (typeof type === "string") return type.toLowerCase() === "recipe";
  if (Array.isArray(type)) {
    return type.some((t) => typeof t === "string" && t.toLowerCase() === "recipe");
  }
  return false;
}

function findRecipeNode(parsed: unknown): Record<string, unknown> | null {
  if (isRecipeNode(parsed)) return parsed;
  if (Array.isArray(parsed)) {
    for (const item of parsed) {
      const hit = findRecipeNode(item);
      if (hit) return hit;
    }
    return null;
  }
  if (parsed && typeof parsed === "object") {
    const graph = (parsed as Record<string, unknown>)["@graph"];
    if (Array.isArray(graph)) return findRecipeNode(graph);
  }
  return null;
}

function readInstructions(raw: unknown): string[] {
  if (!raw) return [];
  if (typeof raw === "string") {
    return raw
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => s.length > 3)
      .slice(0, 15);
  }
  if (Array.isArray(raw)) {
    const out: string[] = [];
    for (const item of raw) {
      if (typeof item === "string" && item.trim()) {
        out.push(item.trim());
      } else if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>;
        if (typeof obj.text === "string" && obj.text.trim()) {
          out.push(obj.text.trim());
        } else if (Array.isArray(obj.itemListElement)) {
          out.push(...readInstructions(obj.itemListElement));
        }
      }
      if (out.length >= 15) break;
    }
    return out;
  }
  return [];
}

/** Extracts the first complete schema.org Recipe from raw HTML, or null if absent. */
export function extractJsonLdRecipe(html: string): JsonLdRecipe | null {
  LD_JSON_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = LD_JSON_RE.exec(html)) !== null) {
    const body = match[1].trim();
    if (!body) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(body);
    } catch {
      continue;
    }
    const node = findRecipeNode(parsed);
    if (!node) continue;
    const name = typeof node.name === "string" ? node.name.trim().slice(0, 120) : "";
    const ingredients = Array.isArray(node.recipeIngredient)
      ? node.recipeIngredient
          .filter((v): v is string => typeof v === "string" && v.trim().length > 1)
          .map((s) => s.trim().slice(0, 160))
          .slice(0, 25)
      : [];
    if (!name || ingredients.length === 0) continue;
    const instructions = readInstructions(node.recipeInstructions);
    const prepMinutes = parseIsoDurationMinutes(node.prepTime);
    const cookMinutes = parseIsoDurationMinutes(node.cookTime);
    const rawText = [
      name,
      ...ingredients,
      ...(instructions.length ? ["Steps:", ...instructions] : []),
    ]
      .join("\n")
      .slice(0, 5000);
    return { name, ingredients, instructions, prepMinutes, cookMinutes, rawText };
  }
  return null;
}
