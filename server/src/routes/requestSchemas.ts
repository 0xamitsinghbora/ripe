import { z } from "zod";
import {
  CONTAINER_KINDS,
  FOOD_REPORT_ISSUES,
  MEAL_SWAP_PREFERENCES,
  type PersonalContext,
} from "../../../shared/api";
import {
  CHECK_IN_HOLD_REASONS,
  HEALTH_MARKER_KEYS,
  KITCHEN_APPLIANCES,
  LIFESTYLE_CONDITIONS,
  LEARNED_UNITS,
  SKIN_CONCERNS,
  TRAINING_FOCUSES,
  WEIGHT_UNITS,
  WORKOUT_EQUIPMENT,
  WORKOUT_INJURIES,
  type Profile,
  type ProfileData,
} from "../../../shared/domain";
import { CULINARY_PREFERENCES, DIETARY_PREFERENCES } from "../../../shared/plans";
import { MEAL_TIMES } from "../../../shared/plans/regionalDatabases";


/** The user's containers and remembered corrections; bounded so a request stays small. */
export const PersonalSchema = z
  .object({
    containers: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(40),
          kind: z.enum(CONTAINER_KINDS),
          ml: z.number().positive().max(2000),
        })
      )
      .max(10)
      .optional(),
    renames: z
      .record(z.string().max(120), z.string().trim().min(1).max(120))
      .refine((r) => Object.keys(r).length <= 200)
      .optional(),
    portions: z
      .record(z.string().max(200), z.number().positive().max(1500))
      .refine((r) => Object.keys(r).length <= 300)
      .optional(),
    unitScale: z.partialRecord(z.enum(LEARNED_UNITS), z.number().min(0.5).max(2)).optional(),
  })
  .optional();

export const TextSchema = z.object({
  description: z.string().trim().min(1).max(2000),
  personal: PersonalSchema,
  allowModel: z.boolean().optional(),
});
export const CorrectionSchema = z.object({
  items: z
    .array(z.object({ name: z.string().min(1).max(200), grams: z.number().positive().max(5000) }))
    .max(50),
  correction: z.string().trim().min(1).max(1000),
  photoId: z.uuid().optional(),
  personal: PersonalSchema,
});
export const LabelSchema = z.object({ label: z.string().trim().min(1).max(200), personal: PersonalSchema });
export const AnalyzePhotoKeySchema = z.object({
  photoId: z.uuid(),
  personal: PersonalSchema,
  locale: z.string().regex(/^[a-z]{2}(?:-[A-Z]{2})?$/i).optional(),
});

export const PhotoHashCheckSchema = z
  .object({
    sha256: z.string().regex(/^[0-9a-f]{64}$/i).optional(),
    dHash: z.string().regex(/^[0-9a-f]{16}$/i).optional(),
    personal: PersonalSchema,
    locale: z.string().regex(/^[a-z]{2}(?:-[A-Z]{2})?$/i).optional(),
  })
  .refine((v) => Boolean(v.sha256 || v.dHash), "sha256 or dHash is required");

export const MacrosSchema = z.object({ protein: z.number(), fat: z.number(), carbs: z.number() });
export const AllergiesSchema = z.array(z.string().max(60)).max(30);
export const AppliancesSchema = z.array(z.enum(KITCHEN_APPLIANCES)).max(KITCHEN_APPLIANCES.length).optional();
export const FoodGramItemSchema = z.object({ name: z.string().trim().min(1).max(200), grams: z.number().nonnegative().max(5000) });
// Profiles are owned by the app's domain types; the generators only read a
// few optional fields, each defensively, so the shape is not re-validated here.
export const ProfileSchema = z.looseObject({}) as unknown as z.ZodType<ProfileData>;

export const PlanPreferencesSchema = z.object({
  locale: z.object({
    countryCode: z.string().max(3).optional(),
    currencySymbol: z.string().min(1).max(8),
    isIndianRegion: z.boolean(),
  }),
  dietaryPreference: z.enum(DIETARY_PREFERENCES),
  culinaryPreference: z
    .enum(CULINARY_PREFERENCES)
    .optional(),
  allergies: AllergiesSchema,
  monthlyBudget: z.string().max(40),
  profile: ProfileSchema.optional(),
});

export const MealPlanSchema = PlanPreferencesSchema.extend({
  mealsPerDay: z.number().int().min(1).max(8).optional(),
  targetCalories: z.number().min(800).max(8000).optional(),
  targetMacros: MacrosSchema.optional(),
  variant: z.number().int().min(0).max(1_000_000).optional(),
  mainDiet: PlanPreferencesSchema.shape.dietaryPreference.optional(),
  avoidFoods: z.array(z.string().trim().min(1).max(200)).max(100).optional(),
  fast: z.literal("fasting").optional(),
  days: z.union([z.literal(1), z.literal(7)]).optional(),
  month: z.number().int().min(1).max(12).optional(),
  foodPreferences: z.record(z.string(), z.number().min(-1).max(1)).optional(),
  bandit: z.looseObject({}).optional(),
  weekendBanking: z.boolean().optional(),
  ramzanMode: z.boolean().optional(),
  skipBreakfast: z.boolean().optional(),
  adaptationWeek: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).optional(),
  savedRecipes: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(120),
        name: z.string().trim().min(1).max(160),
        mealTypes: z.array(z.enum(MEAL_TIMES)).min(1).max(4),
        calories: z.number().nonnegative().max(4000),
        protein: z.number().nonnegative().max(300),
        carbs: z.number().nonnegative().max(500),
        fat: z.number().nonnegative().max(250),
        fiber: z.number().nonnegative().max(100).optional(),
        cookMinutes: z.number().nonnegative().max(360).optional(),
        dietTags: z.array(z.string().max(40)).max(12).optional(),
        allergens: z.array(z.string().max(40)).max(20).optional(),
        costEstimateInr: z.number().nonnegative().max(5000).optional(),
        foods: z
          .array(
            z.object({
              name: z.string().trim().min(1).max(200),
              grams: z.number().nonnegative().max(5000),
              calories: z.number().nonnegative().max(4000),
              protein: z.number().nonnegative().max(300),
              carbs: z.number().nonnegative().max(500),
              fat: z.number().nonnegative().max(250),
            }),
          )
          .min(1)
          .max(20),
      }),
    )
    .max(30)
    .optional(),
});

export const PlanFoodSchema = z.object({
  name: z.string().min(1).max(200),
  grams: z.number().nonnegative().max(5000),
  macros: MacrosSchema,
  calories: z.number().nonnegative().optional(),
});

export const MealSwapSchema = PlanPreferencesSchema.extend({
  meal: z.object({
    name: z.string().max(300),
    mealType: z.enum(MEAL_TIMES).optional(),
    foods: z.array(PlanFoodSchema).min(1).max(30),
    totalCalories: z.number().nonnegative().max(8000),
    totalMacros: MacrosSchema.optional(),
  }),
  slotIndex: z.number().int().min(0).max(7),
  mealsPerDay: z.number().int().min(1).max(8),
  avoidFoods: z.array(z.string().max(200)).max(100).optional(),
  dayFoods: z.array(z.string().max(300)).max(60).optional(),
  fast: z.literal("fasting").optional(),
  weekday: z.number().int().min(0).max(6).optional(),
  preference: z.enum(MEAL_SWAP_PREFERENCES).optional(),
});

export const MealRecipeSchema = z.object({
  meal: z.object({
    name: z.string().max(300),
    mealType: z.enum(MEAL_TIMES).optional(),
    foods: z.array(FoodGramItemSchema).min(1).max(30),
  }),
  dietaryPreference: PlanPreferencesSchema.shape.dietaryPreference,
  allergies: AllergiesSchema,
  appliances: AppliancesSchema,
});

export const BatchPrepSchema = z.object({
  meals: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(300),
        mealType: z.enum(MEAL_TIMES).optional(),
        days: z.number().int().min(1).max(7),
        foods: z.array(FoodGramItemSchema).min(1).max(30),
      }),
    )
    .min(1)
    .max(6),
  dietaryPreference: PlanPreferencesSchema.shape.dietaryPreference,
  appliances: AppliancesSchema,
});

export const FoodReportSchema = z.object({
  food: z.object({
    source: z.string().trim().min(1).max(40),
    id: z.union([z.string().trim().min(1).max(200), z.number()]),
    name: z.string().trim().min(1).max(300),
  }),
  issue: z.enum(FOOD_REPORT_ISSUES),
  note: z.string().trim().max(1000).optional(),
});

export const FoodRequestSchema = z.object({
  name: z.string().trim().min(1).max(200),
  note: z.string().trim().max(1000).optional(),
});

export const WorkoutPlanSchema = z.object({
  fitnessLevel: z.enum(["beginner", "intermediate", "advanced"]).optional(),
  goal: z.enum(["strength", "hypertrophy", "fitness", "fat_loss", "general"]).optional(),
  daysPerWeek: z.number().int().min(1).max(7).optional(),
  focus: z.enum(TRAINING_FOCUSES).optional(),
  profile: ProfileSchema.optional(),
  equipment: z
    .array(z.enum(WORKOUT_EQUIPMENT))
    .max(WORKOUT_EQUIPMENT.length)
    .optional(),
  injuries: z.array(z.enum(WORKOUT_INJURIES)).max(WORKOUT_INJURIES.length).optional(),
  sessionMinutes: z.number().int().min(20).max(120).optional(),
  trainingWeekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional(),
  variant: z.number().int().min(0).max(1_000_000).optional(),
  ramzanMode: z.boolean().optional(),
  seniorMode: z.boolean().optional(),
});

/** A multipart text field holding JSON; null when missing or not JSON. */
export function parseJsonField(value: unknown): unknown {
  if (typeof value !== "string") return null;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

export const MenuScanContextSchema = z.object({
  kcalLeft: z.number().min(-5000).max(10_000),
  proteinLeft: z.number().min(-500).max(1000),
  diet: z.enum(DIETARY_PREFERENCES).optional(),
  allergies: z.array(z.string().max(40)).max(20).optional(),
});

export const ProgressionSetSchema = z.object({
  weightKg: z.number().min(0).max(1500),
  reps: z.number().int().min(0).max(500),
  rpe: z.number().min(1).max(10).optional(),
  completed: z.boolean().optional(),
  type: z.enum(["normal", "working", "warmup", "dropset", "failure"]).optional(),
});

export const WorkoutProgressionSchema = z.object({
  exercises: z
    .array(
      z.object({
        key: z.string().trim().min(1).max(160),
        compound: z.boolean(),
        primary: z.array(z.string().max(40)).max(8),
        equipment: z.string().max(40).optional(),
        targetRepRange: z.string().trim().min(1).max(40),
        sessions: z
          .array(
            z.object({
              dateMs: z.number(),
              sets: z.array(ProgressionSetSchema).max(30),
            }),
          )
          .max(40),
      }),
    )
    .max(60)
    .optional(),
  mesocycleWeek: z.number().int().min(1).max(520).optional(),
  unit: z.enum(["kg", "lbs"]).optional(),
  nowMs: z.number().optional(),
  recentSessions: z
    .array(
      z.object({
        dateMs: z.number(),
        exercises: z
          .array(
            z.object({
              exerciseName: z.string().trim().min(1).max(160),
              primaryCompound: z.boolean().optional(),
              sets: z.array(ProgressionSetSchema).max(30),
            }),
          )
          .max(30),
      }),
    )
    .max(30)
    .optional(),
});

export const shortText = (max: number) => z.string().trim().max(max);
export const coachNumber = (max: number) => z.number().min(0).max(max);
export const coachSignedNumber = (max: number) => z.number().min(-max).max(max);
export const CoachMacrosSchema = z.object({
  kcal: coachNumber(20000),
  proteinG: coachNumber(2000),
  carbsG: coachNumber(3000),
  fatG: coachNumber(1000),
});
export const CoachSignedMacrosSchema = z.object({
  kcal: coachSignedNumber(20000),
  proteinG: coachSignedNumber(2000),
  carbsG: coachSignedNumber(3000),
  fatG: coachSignedNumber(1000),
});

/** The coach's context is written by the app; everything is bounded so a prompt stays small. */
export const CoachAskSchema = z.object({
  question: z.string().trim().min(1).max(1000),
  history: z
    .array(z.object({ role: z.enum(["user", "coach"]), text: shortText(2000) }))
    .max(12)
    .default([]),
  persona: z.object({
    name: shortText(40).min(1),
    title: shortText(60).min(1),
    gender: z.enum(["male", "female"]).optional(),
    role: shortText(30).optional(),
    region: shortText(30).optional(),
    tone: z.enum(["gentle", "balanced", "direct"]).optional(),
    specialty: shortText(140).optional(),
  }),
  context: z.object({
    now: z.object({ time: shortText(5), weekday: shortText(12) }),
    profile: z.object({
      sex: z.enum(["male", "female"]),
      age: z.number().int().min(10).max(120).optional(),
      heightCm: coachNumber(300).optional(),
      weightKg: coachNumber(400).optional(),
      targetWeightKg: coachNumber(400).optional(),
      goal: z.enum(["lose", "maintain", "gain"]).optional(),
      goalBody: shortText(30).optional(),
      pace: z.enum(["slow", "standard", "fast"]).optional(),
      diet: shortText(30).optional(),
      cuisine: shortText(30).optional(),
      allergies: z.array(shortText(40)).max(20).optional(),
      dislikes: z.array(shortText(60)).max(30).optional(),
      country: shortText(4).optional(),
      region: shortText(20).optional(),
      activity: shortText(30).optional(),
      dailyMovement: shortText(30).optional(),
      weeklyWorkouts: shortText(16).optional(),
      trainingExperience: shortText(20).optional(),
      trainingFocus: shortText(30).optional(),
      dietStepsOnly: z.boolean().optional(),
      workoutEquipment: z.array(shortText(30)).max(16).optional(),
      workoutSessionMinutes: z.number().int().min(5).max(240).optional(),
      injuries: z.array(shortText(30)).max(12).optional(),
      menopauseStage: shortText(30).optional(),
      conditions: z.array(shortText(40)).max(10).optional(),
      skinConcerns: z.array(z.enum(SKIN_CONCERNS)).max(SKIN_CONCERNS.length).optional(),
      motivations: z.array(shortText(30)).max(8).optional(),
      eventDaysLeft: z.number().int().min(1).max(3650).optional(),
      cookingMinutes: z.number().int().min(5).max(240).optional(),
      mealCooks: z.record(shortText(20), shortText(20)).optional(),
      travel: z.object({ active: z.boolean(), foodSetup: shortText(30).optional() }).optional(),
      nudgeTone: z.enum(["gentle", "balanced", "direct"]).optional(),
      fasting: z.boolean().optional(),
    }),
    targets: CoachMacrosSchema.extend({ waterMl: coachNumber(20000).optional() }).optional(),
    today: z.object({
      eaten: CoachMacrosSchema.optional(),
      remaining: CoachSignedMacrosSchema.optional(),
      waterMl: coachNumber(20000).optional(),
      logged: z.array(shortText(120)).max(30),
    }),
    cycle: z
      .object({
        day: z.number().int().min(1).max(180),
        lengthDays: z.number().int().min(15).max(120),
        flow: shortText(20).optional(),
        symptoms: z.array(shortText(30)).max(10).optional(),
        isWaterDay: z.boolean().optional(),
      })
      .optional(),
    plan: z
      .array(
        z.object({
          slot: shortText(40),
          name: shortText(160),
          kcal: coachNumber(5000).optional(),
          proteinG: coachNumber(500).optional(),
          status: z.enum(["eaten", "skipped", "ahead"]),
        })
      )
      .max(10)
      .optional(),
    prepTonight: z.array(shortText(200)).max(10).optional(),
  }),
});

export const CheckInSummaryBase = z.object({
  previous_tdee: z.number().positive().max(10000),
  new_tdee: z.number().positive().max(10000),
  goal_rate_kg: z.number().min(-5).max(5),
  new_daily_targets: z.object({
    kcal: z.number().positive().max(10000),
    protein_g: z.number().nonnegative().max(600),
    carbs_g: z.number().nonnegative().max(1500),
    fat_g: z.number().nonnegative().max(400),
  }),
  at_calorie_floor: z.boolean().optional(),
});
export const TrendWeightKg = z.number().positive().max(400);
export const WeeklyRateKg = z.number().min(-5).max(5);

export const CheckInRecalibrateSchema = z.object({
  profile: z.looseObject({
    targets: z.object({
      calories: z.number().positive().max(20000),
      protein: z.number().nonnegative().max(2000),
      carbs: z.number().nonnegative().max(3000),
      fat: z.number().nonnegative().max(1000),
    }),
  }) as unknown as z.ZodType<Profile>,
  weighIns: z
    .array(
      z.object({
        at: z.number(),
        kg: z.number().positive().max(400),
        isWaterDay: z.boolean().optional(),
      }),
    )
    .max(500)
    .optional(),
  meals: z
    .array(
      z.object({
        status: z.string().max(30),
        createdAt: z.number(),
        estimated: z.boolean().optional(),
        totalMacros: z
          .object({
            calories: z.number().nonnegative().max(20000),
            protein: z.number().nonnegative().max(2000),
          })
          .optional(),
        totalMicros: z.object({ fiber: z.number().nonnegative().max(1000).optional() }).optional(),
      }),
    )
    .max(2000)
    .optional(),
  useSyncedLogs: z.boolean().optional(),
  cycleWaterActive: z.boolean().optional(),
  now: z.number().optional(),
  lastLogAt: z.number().optional(),
});

export const BodyRecalibrateSchema = z.object({
  mode: z.enum(["look", "tape"]),
  profile: z.looseObject({}) as unknown as z.ZodType<Profile>,
  data: ProfileSchema,
  now: z.number().optional(),
});

export const CheckInNarrateSchema = z.object({
  summary: z.union([
    CheckInSummaryBase.extend({
      status: z.literal("calibrated"),
      delta_tdee: z.number().min(-1000).max(1000),
      trend_weight_kg: TrendWeightKg,
      weekly_rate_kg: WeeklyRateKg,
    }),
    CheckInSummaryBase.extend({
      status: z.literal("insufficient_data"),
      reason: z.enum(CHECK_IN_HOLD_REASONS),
      delta_tdee: z.literal(0),
      trend_weight_kg: TrendWeightKg.optional(),
      weekly_rate_kg: WeeklyRateKg.optional(),
    }),
  ]),
  unit: z.enum(WEIGHT_UNITS).optional(),
});

export const ParsePlanConstraintsSchema = z.object({
  note: z.string().trim().min(1).max(600),
  isIndianRegion: z.boolean().optional(),
});

export const VoiceWorkoutParseSchema = z.object({
  transcript: z.string().trim().min(1).max(4000),
  alternatives: z.array(z.string().trim().min(1).max(4000)).max(5).optional(),
  preferred_unit: z.enum(WEIGHT_UNITS).default("kg"),
  workout_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  recent_exercises: z
    .array(
      z.object({
        exercise_id: z.string().max(120).optional(),
        name: z.string().trim().min(1).max(160),
        last_weight_kg: z.number().nonnegative().max(1500).optional(),
        last_reps: z.number().int().positive().max(500).optional(),
        last_notes: z.string().max(400).optional(),
      }),
    )
    .max(40)
    .optional(),
  exercise_aliases: z
    .record(z.string().max(120), z.string().trim().min(1).max(160))
    .refine((r) => Object.keys(r).length <= 200)
    .optional(),
});

export const PerHundred = (max: number) => z.number().nonnegative().max(max);
export const ProductSwapsSchema = z.object({
  product: z.object({
    name: z.string().trim().min(1).max(200),
    liquid: z.boolean().optional(),
    per100g: z.object({
      kcal: PerHundred(950),
      protein: PerHundred(100),
      carbs: PerHundred(100),
      fat: PerHundred(100),
      sugar: PerHundred(100).optional(),
      addedSugar: PerHundred(100).optional(),
      fiber: PerHundred(100).optional(),
      saturatedFat: PerHundred(100).optional(),
      transFat: PerHundred(100).optional(),
      cholesterolMg: PerHundred(5000).optional(),
      sodiumMg: PerHundred(40000).optional(),
    }),
    ingredientsText: z.string().max(4000).optional(),
  }),
  profile: z.object({
    goal: z.enum(["lose", "maintain", "gain"]).optional(),
    conditions: z.array(z.enum(LIFESTYLE_CONDITIONS)).max(LIFESTYLE_CONDITIONS.length).optional(),
    diet: z.enum(DIETARY_PREFERENCES).optional(),
    allergies: AllergiesSchema.optional(),
  }),
});

export const ProductCheckSchema = ProductSwapsSchema.extend({
  includeAiSwaps: z.boolean().optional(),
});

/** What a generated recipe must respect, whatever it starts from. */
export const RecipeRequestBase = z.object({
  targetCalories: z.number().min(80).max(3000).optional(),
  dietaryPreference: PlanPreferencesSchema.shape.dietaryPreference.optional(),
  allergies: AllergiesSchema.optional(),
  appliances: AppliancesSchema,
});

export const RecipeCravingSchema = RecipeRequestBase.extend({
  prompt: z.string().trim().min(1).max(240),
  mealType: z.enum(MEAL_TIMES).optional(),
  maxBudgetInr: z.number().min(10).max(5000).optional(),
});

export const RecipeImportUrlSchema = RecipeRequestBase.extend({
  url: z.string().trim().max(2048).optional(),
  rawText: z.string().trim().max(6000).optional(),
}).refine((v) => Boolean(v.url || v.rawText), {
  error: "Provide a link or caption text",
});

export const WorkoutImportSchema = z
  .object({
    url: z.string().trim().max(2048).optional(),
    rawText: z.string().trim().max(6000).optional(),
    profileContext: z
      .object({
        level: z.enum(["beginner", "intermediate", "advanced"]).optional(),
        goal: z.string().max(32).optional(),
        equipment: z.array(z.string().max(40)).max(20).optional(),
        injuries: z.array(z.string().max(40)).max(12).optional(),
        daysPerWeek: z.number().int().min(1).max(7).optional(),
      })
      .optional(),
  })
  .refine((v) => Boolean(v.url || v.rawText), {
    error: "Provide a link or workout text",
  });

export const InstagramLookupSchema = z.object({
  url: z.string().trim().min(1).max(2048),
  caption: z.string().trim().max(6000).optional(),
});

const dayKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const monthKeySchema = z.string().regex(/^\d{4}-\d{2}$/);

const dailyInputEntrySchema = z.object({
  day: dayKeySchema,
  steps: z.number().int().min(0).max(150_000).optional(),
  stepsSource: z.enum(["manual", "health_connect"]).optional(),
  sleepHours: z.number().min(0).max(24).optional(),
  sleepSource: z.enum(["manual", "health_connect"]).optional(),
  stress: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).optional(),
  updatedAt: z.number().int().nonnegative(),
});

export const dailyInputsSyncSchema = z
  .record(monthKeySchema, z.record(dayKeySchema, dailyInputEntrySchema))
  .refine((obj) => Object.keys(obj).length <= 36, "Too many daily input months")
  .refine(
    (obj) => Object.values(obj).every((m) => Object.keys(m).length <= 31),
    "Too many days in month bucket",
  );

const healthMarkerEntrySchema = z.object({
  id: z.string().min(1).max(64),
  key: z.enum(HEALTH_MARKER_KEYS),
  value: z.number().min(0).max(10_000),
  unit: z.string().min(1).max(24),
  at: z.number().int().nonnegative(),
  note: z.string().max(240).optional(),
});

export const healthMarkersSyncSchema = z.array(healthMarkerEntrySchema).max(1000);

export const RecipeRateSchema = z.object({
  recipeId: z.string().trim().min(1).max(120),
  rating: z.number().min(1).max(5),
});

/**
 * The photo form's optional `personal` field (JSON). A bad one is ignored,
 * not an error: it only refines the estimate.
 */
export function readPersonalField(value: unknown): PersonalContext | undefined {
  if (typeof value !== "string" || value.length === 0 || value.length > 64 * 1024) return undefined;
  try {
    const parsed = PersonalSchema.safeParse(JSON.parse(value));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}
