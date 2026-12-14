import type { ProfileData } from "@/shared/domain";
import { round1, WEEK_MS } from "@/shared/math";

/**
 * The journey cut into checkpoints, like levels in a game: each phase is split
 * into stretches of about two months, so the first win is weeks away, not a
 * year. Weights follow the plan's straight-line pace, as `weightOnDate` does.
 */

type PlanPhase = NonNullable<ProfileData["phases"]>[number];
type Journey = NonNullable<ProfileData["journey"]>;
type AheadCheckpoint = Journey["ahead"][number];

type Checkpoint = {
  /** 1-based, across the whole journey. */
  number: number;
  /** Index into the phases. */
  phaseIndex: number;
  plan: PlanPhase["plan"];
  /** Expected weight here, kg. */
  weight: number;
  /** Weight change since the previous checkpoint, kg. */
  change: number;
  /** Weeks from the start of the plan. */
  week: number;
  /** Weeks from the start of its phase. */
  phaseWeek: number;
  /** The last checkpoint: the goal body. */
  isGoal: boolean;
};

/** About two months a checkpoint: close enough to chase, far enough to show. */
const WEEKS_PER_CHECKPOINT = 8;
/** Per phase, so a two-year build still fits on one screen. */
const MAX_PER_PHASE = 4;
/** Less change than this between checkpoints and the scale can't show it. */
const STEADY_KG = 0.5;
/** Close enough to a checkpoint's weight to count: a day's water swing. */
const ARRIVAL_KG = 0.3;
const WEEK = WEEK_MS;

/** Undefined when a phase has no length (the calories never get there). */
export function getCheckpoints(startWeight: number, phases: PlanPhase[]): Checkpoint[] | undefined {
  if (phases.some((p) => p.weeks === undefined)) return undefined;
  const checkpoints: Checkpoint[] = [];
  let week = 0;
  let weight = startWeight;
  phases.forEach((phase, phaseIndex) => {
    const weeks = phase.weeks ?? 0;
    if (weeks <= 0) return;
    const count = Math.min(MAX_PER_PHASE, Math.max(1, Math.round(weeks / WEEKS_PER_CHECKPOINT)));
    const from = weight;
    for (let i = 1; i <= count; i++) {
      const next = from + ((phase.targetWeight - from) * i) / count;
      const phaseWeek = Math.round((weeks * i) / count);
      checkpoints.push({
        number: checkpoints.length + 1,
        phaseIndex,
        plan: phase.plan,
        weight: next,
        change: next - weight,
        week: Math.round(week + (weeks * i) / count),
        phaseWeek,
        isGoal: false,
      });
      weight = next;
    }
    week += weeks;
  });
  const last = checkpoints.at(-1);
  if (last) last.isGoal = true;
  return checkpoints;
}

type DisplayCheckpoint = Checkpoint & {
  /** Weight as shown, rounded in the display unit (kg or lbs). */
  shownWeight: number;
  /**
   * Change from the previous row's shown weight, so the numbers on screen
   * always add up: `prev - change = next`, and the changes sum to the shown
   * start-to-goal difference.
   */
  shownChange: number;
};

/**
 * Checkpoints as the plan reveal lists them: weights rounded in the display
 * unit, changes worked out from those rounded weights, and a run of steady
 * checkpoints within one phase (a recomp holding weight) merged into its last
 * row, so four identical "73 kg, more muscle, less fat" rows read as one.
 * Rows are renumbered after merging.
 */
export function getDisplayCheckpoints(
  startWeight: number,
  checkpoints: Checkpoint[],
  toShown: (kg: number) => number,
): DisplayCheckpoint[] {
  const rows: DisplayCheckpoint[] = [];
  let prevShown = Math.round(toShown(startWeight));
  for (const c of checkpoints) {
    const shownWeight = Math.round(toShown(c.weight));
    const row: DisplayCheckpoint = { ...c, shownWeight, shownChange: shownWeight - prevShown };
    prevShown = shownWeight;
    const last = rows.at(-1);
    if (last?.phaseIndex === c.phaseIndex && last.shownChange === 0 && row.shownChange === 0) {
      rows[rows.length - 1] = row;
    } else {
      rows.push(row);
    }
  }
  return rows.map((row, i) => ({ ...row, number: i + 1 }));
}

type JourneySource = Pick<
  ProfileData,
  "weight" | "phases" | "stepsDone" | "phaseStartedAt" | "goalReachedAt" | "journey"
>;

/**
 * Checkpoints ahead, from today's weight and the phases left, after the
 * `reached` ones already passed. Used whenever the plan itself changes, so
 * what was won stays won. Undefined when the plan has no length.
 */
export function startJourney(data: JourneySource, reached = data.journey?.reached ?? 0): Journey | undefined {
  const checkpoints = getCheckpoints(data.weight, data.phases ?? []);
  if (!checkpoints?.length) return undefined;
  const step = data.stepsDone ?? 0;
  return {
    reached,
    ahead: checkpoints.map((c, i) => {
      const prev: Checkpoint | undefined = i > 0 ? checkpoints[i - 1] : undefined;
      return {
        weight: round1(c.weight),
        fromWeight: round1(prev ? prev.weight : data.weight),
        fromWeek: prev?.phaseIndex === c.phaseIndex ? prev.phaseWeek : 0,
        phaseWeek: c.phaseWeek,
        step: step + c.phaseIndex,
        plan: c.plan,
        steady: Math.abs(c.change) < STEADY_KG,
        isGoal: c.isGoal,
      };
    }),
  };
}

/** Whether the next checkpoint is passed, by the scale or, at a steady weight, by time. */
function isPassed(c: AheadCheckpoint, data: JourneySource, now: number): boolean {
  const step = data.stepsDone ?? 0;
  if (data.goalReachedAt !== undefined || c.step < step) return true;
  // Later phases wait their turn: a build's weights are passed on the way down a cut.
  if (c.step > step) return false;
  // The goal is reached when the plan says so, not on one good weigh-in.
  if (c.isGoal) return false;
  if (c.steady) {
    return data.phaseStartedAt !== undefined && now - data.phaseStartedAt >= c.phaseWeek * WEEK;
  }
  return c.weight < c.fromWeight
    ? data.weight <= c.weight + ARRIVAL_KG + 1e-9
    : data.weight >= c.weight - ARRIVAL_KG - 1e-9;
}

/** Moves passed checkpoints from `ahead` to `reached`. */
export function advanceJourney(journey: Journey, data: JourneySource, now: number): Journey {
  let { reached } = journey;
  const ahead = [...journey.ahead];
  while (ahead.length > 0 && isPassed(ahead[0], data, now)) {
    ahead.shift();
    reached++;
  }
  return reached === journey.reached ? journey : { reached, ahead };
}

/** What makes a plan this plan: where each phase goes. Re-timing doesn't count. */
const shape = (phases: PlanPhase[] | undefined) =>
  JSON.stringify((phases ?? []).map((p) => [p.plan, p.targetWeight]));

/**
 * The journey after the profile changed. Kept when the plan is the same one
 * (re-timed, or a finished phase dropped off the front); rebuilt from today
 * when it's a new plan (a new goal weight, more fat loss), keeping what was
 * reached. Starts one when a profile does not have a journey yet.
 */
export function syncJourney(before: JourneySource, after: JourneySource, now: number): Journey | undefined {
  const stepsMoved = Math.max(0, (after.stepsDone ?? 0) - (before.stepsDone ?? 0));
  const isSamePlan = shape(before.phases?.slice(stepsMoved)) === shape(after.phases);
  const journey =
    before.journey !== undefined && isSamePlan
      ? before.journey
      : startJourney(after, before.journey?.reached ?? 0);
  return journey && advanceJourney(journey, after, now);
}

type JourneyView = {
  /** The checkpoint being worked toward, 1-based. */
  number: number;
  total: number;
  reached: number;
  next: AheadCheckpoint;
  /** Share of the way from the last checkpoint to the next, 0–1. */
  progress: number;
  /** What's left: kg on the scale, or weeks at a steady weight. */
  left: { kind: "kg"; amount: number } | { kind: "weeks"; amount: number };
};

/** What the home card shows; undefined with no journey or once it's over. */
export function getJourneyView(data: JourneySource, now: number): JourneyView | undefined {
  const saved = data.journey ?? startJourney(data, 0);
  if (!saved) return undefined;
  const journey = advanceJourney(saved, data, now);
  const next = journey.ahead.at(0);
  if (!next) return undefined;
  const total = journey.reached + journey.ahead.length;
  const step = data.stepsDone ?? 0;
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  if (next.steady) {
    const weeksIn =
      next.step === step && data.phaseStartedAt !== undefined ? (now - data.phaseStartedAt) / WEEK : next.fromWeek;
    const span = Math.max(1, next.phaseWeek - next.fromWeek);
    return {
      number: journey.reached + 1,
      total,
      reached: journey.reached,
      next,
      progress: clamp((weeksIn - next.fromWeek) / span),
      left: { kind: "weeks", amount: Math.max(1, Math.ceil(next.phaseWeek - weeksIn)) },
    };
  }
  const span = next.weight - next.fromWeight;
  const done = next.step === step ? data.weight - next.fromWeight : 0;
  return {
    number: journey.reached + 1,
    total,
    reached: journey.reached,
    next,
    progress: clamp(done / span),
    left: { kind: "kg", amount: Math.max(0.1, Math.round(Math.abs(next.weight - (next.step === step ? data.weight : next.fromWeight)) * 10) / 10) },
  };
}

/** Checkpoints still ahead, today: the weights the home path labels its dots with. */
export function getJourneyAhead(data: JourneySource, now: number): Journey["ahead"] {
  const saved = data.journey ?? startJourney(data, 0);
  return saved ? advanceJourney(saved, data, now).ahead : [];
}

/** Within this of the plan's line, the scale is "on track": a day's water swing, doubled. */
const ON_TRACK_KG = 0.6;

type JourneyPace = {
  /** When the next checkpoint is due on the plan's line. */
  dueAt?: number;
  /** Today's weight against where the line says it should be; absent at a steady weight. */
  pace?: { kind: "onTrack" } | { kind: "behind" | "ahead"; kg: number };
};

/** Due date of the next checkpoint and whether the scale keeps up with the plan's line. */
export function getJourneyPace(data: JourneySource, next: AheadCheckpoint, now: number): JourneyPace {
  const step = data.stepsDone ?? 0;
  if (next.step !== step || data.phaseStartedAt === undefined) return {};
  const dueAt = data.phaseStartedAt + next.phaseWeek * WEEK;
  if (next.steady) return { dueAt };
  const span = Math.max(1, next.phaseWeek - next.fromWeek);
  const weeksIn = (now - data.phaseStartedAt) / WEEK;
  const share = Math.max(0, Math.min(1, (weeksIn - next.fromWeek) / span));
  const expected = next.fromWeight + (next.weight - next.fromWeight) * share;
  // Positive: further from the checkpoint than the line says.
  const gap = next.weight < next.fromWeight ? data.weight - expected : expected - data.weight;
  if (Math.abs(gap) <= ON_TRACK_KG) return { dueAt, pace: { kind: "onTrack" } };
  return { dueAt, pace: { kind: gap > 0 ? "behind" : "ahead", kg: Math.round(Math.abs(gap) * 10) / 10 } };
}
