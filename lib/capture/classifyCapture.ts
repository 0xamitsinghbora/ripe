import { lbsToKg } from "@/lib/units/conversions";
import { isCoachTalk, loggedByOrder } from "@/shared/capture/coachTalk";
import type { WeightUnit } from "@/shared/domain";

/** What someone typed or said into the capture bar. */
export type Capture =
  | { kind: "empty" }
  | { kind: "question"; text: string }
  | { kind: "weight"; kg: number }
  | { kind: "water"; ml: number }
  | { kind: "period" }
  | { kind: "set"; text: string }
  | { kind: "meal"; text: string };

const GLASS_ML = 250;
/** Outside this a "weight" is a typo or a dumbbell, not a person. */
const BODY_KG = { min: 25, max: 350 };
const MAX_WATER_ML = 5000;

const NUMBER = String.raw`(\d+(?:[.,]\d+)?)`;
const WEIGHT_UNIT = String.raw`(kgs?|kilos?|lbs?|pounds?)`;

const SAID_WEIGHT = new RegExp(
  String.raw`^(?:my\s+)?(?:body\s*)?(?:weight|i\s+weigh|weighed|i\s+weighed)(?:\s+(?:is|in\s+at))?\s*:?\s*${NUMBER}\s*${WEIGHT_UNIT}?$`,
  "i",
);
const BARE_WEIGHT = new RegExp(String.raw`^${NUMBER}\s*${WEIGHT_UNIT}$`, "i");

const WATER_UNIT = String.raw`(ml|millilit(?:er|re)s?|l|lit(?:er|re)s?|glass(?:es)?)`;
const WATER_FIRST = new RegExp(String.raw`^(?:water|paani|pani)\s*:?\s*${NUMBER}\s*${WATER_UNIT}?$`, "i");
const WATER_LAST = new RegExp(
  String.raw`^(?:drank\s+|had\s+)?(?:${NUMBER}|an?)\s*${WATER_UNIT}\s*(?:of\s+)?(?:water|paani|pani)$`,
  "i",
);

/** "period", "log period", "period started", "got my period", "on my period today". */
const PERIOD_PHRASE = /^(?:(?:log|got|started|on|having|have|track)\s+)?(?:my\s+)?periods?(?:\s+(?:started|began|came|today|now))?$/i;

/** "3 x 8", "3×8". Not "2x roti": both sides must be numbers. */
const SETS_BY_REPS = /\d\s*[x×]\s*\d/i;
const SET_WORDS = /\b(sets?|reps?)\b/i;

const numberOf = (text: string) => Number(text.replace(",", "."));

function weightOf(text: string, unit: WeightUnit): Capture | null {
  const match = SAID_WEIGHT.exec(text) ?? BARE_WEIGHT.exec(text);
  if (!match) return null;
  const said = match.at(2);
  const inLbs = said ? /^(lb|pound)/i.test(said) : unit === "lbs";
  const value = numberOf(match[1]);
  const kg = Math.round((inLbs ? lbsToKg(value) : value) * 100) / 100;
  return kg >= BODY_KG.min && kg <= BODY_KG.max ? { kind: "weight", kg } : null;
}

function waterOf(text: string): Capture | null {
  const match = WATER_FIRST.exec(text) ?? WATER_LAST.exec(text);
  if (!match) return null;
  const count = match.at(1) ? numberOf(match[1]) : 1;
  const unit = match.at(2)?.toLowerCase();
  // "water 500" is millilitres, "water 2" is glasses.
  const perUnit = unit?.startsWith("glass") || (!unit && count <= 20) ? GLASS_ML : unit?.startsWith("l") ? 1000 : 1;
  const ml = Math.round(count * perUnit);
  return ml > 0 && ml <= MAX_WATER_ML ? { kind: "water", ml } : null;
}

/**
 * Decides what a line from the capture bar is. Anything unclear is a meal:
 * that's what people log most, and the server refuses text that isn't food.
 * `unit` is the user's own weight unit, for a number with none.
 */
export function classifyCapture(input: string, unit: WeightUnit = "kg"): Capture {
  const typed = input.trim().replace(/\s+/g, " ");
  const text = loggedByOrder(typed) ?? typed;
  if (!text) return { kind: "empty" };
  if (isCoachTalk(text)) return { kind: "question", text };
  if (PERIOD_PHRASE.test(text)) return { kind: "period" };
  const measured = weightOf(text, unit) ?? waterOf(text);
  if (measured) return measured;
  if (SETS_BY_REPS.test(text) || SET_WORDS.test(text)) return { kind: "set", text };
  return { kind: "meal", text };
}
