import { greetingFor } from "@/lib/home/greeting";
import { keepUnits } from "@/lib/ui/keepUnits";
import { isStepsOnly, type Motivation, type ProfileData } from "@/shared/domain";
import { formatNumber } from "@/shared/math";

export type CoachDay = { mealCount: number; kcalLeft: number; proteinLeft: number };

export type IntroFacts = {
  /** The coach's own first name. */
  coach: string;
  tone: "gentle" | "balanced" | "direct";
  /** Left out: no greeting by the time of day. */
  now?: Date;
  /** The user's first name, when they gave one. */
  firstName?: string;
  /** What today's log says. */
  day?: CoachDay;
};

/**
 * The first name to greet someone by. Accounts without a name are stored with
 * the start of the email address, which nobody wants to be called.
 */
export function firstNameOf(account: { name?: string; email?: string } | null | undefined): string | undefined {
  const name = account?.name?.trim() ?? "";
  const mailbox = account?.email?.split("@")[0].toLowerCase();
  if (name === "User" || name.toLowerCase() === mailbox) return undefined;
  const first = name.split(/\s+/)[0];
  return /^\p{L}[\p{L}\p{M}'’-]+$/u.test(first) ? first : undefined;
}

const REASONS: Record<Motivation, string> = {
  health: "your health",
  family: "your family",
  confidence: "feeling good in the mirror",
  strength: "getting stronger",
  skin: "clearer skin",
  event: "your big day",
  prove: "proving it to yourself",
};

function todayLine(day: CoachDay | undefined): string | undefined {
  if (!day) return undefined;
  if (day.mealCount === 0) return "Nothing is logged yet today.";
  const kcal = Math.round(day.kcalLeft);
  const protein = Math.round(day.proteinLeft);
  if (kcal <= 0) return "You've had your calories for today.";
  const left = `${formatNumber(kcal)} kcal`;
  return protein > 0 ? `You have ${left} and ${protein} g of protein left today.` : `You have ${left} left today, and your protein is done.`;
}

/** What the coach can help with, from how the user lives right now. */
function offerLine(data: ProfileData, tone: IntroFacts["tone"]): string {
  if (data.ramzanMode) return "I'm keeping Sehri, Iftar and your water in mind. Ask me about any of them.";
  if (data.travel?.active) return "While you're travelling, ask me what to order or pick up.";
  if (isStepsOnly(data)) return "Ask me about your meals, your kitchen or your steps, with no gym pressure.";
  if (tone === "gentle") return "Ask me anything, and we'll take it one step at a time.";
  if (tone === "direct") return "What's next?";
  return "Ask me anything about food, training or your day.";
}

/** The coach's first message: who they are, where today stands, why you're doing this, and what to ask. */
export function coachIntro(data: ProfileData, facts: IntroFacts): string {
  const name = facts.firstName ? `, ${facts.firstName}` : "";
  // "Good night" is a goodbye, and the coach is just starting to talk.
  const greeting = facts.now ? greetingFor(facts.now).replace("Good night", "Good evening") : facts.firstName ? "Hi" : "";
  const reason = data.motivations?.at(0);
  return keepUnits(
    [
      greeting ? `${greeting}${name}.` : "",
      `I'm ${facts.coach}, your coach.`,
      todayLine(facts.day),
      reason ? `You said this is for ${REASONS[reason]}, and I'll keep that in mind.` : "",
      offerLine(data, facts.tone),
    ]
      .filter(Boolean)
      .join(" "),
  );
}
