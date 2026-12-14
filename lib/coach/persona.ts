import { type ProfileData, isStepsOnly } from "@/shared/domain";
import { DIET_COPY } from "@/lib/mealPlan/labels";

type CoachRole = "lean" | "tone" | "strength" | "shred" | "balance" | "fatLoss" | "muscle";
type CoachGender = "male" | "female";
type CoachRegion = "south_asian";
type CoachingTone = "gentle" | "balanced" | "direct";
export type CoachPortraitKey = `${CoachRegion}_${CoachGender}`;

type CoachSuggestion = {
  id: string;
  label: string;
  ask: string;
};

type CoachPersonaOptions = {
  tone?: CoachingTone;
  hour?: number;
};

export type CoachPersona = {
  /** A first name that fits the user's part of the world and gender. */
  name: string;
  /** "Strength Guru", "Lean Coach": the authority, from the goal. */
  title: string;
  /** One line on what they know about you: "Vegetarian · South Indian kitchen · 4 meals a day". */
  specialty: string;
  role: CoachRole;
  region: CoachRegion;
  tone: CoachingTone;
  /** Personalized greeting matched to user's tone, culture, life stage, and active modes. */
  intro: string;
  /** Short context tags surfaced on the coach's digital-twin card. */
  tags: string[];
  /** Personalized quick-ask chips tailored to what we know about the user. */
  suggestions: CoachSuggestion[];
  /** For the avatar fallback. */
  initial: string;
  /** Matches the coach's name and user's gender so the digital twin aligns with who is speaking. */
  gender: CoachGender;
  /** Unified animated digital-twin portrait asset key matched to region and gender. */
  portrait: CoachPortraitKey;
};

type NamePool = "north" | "south" | "west" | "east" | "india";

/**
 * First names by Indian kitchen region. Even indices (0, 2, 4) are men's
 * names, odd indices (1, 3, 5) are women's names so the digital-twin coach
 * aligns cleanly with the user's gender and cultural context.
 */
const NAMES: Record<NamePool, readonly string[]> = {
  north: ["Arjun", "Meera", "Kabir", "Ananya", "Vikram", "Simran"],
  south: ["Karthik", "Divya", "Arvind", "Lakshmi", "Pranav", "Kavya"],
  west: ["Rohan", "Isha", "Aditya", "Gauri", "Nikhil", "Radhika"],
  east: ["Arnab", "Riya", "Sourav", "Ishita", "Debashish", "Payel"],
  india: ["Arjun", "Meera", "Karthik", "Ananya", "Rohan", "Divya"],
};

function namePool(data: ProfileData): NamePool {
  return data.indianRegion ?? "india";
}

/** The goal decides what the coach is an authority on. */
function roleOf(data: ProfileData): CoachRole {
  switch (data.goalOption) {
    case "slim":
      return "lean";
    case "toned":
      return "tone";
    case "muscular":
      return "strength";
    case "ultra_lean":
      return "shred";
    case "stay":
      return "balance";
  }
  if (data.goal === "lose") return "fatLoss";
  if (data.goal === "gain") return data.trainingFocus === "strength" ? "strength" : "muscle";
  return "balance";
}

function portraitFor(region: CoachRegion, gender: CoachGender): CoachPortraitKey {
  return `${region}_${gender}`;
}

function resolveTone(data: ProfileData, explicit?: CoachingTone): CoachingTone {
  if (explicit) return explicit;
  const motivations = data.motivations ?? [];
  if (data.goalOption === "ultra_lean" || motivations.includes("prove")) return "direct";
  return "balanced";
}

const ROLE_LABELS: Record<CoachRole, string> = {
  lean: "Lean",
  tone: "Physique",
  strength: "Strength",
  shred: "Shred",
  balance: "Fitness",
  fatLoss: "Fat-loss",
  muscle: "Muscle",
};

const KITCHEN_LABELS: Record<string, string> = {
  north: "North Indian kitchen",
  south: "South Indian kitchen",
  west: "West Indian kitchen",
  east: "East Indian kitchen",
};

const TRAINING_LABELS: Record<string, string> = {
  hypertrophy: "Muscle building",
  strength: "Strength training",
  fitness: "Fitness training",
};

const SUGGESTIONS = {
  dinner: "What should I eat for dinner?",
  track: "Am I on track today?",
  morningPlan: "How should I pace my meals today?",
  craving: "I'm craving something sweet. What can I have?",
  eatOut: "I'm eating out tonight. What should I order?",
  ramzan: "How should I balance Sehri & Iftar protein tonight?",
  travel: "What's an easy meal swap while I'm travelling?",
  messTiffin: "How do I upgrade my mess or tiffin meal today?",
  steadyEnergy: "What keeps my energy and blood sugar steady today?",
  recoveryBone: "How can I support recovery and bone strength today?",
  stepsDay: "How do I pair today's steps with my meals?",
  workoutFuel: "What should I eat around training today?",
} as const;

function buildIntro(
  data: ProfileData,
  name: string,
  title: string,
  tone: CoachingTone,
  hour: number | undefined,
): string {
  const timeGreeting =
    hour !== undefined
      ? hour < 12 ? "Good morning." : hour < 17 ? "Good afternoon." : "Good evening."
      : "";
  const prefix = timeGreeting ? `${timeGreeting} ` : "";

  if (data.ramzanMode) {
    return `${prefix}I'm ${name}, your ${title}. I'm tracking your Sehri, Iftar and evening hydration around your fasting hours.`;
  }
  if (data.travel?.active) {
    return `${prefix}I'm ${name}, your ${title}. While you're travelling, ask me for quick hotel, dining-out or on-the-road swaps.`;
  }
  if (isStepsOnly(data)) {
    return `${prefix}I'm ${name}, your ${title}. I focus on your daily meals, home kitchen and step routine—no gym pressure.`;
  }
  if (tone === "direct") {
    return `${prefix}I'm ${name}, your ${title}. I've got your targets, today's logs and your plan—let's keep the next move sharp.`;
  }
  if (tone === "gentle") {
    return `${prefix}I'm ${name}, your ${title}. I know your routine and kitchen setup—ask me anytime and we'll take it one step at a time.`;
  }
  return `${prefix}I'm ${name}, your ${title}. I know your plan, today's logs and your goal. Ask me anything about food, training or your day.`;
}

function buildSuggestions(data: ProfileData, hour: number | undefined): CoachSuggestion[] {
  const list: CoachSuggestion[] = [];
  const pushUnique = (id: string, text: string) => {
    if (list.length >= 4 || list.some((item) => item.id === id)) return;
    list.push({ id, label: text, ask: text });
  };

  if (data.ramzanMode) {
    pushUnique("ramzan", SUGGESTIONS.ramzan);
  }
  if (data.travel?.active) {
    pushUnique("travel", SUGGESTIONS.travel);
  }
  const cooks = Object.values(data.mealCooks ?? {});
  if (cooks.includes("mess") || cooks.includes("tiffin")) {
    pushUnique("messTiffin", SUGGESTIONS.messTiffin);
  }
  if (data.lifestyleConditions?.length) {
    pushUnique("steadyEnergy", SUGGESTIONS.steadyEnergy);
  }
  if (data.menopauseStage) {
    pushUnique("recoveryBone", SUGGESTIONS.recoveryBone);
  }
  if (isStepsOnly(data)) {
    pushUnique("stepsDay", SUGGESTIONS.stepsDay);
  } else if (data.trainingFocus === "strength" || data.trainingFocus === "hypertrophy" || data.goalOption === "muscular") {
    pushUnique("workoutFuel", SUGGESTIONS.workoutFuel);
  }

  if (hour !== undefined && hour < 12) {
    pushUnique("track", SUGGESTIONS.morningPlan);
  } else {
    pushUnique("dinner", SUGGESTIONS.dinner);
  }
  pushUnique("track", SUGGESTIONS.track);
  pushUnique("craving", SUGGESTIONS.craving);
  pushUnique("eatOut", SUGGESTIONS.eatOut);

  return list;
}

/** Small and stable: the same profile always gets the same coach. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Who the coach is for this user: an Indian first name, a unified animated
 * digital-twin portrait (`south_asian`, `male`/`female`), an authority title
 * from their goal, and personalized tone, intro, and quick-ask prompts.
 */
export function coachPersona(data: ProfileData | undefined, options?: CoachPersonaOptions): CoachPersona {
  if (!data) {
    const title = "Fitness Guru";
    return {
      name: "Ripe",
      title,
      specialty: "",
      role: "balance",
      region: "south_asian",
      tone: "balanced",
      intro: `I'm Ripe, your ${title}. I know your plan, today's logs and your goal. Ask me anything about food, training or your day.`,
      tags: [],
      suggestions: [
        { id: "dinner", label: "What should I eat for dinner?", ask: "What should I eat for dinner?" },
        { id: "track", label: "Am I on track today?", ask: "Am I on track today?" },
        { id: "craving", label: "I'm craving something sweet. What can I have?", ask: "I'm craving something sweet. What can I have?" },
        { id: "eatOut", label: "I'm eating out tonight. What should I order?", ask: "I'm eating out tonight. What should I order?" },
      ],
      initial: "R",
      gender: "female",
      portrait: "south_asian_female",
    };
  }

  const pool = namePool(data);
  const region: CoachRegion = "south_asian";
  const names = NAMES[pool];
  // Names alternate [male, female, ...]: match the user's sex so the digital-twin coach reflects them.
  const gender: CoachGender = data.sex === "female" ? "female" : "male";
  const genderIndices = gender === "male" ? [0, 2, 4] : [1, 3, 5];
  const slot = hash(`${data.birthDate}:${data.sex}:IN:${data.indianRegion ?? ""}`) % genderIndices.length;
  const name = names[genderIndices[slot]];
  const role = roleOf(data);
  const roleLabel = ROLE_LABELS[role];
  const title = `${roleLabel} Guru`;
  const tone = resolveTone(data, options?.tone);

  const pref = data.dietaryPreference;
  const diet = pref && pref !== "none" ? DIET_COPY[pref].label : undefined;
  const kitchen = data.indianRegion ? KITCHEN_LABELS[data.indianRegion] : undefined;
  const training = isStepsOnly(data)
    ? "Diet & daily steps"
    : data.trainingFocus
      ? TRAINING_LABELS[data.trainingFocus]
      : undefined;

  const tags: string[] = [diet, kitchen, training].filter((v): v is string => Boolean(v));
  if (data.ramzanMode) tags.push("Ramzan rhythm");
  else if (data.travel?.active) tags.push("Travelling");
  const cooks = Object.values(data.mealCooks ?? {});
  if (cooks.includes("tiffin")) tags.push("Tiffin service");
  else if (cooks.includes("mess")) tags.push("Mess / canteen");
  else if (cooks.includes("cook")) tags.push("Cook");

  const specialty = [diet, kitchen, training].filter(Boolean).join(" · ");

  return {
    name,
    title,
    specialty,
    role,
    region,
    tone,
    intro: buildIntro(data, name, title, tone, options?.hour),
    tags: tags.slice(0, 4),
    suggestions: buildSuggestions(data, options?.hour),
    initial: name.charAt(0).toUpperCase(),
    gender,
    portrait: portraitFor(region, gender),
  };
}
