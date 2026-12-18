import type { MenuScanContext, MenuScanPick, MenuScanResponse } from "../../../shared/api";

export const MAX_MENU_PICKS = 3;

/** Static rules for reading a menu; the user's numbers go in `menuScanUserPrompt`. */
export function menuScanSystemPrompt(): string {
  return `You read a restaurant menu photo for a nutrition app in India and pick dishes that fit the user's day.

Rules:
- Only pick dishes actually written on the menu, named as written.
- Give calories as a range (kcalMin to kcalMax) for the portion a restaurant serves; restaurant food uses more oil than home food.
- Fit what's left today: prefer picks under the calories left with the most protein. Never pick anything with the user's allergens; respect their diet.
- portion: a short serving description ("6 pieces", "1 plate", "1 bowl").
- reason: under 30 characters, the main reason it fits ("45 g protein", "Pairs well with 1 roti").
- box: the dish line's position on the photo as [ymin, xmin, ymax, xmax], 0-1000, only when you can see it.
- note: optional, one sentence about a popular dish that fits with a change, e.g. "Butter chicken fits too, at about 700 kcal; skip the naan."
- If the photo isn't a menu, return no picks.`;
}

export function menuScanUserPrompt(ctx: MenuScanContext): string {
  return [
    `Calories left today: ${Math.round(ctx.kcalLeft)}`,
    `Protein left today: ${Math.round(ctx.proteinLeft)} g`,
    `Diet: ${ctx.diet ?? "no restriction"}`,
    `Allergies: ${ctx.allergies?.length ? ctx.allergies.join(", ") : "none"}`,
    `Respond with ONLY valid JSON matching {"picks": [{"name","portion","kcalMin","kcalMax","proteinG","reason","box"}], "note": "..."}:`,
  ].join("\n");
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);

/** Reads the model's reply defensively: drops picks with no name or impossible calories. */
export function readMenuScan(raw: unknown): MenuScanResponse {
  const record = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const picks: MenuScanPick[] = [];
  for (const item of Array.isArray(record.picks) ? record.picks : []) {
    if (!item || typeof item !== "object") continue;
    const p = item as Record<string, unknown>;
    const name = text(p.name, 80);
    let min = num(p.kcalMin);
    let max = num(p.kcalMax);
    if (!name || min === undefined || max === undefined) continue;
    if (min > max) [min, max] = [max, min];
    if (min <= 0 || max > 3000) continue;
    const protein = num(p.proteinG);
    const box = Array.isArray(p.box) && p.box.length === 4 && p.box.every((n) => num(n) !== undefined && n >= 0 && n <= 1000)
      ? (p.box as [number, number, number, number])
      : undefined;
    picks.push({
      name,
      portion: text(p.portion, 40) ?? "1 serving",
      kcalMin: Math.round(min / 10) * 10,
      kcalMax: Math.round(max / 10) * 10,
      ...(protein !== undefined && protein >= 0 ? { proteinG: Math.round(protein) } : {}),
      reason: text(p.reason, 40) ?? "",
      ...(box ? { box } : {}),
    });
    if (picks.length === MAX_MENU_PICKS) break;
  }
  const note = text(record.note, 160);
  return note ? { picks, note } : { picks };
}
