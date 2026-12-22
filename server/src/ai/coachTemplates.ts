import type { CoachAskRequest } from "../../../shared/api";
import { DIETARY_PREFERENCES } from "../../../shared/plans";
import { ingredientConflicts } from "../../../shared/nutrition/ingredientConflicts";

type CoachTemplateInput = Pick<CoachAskRequest, "question" | "persona" | "context">;

const OFF_TOPIC_RE = /\b(politic|election|prime minister|president|stock market|crypto|bitcoin|javascript|python|typescript|write code|homework|essay)\b/i;
const WATER_RE = /\b(water|hydrat|drink enough|ml left|litres?|liters?)\b/i;
const RECALIBRATION_RE = /\b(why didn'?t .* (calori|tdee|target|burn)|recalibrat|check-?in|water day|cold[- ]start|14 days?)\b/i;
const PERIOD_WATER_RE = /\b(?:period|cycle|pms|menstrua\w*)\b/i;
const SODIUM_WATER_RE = /\b(?:sodium|salty|salt|cheat meal|eating out|takeout)\b/i;
const WEIGHT_SPIKE_RE = /\b(?:weight|scale|jumped|gain(?:ed|ing)?|spike|up|bloat\w*|water)\b/i;
const PROTEIN_OR_DAY_RE = /\b(protein|calori|kcal|macro|remaining|ahead|what should i eat|tonight|skip(?:ped)?|hit my)\b/i;
/** What the daily summary answers: what to eat now, or how today's numbers stand. */
const WHAT_TO_EAT_RE = /\b(what (?:should|can|do) i (?:eat|have)|what to eat|on track)\b/i;
const NUTRIENT_RE = /\b(protein|calori\w*|kcal|macros?)\b/i;
const TODAY_RE = /\b(today|tonight|left|remaining|so far)\b/i;

function asksAboutToday(question: string): boolean {
  return WHAT_TO_EAT_RE.test(question) || (NUTRIENT_RE.test(question) && TODAY_RE.test(question));
}

function roundNum(n: number | undefined): number {
  return typeof n === "number" && Number.isFinite(n) ? Math.round(n) : 0;
}

/**
 * Deterministic coach template engine: answers frequent status, water, TDEE FAQ,
 * and off-topic questions in 0 LLM tokens, and serves as a zero-cost fallback
 * for free-tier users or Gemini outages grounded strictly in the submitted context.
 */
export function tryCoachTemplate(
  input: CoachTemplateInput,
  options: { allowDailySummary?: boolean } = {},
): string | null {
  const q = input.question.trim();
  const { context, persona } = input;
  const { targets, today, plan = [], profile } = context;

  // 1. Deterministic off-topic guard (saves output tokens on abuse/trivia).
  if (OFF_TOPIC_RE.test(q) && !PROTEIN_OR_DAY_RE.test(q) && !WATER_RE.test(q)) {
    return "I coach on nutrition, training, and personal wellness inside Ripe—ask me about today's meals, macros, recovery, or workout plan.";
  }

  // 2. Deterministic TDEE / check-in FAQ (no need to pay Gemini to restate Ripe's check-in rules).
  if (RECALIBRATION_RE.test(q)) {
    return "Ripe holds calorie changes until enough clean weigh-ins settle your trend (14 days cold-start, or 21 days when weight swings are noisy or during period water retention). Keep logging meals accurately and step on the scale under the same morning routine so your next check-in recalibrates cleanly.";
  }

  // 2b. Reassurance templates for common transient water-weight jumps.
  if (PERIOD_WATER_RE.test(q) && WEIGHT_SPIKE_RE.test(q) && !/\b(?:workout|exercise|train|cramp)/i.test(q)) {
    return "A 1–2 kg jump around your period is almost always water retention, not fat gain—hormone shifts hold extra fluid for a few days. Ripe masks those water days so they don't distort your trend or calorie target. Keep steady hydration, gentle movement, and normal meals; it settles within a few days.";
  }
  if (SODIUM_WATER_RE.test(q) && WEIGHT_SPIKE_RE.test(q)) {
    return "A sudden scale jump after a salty or restaurant meal is temporary water weight from sodium and extra glycogen, not fat—you'd need ~7,700 extra kcal to gain 1 kg of fat. Return to your regular meals, drink plenty of water, and check your 7-day trend in a couple of days.";
  }

  // 3. Deterministic hydration check grounded in today's water target.
  if (WATER_RE.test(q) && targets?.waterMl && targets.waterMl > 0) {
    const drank = roundNum(today.waterMl);
    const goal = roundNum(targets.waterMl);
    const left = Math.max(0, goal - drank);
    if (left === 0) {
      return `You've already hit today's ${goal.toLocaleString("en-US")} ml hydration target (${drank.toLocaleString("en-US")} ml logged). Keep steady sips around training.`;
    }
    return `You're at ${drank.toLocaleString("en-US")} of ${goal.toLocaleString("en-US")} ml today—about ${left.toLocaleString("en-US")} ml left. One large glass before your next meal closes half that gap.`;
  }

  // 4. Daily gap summary for the free tier, only when that is the question: "my knee hurts" needs a real answer.
  if (options.allowDailySummary && targets && asksAboutToday(q)) {
    const eatenKcal = roundNum(today.eaten?.kcal);
    const eatenP = roundNum(today.eaten?.proteinG);
    const targetKcal = roundNum(targets.kcal);
    const targetP = roundNum(targets.proteinG);
    const remKcal = Math.max(0, targetKcal - eatenKcal);
    const remP = Math.max(0, targetP - eatenP);
    const ahead = plan.filter((m) => m.status === "ahead");
    const diet = DIETARY_PREFERENCES.find((d) => d === profile.diet);
    const nextMeal = ahead.find((m) => {
      const clash = ingredientConflicts(m.name, diet, profile.allergies ?? []);
      return clash.diet.length === 0 && clash.allergies.length === 0;
    });

    if (remP >= 20) {
      const suggestion = nextMeal
        ? `Your upcoming ${nextMeal.slot} (${nextMeal.name}${nextMeal.proteinG ? `, ${roundNum(nextMeal.proteinG)} g protein` : ""}) is the cleanest anchor.`
        : "Add a high-protein anchor (paneer, curd/soy, eggs, or lean meat matching your diet) to close the gap.";
      const directLead = persona.tone === "direct" ? `Protein gap first: ${remP} g left out of ${targetP} g.` : `You have ${remP} g protein and ${remKcal} kcal left for today.`;
      return `${directLead} ${suggestion}`;
    }

    if (targetKcal > 0) {
      return nextMeal
        ? `You're tracking well: ${eatenKcal}/${targetKcal} kcal and ${eatenP}/${targetP} g protein logged so far. Stay on ${nextMeal.slot} (${nextMeal.name}) to finish the day cleanly.`
        : `You're at ${eatenKcal}/${targetKcal} kcal and ${eatenP}/${targetP} g protein today—keep portions steady for the rest of the evening.`;
    }
  }

  return null;
}
