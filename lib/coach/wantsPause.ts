const PAUSE = [
  /\bpaus(?:e|ing)\b/i,
  /\b(?:take|taking|need|want) (?:a|some) (?:short |little )?(?:break|time off)\b/i,
  /\b(?:i'?m|i am|feeling|fell|got|been) (?:\w+ )?(?:sick|ill|unwell)\b(?! of)/i,
  /\b(?:i have|i've got|got|have) (?:a |the )?(?:\w+ )?(?:fever|flu|food poisoning)\b/i,
  /\b(?:i'?m|i am|we'?re|we are) (?:\w+ )?(?:travell?ing|on (?:holiday|vacation|a trip))\b/i,
];

/** True when a question to the coach sounds like a break from the plan would help. */
export function wantsPause(question: string): boolean {
  // Phones type a curly apostrophe.
  const text = question.replace(/’/g, "'");
  // "Pause between sets" is about the workout, not the plan.
  if (/\b(?:sets?|reps?|squats?|bottom)\b/i.test(text)) return false;
  return PAUSE.some((pattern) => pattern.test(text));
}
