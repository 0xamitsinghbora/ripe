import type { CoachAskResponse } from "../../../shared/api";

/** Most follow-up chips shown under an answer. */
export const MAX_FOLLOW_UPS = 3;
/** Longer than this no longer fits a chip. */
const MAX_FOLLOW_UP_CHARS = 60;

/**
 * Reads the model's coach reply defensively. Null when there is no answer.
 * Follow-ups are trimmed, deduped, kept short and never repeat the question.
 */
export function readCoachAnswer(raw: unknown, question: string): CoachAskResponse | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const answer = typeof record.answer === "string" ? record.answer.trim() : "";
  if (!answer) return null;

  const seen = new Set([question.trim().toLowerCase().replace(/\?+$/, "")]);
  const followUps: string[] = [];
  for (const item of Array.isArray(record.followUps) ? record.followUps : []) {
    if (typeof item !== "string") continue;
    const text = item.trim().replace(/\s+/g, " ");
    const key = text.toLowerCase().replace(/\?+$/, "");
    if (!text || text.length > MAX_FOLLOW_UP_CHARS || seen.has(key)) continue;
    seen.add(key);
    followUps.push(text);
    if (followUps.length === MAX_FOLLOW_UPS) break;
  }
  return followUps.length > 0 ? { answer, followUps } : { answer };
}
