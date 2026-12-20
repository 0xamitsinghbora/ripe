/** "log 2 eggs", "can you add a banana": an order to log, however politely it's put. */
const LOG_ORDER =
  /^(?:(?:please|pls|hey|can you|could you|i want to|i wanna|i need to|i'd like to|help me)\s+)*(?:log|add|track|record)\s+(?=\d|(?:an?|one|two|three|four|five|six|half|some)\b|(?:my\s+)?(?:weight|water)\s+\d)/i;

const COACH_TALK = [
  // Questions. "can" needs a person after it: "can of tuna" is food.
  /^(?:what|whats|how|hows|why|should|is|are|am|which|when|where|who|do|does|did|will|would|could|shall)\b/i,
  /^can\s+(?:i|you|u|we|my|it|this|that|someone)\b/i,
  // Greetings and thanks, on their own or before "coach".
  /^(?:hi+|hey+|hello|namaste|thanks|thank you|thx|ok|okay|good (?:morning|afternoon|evening|night))(?:\s+(?:there|coach|so much|a lot))*[\s!.]*$/i,
  /^ask\b/i,
  /^(?:(?:hi|hey|hello|ok|okay|dear)\s+)?(?:my\s+|the\s+)?coach\b/i,
  // Requests
  /^(?:please\s+|pls\s+)?(?:suggest|recommend|advise|explain|compare|help|tell me|give me|show me|teach me|make me|create|plan my|plan a)\b/i,
  /^(?:i\s+)?(?:need|want|wanna)\s+(?:to|help|advice|some advice|a plan|more energy)\b/i,
  // How someone is doing
  /^(?:i\s+)?(?:feel|feeling|can't|cant|cannot|don't|dont|keep|struggle|struggling)\b/i,
  /^(?:i\s+am|i'm|im)\s+(?!(?:having|eating|drinking)\b)/i,
  /\b(?:hurts?|hurting|aching|tired|exhausted|bloated|constipated|stressed|dizzy|nauseous|headache|injured|injury)\b/i,
  // Goals and plans
  /\b(?:los(?:e|ing) (?:weight|fat)|gain(?:ing)? (?:weight|muscle)|build(?:ing)? muscle|(?:weight|fat) loss|(?:weight|muscle) gain)\b/i,
  /\b(?:workout|training|diet|meal) plan\b/i,
  // Hindi, in either script. \b doesn't know Devanagari.
  /\b(?:kya|kaise|kitn[aei]|kyu|kyun|kyon|kab|kaunsa|konsa|khau|khaun|khaaun|karu|karun|chahiye|batao|btao|bataiye)\b/i,
  /क्या|कैसे|कितन|क्यों|बताओ|बताइए|चाहिए|खाऊ/,
];

/** The text without the order to log it: "can you add 2 eggs?" is "2 eggs". Null when it isn't one. */
export function loggedByOrder(text: string): string | null {
  const order = LOG_ORDER.exec(text);
  if (!order) return null;
  return text.slice(order[0].length).replace(/[\s?!.]+$/, "") || null;
}

/**
 * True when a line is something to say to the coach, not food that was eaten.
 * The capture bar sends these to the coach; the server refuses to log them.
 */
export function isCoachTalk(input: string): boolean {
  // Phones type a curly apostrophe.
  const text = input.trim().replace(/’/g, "'");
  if (loggedByOrder(text)) return false;
  return text.endsWith("?") || COACH_TALK.some((pattern) => pattern.test(text));
}
