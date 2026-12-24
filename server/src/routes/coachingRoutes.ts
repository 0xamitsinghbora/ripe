/**
 * Voice workout logging, workout progression, coach Q&A, nutrition/body
 * recalibration, check-in narration, and packaged product check routes.
 */
import { eq } from "drizzle-orm";
import type { Hono } from "hono";
import type {
  BodyRecalibrateResponse,
  CheckInNarrateResponse,
  CheckInRecalibrateResponse,
  CoachAskResponse,
  ProductCheckResponse,
  ProductSwapsResponse,
  VoiceWorkoutParseResponse,
  WorkoutImportResponse,
  WorkoutProgressionResponse,
} from "../../../shared/api";
import { DAILY_MOVEMENTS, dayRollover, maternityOf } from "../../../shared/domain";
import { dayOf, fnv1a32, normalizeName } from "../../../shared/math";
import buildNutritionInputs, { isSameActivity } from "../../../shared/nutrition/buildNutritionInputs";
import { checkInFacts, formatCheckInFallbackNarrative } from "../../../shared/nutrition/checkInNarrative";
import { computeEnergy } from "../../../shared/nutrition/computeNutritionTargets";
import { parseVoiceWorkoutTranscript } from "../../../shared/planning";
import type { Muscle } from "../../../shared/planning/exerciseLibrary";
import { readCoachAnswer } from "../ai/coachAnswer";
import { tryCoachTemplate } from "../ai/coachTemplates";
import { checkInNarrativePrompt, coachUserPrompt, voiceWorkoutUserPrompt } from "../ai/prompts";
import { CHECK_IN_NARRATIVE_SCHEMA, COACH_ANSWER_SCHEMA, VOICE_WORKOUT_SCHEMA } from "../ai/schemas";
import { userSyncState } from "../db/schema";
import { ApiError, readJson } from "../http";
import { getAdaptationStepUpdate } from "../nutrition/adaptation";
import {
  MIN_READINGS,
  countReadings,
  getAdaptiveHold,
  getInsufficientCheckInSummary,
  getPlanUpdate,
  getTrendWeight,
  needsWeighIn,
  type DayIntake,
} from "../nutrition/checkIn";
import { updateFromLook, updateFromTape, wouldTapeHelp } from "../nutrition/replan";
import { evaluateDeloadTrigger, evaluateDoubleProgression } from "../plans/progressionEngine";
import { coalesceLookup } from "../services/cache";
import { getUserEntitlement } from "../services/entitlements";
import { checkProduct, suggestProductSwaps } from "../services/productSwaps";
import { resolveOptionalUser } from "./authAndSync";
import type { AppRouteContext } from "./routeContext";
import {
  BodyRecalibrateSchema,
  CheckInNarrateSchema,
  CheckInRecalibrateSchema,
  CoachAskSchema,
  ProductCheckSchema,
  ProductSwapsSchema,
  VoiceWorkoutParseSchema,
  WorkoutImportSchema,
  WorkoutProgressionSchema,
} from "./requestSchemas";
import { normalizeModelVoiceWorkout } from "./voiceWorkoutNormalize";

export function registerCoachingRoutes(app: Hono, ctx: AppRouteContext) {
  const {
    db,
    ai,
    auth,
    cache,
    valkey,
    workoutImport,
    requestIp,
    requireAuth,
    beforeAiCall,
    planLimit,
    aiResponseCacheMs: AI_RESPONSE_CACHE_MS,
    voiceWorkoutSystem: VOICE_WORKOUT_SYSTEM,
    coachSystem: COACH_SYSTEM,
  } = ctx;

  app.post("/v1/workout/voice/parse", async (c) => {
    await requireAuth(c);
    const requestBody = await readJson(c, VoiceWorkoutParseSchema);
    const deterministic = parseVoiceWorkoutTranscript(requestBody);
    if (deterministic.exercises.length > 0 && deterministic.ambiguities.length === 0) {
      return c.json<VoiceWorkoutParseResponse>(deterministic);
    }

    const workoutDate = requestBody.workout_date ?? deterministic.workout_date;
    const recentExercises = requestBody.recent_exercises ?? [];
    const exerciseAliases = requestBody.exercise_aliases ?? {};

    try {
      const voiceCacheKey = `voice-workout:${fnv1a32(
        JSON.stringify({
          t: normalizeName(requestBody.transcript),
          a: (requestBody.alternatives ?? []).map(normalizeName),
          u: requestBody.preferred_unit,
          r: recentExercises,
          al: exerciseAliases,
        }),
      )}`;
      const cached = await coalesceLookup<Omit<VoiceWorkoutParseResponse, "generatedByModel"> | null>(
        cache,
        voiceCacheKey,
        AI_RESPONSE_CACHE_MS,
        async () => {
          await beforeAiCall(c)();
          const parsed = await ai.json(
            voiceWorkoutUserPrompt({
              transcript: requestBody.transcript,
              alternatives: requestBody.alternatives ?? [],
              preferredUnit: requestBody.preferred_unit,
              workoutDate,
              recentExercises,
              exerciseAliases,
            }),
            {
              systemInstruction: VOICE_WORKOUT_SYSTEM,
              schema: VOICE_WORKOUT_SCHEMA,
              maxOutputTokens: 2048,
            },
          );
          return normalizeModelVoiceWorkout(parsed, {
            fallbackDate: workoutDate,
            preferredUnit: requestBody.preferred_unit,
            recentExercises,
            exerciseAliases,
          });
        },
        (val) => val !== null,
      );
      if (cached) {
        return c.json<VoiceWorkoutParseResponse>({
          ...cached,
          workout_date: workoutDate,
          generatedByModel: true,
        });
      }
    } catch {
      // Deterministic offline/rule-based parser handles model outages or timeouts gracefully.
    }

    return c.json<VoiceWorkoutParseResponse>(deterministic);
  });

  /** Server-authoritative Double Progression + Mesocycle Deload engine (kept off the client binary). */
  app.post("/v1/workouts/progression", async (c) => {
    await planLimit(requestIp(c));
    const body = await readJson(c, WorkoutProgressionSchema);
    const targets: WorkoutProgressionResponse["targets"] = {};
    for (const ex of body.exercises ?? []) {
      targets[ex.key] = evaluateDoubleProgression({
        compound: ex.compound,
        primary: ex.primary as Muscle[],
        equipment: ex.equipment,
        unit: body.unit,
        targetRepRange: ex.targetRepRange,
        sessions: ex.sessions,
      });
    }
    const deload = evaluateDeloadTrigger({
      mesocycleWeek: body.mesocycleWeek,
      nowMs: body.nowMs,
      recentSessions: body.recentSessions ?? [],
    });
    return c.json<WorkoutProgressionResponse>({ targets, deload });
  });

  /**
   * The in-app coach: one answer to a personal question, grounded in the
   * context the app sends.
   */
  app.post("/v1/coach/ask", async (c) => {
    const user = await requireAuth(c);
    const { question, history, persona, context } = await readJson(c, CoachAskSchema);
    const entitlement = user ? await getUserEntitlement(db, valkey, user.id) : null;
    const isFreeSignedIn = Boolean(user && !entitlement?.isPaid);
    const templateAnswer = tryCoachTemplate(
      { question, persona, context },
      { allowDailySummary: isFreeSignedIn },
    );
    if (templateAnswer) {
      return c.json<CoachAskResponse>({ answer: templateAnswer });
    }
    await beforeAiCall(c)();
    const raw = await ai.json(coachUserPrompt({ question, history: history.slice(-6), persona, context }), {
      systemInstruction: COACH_SYSTEM,
      schema: COACH_ANSWER_SCHEMA,
      maxOutputTokens: 2048,
    });
    const reply = readCoachAnswer(raw, question);
    if (!reply) throw new ApiError("ai_unavailable", "The coach couldn't answer that. Try again.");
    return c.json<CoachAskResponse>(reply);
  });

  /** Server-authoritative adaptive TDEE, EMA trend, phase progression, and weekly check-in evaluation. */
  app.post("/v1/nutrition/recalibrate", async (c) => {
    await planLimit(requestIp(c));
    const body = await readJson(c, CheckInRecalibrateSchema);
    const rawData = body.profile.data;
    if (rawData) {
      if (rawData.dailyMovement !== undefined && !DAILY_MOVEMENTS.includes(rawData.dailyMovement)) {
        return c.json({ error: { code: "bad_request", message: "profile.data.dailyMovement: Invalid option" } }, 400);
      }
      const rawBirthDate: unknown = rawData.birthDate;
      if (
        (typeof rawBirthDate !== "string" && typeof rawBirthDate !== "number") ||
        !Number.isFinite(new Date(rawBirthDate).getTime())
      ) {
        return c.json({ error: { code: "bad_request", message: "profile.data.birthDate: Invalid date" } }, 400);
      }
    }
    const now = body.now ?? Date.now();
    const { profile, lastLogAt } = body;
    let weighIns = body.weighIns ?? [];
    let meals = body.meals ?? [];
    if (body.useSyncedLogs && (weighIns.length === 0 || meals.length === 0)) {
      const user = await resolveOptionalUser(c, auth);
      if (user) {
        const rows = await db
          .select({ mealLogs: userSyncState.mealLogs, bodyweightLogs: userSyncState.bodyweightLogs })
          .from(userSyncState)
          .where(eq(userSyncState.userId, user.id))
          .limit(1);
        const synced = rows.at(0);
        if (weighIns.length === 0 && Array.isArray(synced?.bodyweightLogs)) {
          weighIns = synced.bodyweightLogs.filter(
            (w): w is { at: number; kg: number; isWaterDay?: boolean } =>
              Boolean(w && typeof w === "object" && typeof (w as { at?: unknown }).at === "number" && typeof (w as { kg?: unknown }).kg === "number"),
          );
        }
        if (meals.length === 0 && Array.isArray(synced?.mealLogs)) {
          meals = synced.mealLogs.filter(
            (m): m is NonNullable<typeof body.meals>[number] =>
              Boolean(m && typeof m === "object" && typeof (m as { status?: unknown }).status === "string" && typeof (m as { createdAt?: unknown }).createdAt === "number"),
          );
        }
      }
    }
    const data = profile.data;
    const rollover = dayRollover(data);
    const days = new Map<number, number>();
    for (const meal of meals) {
      if (meal.status !== "done" || meal.estimated === true || !meal.totalMacros) continue;
      const day = dayOf(meal.createdAt, rollover);
      days.set(day, (days.get(day) ?? 0) + meal.totalMacros.calories);
    }
    const incomplete = new Set(profile.incompleteDays ?? []);
    for (const day of incomplete) if (!days.has(day)) days.set(day, 0);
    const intake: DayIntake[] = [...days].map(([day, kcal]) => ({
      day,
      kcal,
      ...(incomplete.has(day) ? { incomplete: true } : {}),
    }));
    const started = data?.phaseStartedAt ?? 0;
    const sincePlan = weighIns.filter((w) => w.at >= started);
    const waterTimestamps = new Set(sincePlan.filter((w) => w.isWaterDay).map((w) => w.at));
    const isWaterDay =
      waterTimestamps.size > 0 || body.cycleWaterActive === true
        ? (at: number) => waterTimestamps.has(at)
        : undefined;
    const drySincePlan = isWaterDay ? sincePlan.filter((w) => !isWaterDay(w.at)) : sincePlan;
    const planUpdate = getPlanUpdate({
      profile,
      weighIns,
      intake,
      now,
      lastLogAt,
      ...(isWaterDay ? { isWaterDay } : {}),
    });
    const adaptationUpdate = planUpdate ? undefined : getAdaptationStepUpdate({ profile, meals, now });
    const insufficientCheckIn = planUpdate
      ? undefined
      : getInsufficientCheckInSummary({
          profile,
          weighIns,
          intake,
          now,
          ...(isWaterDay ? { isWaterDay } : {}),
        });
    const burn = data
      ? {
          kcal: Math.round(computeEnergy(buildNutritionInputs(data)).maintenance),
          isMeasured: data.energyFactor !== undefined && isSameActivity(data.energyFactor, data),
        }
      : undefined;
    const adaptiveHold = planUpdate
      ? undefined
      : getAdaptiveHold({
          profile,
          weighIns,
          now,
          ...(isWaterDay ? { isWaterDay } : {}),
        });
    return c.json<CheckInRecalibrateResponse>({
      calibrationLeft:
        data && data.weighedAt === undefined && !maternityOf(data)
          ? Math.max(0, MIN_READINGS - countReadings(sincePlan, now, rollover))
          : 0,
      ...(adaptiveHold ? { adaptiveHold } : {}),
      ...(planUpdate ? { planUpdate } : {}),
      ...(adaptationUpdate ? { adaptationUpdate } : {}),
      ...(insufficientCheckIn ? { insufficientCheckIn } : {}),
      askForWeight: needsWeighIn({ profile, weighIns, now }),
      wantsTape: Boolean(data && !profile.hasDeclinedTape && wouldTapeHelp(data)),
      trendWeight: getTrendWeight(drySincePlan, now, rollover),
      ...(burn ? { burn } : {}),
    });
  });

  /** Server-authoritative body replanning when user updates look or tape measurements. */
  app.post("/v1/body/recalibrate", async (c) => {
    await planLimit(requestIp(c));
    const body = await readJson(c, BodyRecalibrateSchema);
    const now = body.now ?? Date.now();
    const res =
      body.mode === "look"
        ? updateFromLook(body.profile, body.data, now)
        : updateFromTape(body.profile, body.data, now);
    return c.json<BodyRecalibrateResponse>(res);
  });

  /** Explains deterministic weekly check-in numbers; free users get deterministic narrative, paid users get AI narration. */
  app.post("/v1/nutrition/checkin/narrate", async (c) => {
    const user = await requireAuth(c);
    const { summary, unit = "kg" } = await readJson(c, CheckInNarrateSchema);
    const entitlement = user ? await getUserEntitlement(db, valkey, user.id) : null;
    if (user && !entitlement?.isPaid) {
      return c.json<CheckInNarrateResponse>({
        narrative: formatCheckInFallbackNarrative(summary, unit),
        generatedByModel: false,
      });
    }
    try {
      const cacheKey = `checkin-narrate:${unit === "lbs" ? "lbs:" : ""}${fnv1a32(JSON.stringify(summary))}`;
      const text = await coalesceLookup<string | null>(
        cache,
        cacheKey,
        AI_RESPONSE_CACHE_MS,
        async () => {
          await beforeAiCall(c)();
          const raw = await ai.json(checkInNarrativePrompt(checkInFacts(summary, unit)), {
            schema: CHECK_IN_NARRATIVE_SCHEMA,
            maxOutputTokens: 1024,
          });
          const narrative =
            raw && typeof raw === "object" && "narrative" in raw && typeof raw.narrative === "string"
              ? raw.narrative.trim()
              : "";
          return narrative || null;
        },
        (val) => Boolean(val),
      );
      if (text) {
        return c.json<CheckInNarrateResponse>({ narrative: text, generatedByModel: true });
      }
    } catch {
      // Fall back cleanly if the model is unavailable or quota is tight.
    }
    return c.json<CheckInNarrateResponse>({
      narrative: formatCheckInFallbackNarrative(summary, unit),
      generatedByModel: false,
    });
  });

  /** Server-authoritative product verdict + swaps in one request. */
  app.post("/v1/products/check", async (c) => {
    await requireAuth(c);
    await planLimit(requestIp(c));
    const body = await readJson(c, ProductCheckSchema);
    return c.json<ProductCheckResponse>(await checkProduct(ai, body, beforeAiCall(c), cache));
  });

  /** Better picks than a scanned pack, for this person. */
  app.post("/v1/products/swaps", async (c) => {
    await requireAuth(c);
    const body = await readJson(c, ProductSwapsSchema);
    return c.json<ProductSwapsResponse>(await suggestProductSwaps(ai, body, beforeAiCall(c), cache));
  });

  /** Share a workout (YouTube Shorts, IG Reels, web, caption, screenshot) -> extract + deterministic safety/myth audit. */
  app.post("/v1/workouts/import-debunk", async (c) => {
    const user = await requireAuth(c);
    await planLimit(user ? `user:${user.id}` : `ip:${requestIp(c)}`);
    const body = await readJson(c, WorkoutImportSchema);
    const entitlement = user ? await getUserEntitlement(db, valkey, user.id) : null;
    const allowModel = !(user && !entitlement?.isPaid);
    const result = await workoutImport.importAndDebunk(body, {
      allowModel,
      beforeModelCall: beforeAiCall(c),
    });
    return c.json<WorkoutImportResponse>(result);
  });

}
