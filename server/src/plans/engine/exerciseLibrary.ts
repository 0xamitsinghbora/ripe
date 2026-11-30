/**
 * Exercises the workout engine can program. Ids and names reuse the client's
 * EXERCISE_CATALOG (lib/workout/workoutCatalog.ts) where an entry exists, so
 * a planned exercise links to what the user logs.
 */

export type Muscle =
  | "chest"
  | "back"
  | "shoulders"
  | "quads"
  | "hamstrings"
  | "glutes"
  | "biceps"
  | "triceps"
  | "calves"
  | "core";

/** The muscles weekly volume and frequency are checked for. */
export const MAJOR_MUSCLES: readonly Muscle[] = ["chest", "back", "shoulders", "quads", "hamstrings", "glutes"];

export type Pattern =
  | "squat"
  | "hinge"
  | "lunge"
  | "h_push"
  | "v_push"
  | "h_pull"
  | "v_pull"
  | "iso_chest"
  | "iso_delt_side"
  | "iso_delt_rear"
  | "iso_biceps"
  | "iso_triceps"
  | "iso_quads"
  | "iso_hams"
  | "iso_glutes"
  | "calves"
  | "core_anti_ext"
  | "core_rot"
  | "conditioning";

export const PATTERNS: readonly Pattern[] = [
  "squat",
  "hinge",
  "lunge",
  "h_push",
  "v_push",
  "h_pull",
  "v_pull",
  "iso_chest",
  "iso_delt_side",
  "iso_delt_rear",
  "iso_biceps",
  "iso_triceps",
  "iso_quads",
  "iso_hams",
  "iso_glutes",
  "calves",
  "core_anti_ext",
  "core_rot",
  "conditioning",
];

export type Equipment = "barbell" | "dumbbell" | "machine" | "cable" | "bodyweight" | "kettlebell" | "band";

export const ALL_EQUIPMENT: readonly Equipment[] = ["barbell", "dumbbell", "machine", "cable", "bodyweight", "kettlebell", "band"];

export type Level = "beginner" | "intermediate" | "advanced";

export type LibraryExercise = {
  id: string;
  name: string;
  pattern: Pattern;
  /** Counts 1 set toward a muscle's weekly volume. */
  primary: Muscle[];
  /** Counts 0.5 set. */
  secondary: Muscle[];
  /** Everything needed (bodyweight-only entries need nothing else). */
  equipment: Equipment[];
  minLevel: Level;
  compound: boolean;
  /** 3 = heavy axial loading (deadlift, back squat). */
  fatigue: 1 | 2 | 3;
  repStyle: "reps" | "seconds" | "per_side";
  cue: string;
};

type Row = [
  id: string,
  name: string,
  pattern: Pattern,
  primary: Muscle[],
  secondary: Muscle[],
  equipment: Equipment[],
  minLevel: Level,
  compound: boolean,
  fatigue: 1 | 2 | 3,
  repStyle: LibraryExercise["repStyle"],
  cue: string,
];

const BW: Equipment[] = ["bodyweight"];

// prettier-ignore
const ROWS: Row[] = [
  // --- Squat ---
  ["ex-squat", "Barbell Back Squat", "squat", ["quads"], ["glutes", "hamstrings", "core"], ["barbell"], "beginner", true, 3, "reps", "Hit parallel depth, knees track over toes"],
  ["ex-front-squat", "Barbell Front Squat", "squat", ["quads"], ["glutes", "core"], ["barbell"], "intermediate", true, 3, "reps", "Elbows high, stay upright through the descent"],
  ["ex-leg-press", "Leg Press", "squat", ["quads"], ["glutes", "hamstrings"], ["machine"], "beginner", true, 2, "reps", "Full range, don't lock the knees at the top"],
  ["ex-hack-squat", "Hack Squat", "squat", ["quads"], ["glutes"], ["machine"], "beginner", true, 2, "reps", "Feet mid-platform, control the bottom"],
  ["goblet-squat", "Goblet Squat", "squat", ["quads"], ["glutes", "core"], ["dumbbell"], "beginner", true, 1, "reps", "Hold the dumbbell at the chest, sit between the heels"],
  ["kb-goblet-squat", "Kettlebell Goblet Squat", "squat", ["quads"], ["glutes", "core"], ["kettlebell"], "beginner", true, 1, "reps", "Chest up, push the knees out"],
  ["bw-squat", "Bodyweight Squat", "squat", ["quads"], ["glutes"], BW, "beginner", true, 1, "reps", "Slow 3-second lowering, full depth"],
  ["pistol-squat", "Pistol Squat", "squat", ["quads"], ["glutes", "core"], BW, "advanced", true, 2, "per_side", "Reach the free leg forward, sit straight down"],

  // --- Hinge ---
  ["ex-deadlift", "Conventional Deadlift", "hinge", ["hamstrings", "glutes"], ["back", "quads"], ["barbell"], "intermediate", true, 3, "reps", "Brace the lats, push the floor away"],
  ["ex-rdl", "Romanian Deadlift (Barbell)", "hinge", ["hamstrings", "glutes"], ["back"], ["barbell"], "beginner", true, 2, "reps", "Hinge the hips back until the hamstrings stretch"],
  ["ex-db-rdl", "Dumbbell Romanian Deadlift", "hinge", ["hamstrings", "glutes"], ["back"], ["dumbbell"], "beginner", true, 1, "reps", "Soft knees, dumbbells slide down the thighs"],
  ["good-morning", "Barbell Good Morning", "hinge", ["hamstrings", "glutes"], ["back"], ["barbell"], "intermediate", true, 2, "reps", "Neutral spine, push the hips back"],
  ["kb-swing", "Kettlebell Swing", "hinge", ["glutes", "hamstrings"], ["core"], ["kettlebell"], "beginner", true, 1, "reps", "Snap the hips, arms just guide the bell"],
  ["cable-pull-through", "Cable Pull-Through", "hinge", ["glutes", "hamstrings"], [], ["cable"], "beginner", true, 1, "reps", "Hips back, squeeze the glutes to stand"],
  ["bw-sl-hinge", "Single-Leg Hip Hinge", "hinge", ["hamstrings", "glutes"], ["core"], BW, "beginner", true, 1, "per_side", "Square hips, reach the back heel long"],

  // --- Lunge ---
  ["ex-bulgarian-split-squat", "Bulgarian Split Squat", "lunge", ["quads", "glutes"], [], ["dumbbell"], "beginner", true, 2, "per_side", "Keep the torso upright, drive through the front heel"],
  ["ex-lunges", "Walking Dumbbell Lunges", "lunge", ["quads", "glutes"], ["hamstrings"], ["dumbbell"], "beginner", true, 2, "per_side", "Long steps, back knee kisses the floor"],
  ["db-step-up", "Dumbbell Step-Up", "lunge", ["quads", "glutes"], [], ["dumbbell"], "beginner", true, 1, "per_side", "Drive through the top foot, don't push off the back"],
  ["bb-reverse-lunge", "Barbell Reverse Lunge", "lunge", ["quads", "glutes"], ["hamstrings"], ["barbell"], "intermediate", true, 2, "per_side", "Step back softly, stay tall"],
  ["bw-reverse-lunge", "Reverse Lunge", "lunge", ["quads", "glutes"], [], BW, "beginner", true, 1, "per_side", "Step back, front shin stays vertical"],
  ["bw-split-squat", "Split Squat", "lunge", ["quads", "glutes"], [], BW, "beginner", true, 1, "per_side", "Drop straight down, keep weight on the front foot"],

  // --- Horizontal push ---
  ["ex-bench-press", "Barbell Bench Press", "h_push", ["chest"], ["shoulders", "triceps"], ["barbell"], "beginner", true, 2, "reps", "Touch the chest smoothly, drive through the feet"],
  ["ex-incline-bench", "Incline Barbell Bench Press", "h_push", ["chest"], ["shoulders", "triceps"], ["barbell"], "beginner", true, 2, "reps", "30-degree incline, bar to the upper chest"],
  ["ex-db-bench", "Dumbbell Bench Press", "h_push", ["chest"], ["shoulders", "triceps"], ["dumbbell"], "beginner", true, 1, "reps", "Deep stretch at the bottom, press up and in"],
  ["ex-incline-db-bench", "Incline Dumbbell Press", "h_push", ["chest"], ["shoulders", "triceps"], ["dumbbell"], "beginner", true, 1, "reps", "30-degree incline for the upper chest"],
  ["machine-chest-press", "Machine Chest Press", "h_push", ["chest"], ["shoulders", "triceps"], ["machine"], "beginner", true, 1, "reps", "Shoulder blades pinned back"],
  ["ex-pushups", "Push Up", "h_push", ["chest"], ["shoulders", "triceps"], BW, "beginner", true, 1, "reps", "Body in one line, chest to the floor"],
  ["decline-push-up", "Decline Push Up", "h_push", ["chest"], ["shoulders", "triceps"], BW, "intermediate", true, 1, "reps", "Feet raised, keep the core tight"],
  ["ex-dips-chest", "Chest Dips", "h_push", ["chest", "triceps"], ["shoulders"], BW, "intermediate", true, 1, "reps", "Slight forward lean for the chest"],

  // --- Vertical push ---
  ["ex-ohp", "Overhead Barbell Press", "v_push", ["shoulders"], ["triceps"], ["barbell"], "beginner", true, 2, "reps", "Squeeze the glutes, press the head through"],
  ["ex-db-shoulder-press", "Seated Dumbbell Shoulder Press", "v_push", ["shoulders"], ["triceps"], ["dumbbell"], "beginner", true, 1, "reps", "Full range of motion overhead"],
  ["ex-arnold-press", "Arnold Press", "v_push", ["shoulders"], ["triceps"], ["dumbbell"], "intermediate", true, 1, "reps", "Rotate the palms out as you press"],
  ["machine-shoulder-press", "Machine Shoulder Press", "v_push", ["shoulders"], ["triceps"], ["machine"], "beginner", true, 1, "reps", "Don't flare the ribs at the top"],
  ["kb-press", "Kettlebell Overhead Press", "v_push", ["shoulders"], ["triceps", "core"], ["kettlebell"], "beginner", true, 1, "per_side", "Bell rests on the forearm, press straight up"],
  ["pike-push-up", "Pike Push Up", "v_push", ["shoulders"], ["triceps"], BW, "beginner", true, 1, "reps", "Hips high, head travels in front of the hands"],
  ["hspu", "Handstand Push Up", "v_push", ["shoulders"], ["triceps"], BW, "advanced", true, 2, "reps", "Against a wall, controlled lowering"],

  // --- Horizontal pull ---
  ["ex-barbell-row", "Bent-Over Barbell Row", "h_pull", ["back"], ["biceps", "shoulders"], ["barbell"], "beginner", true, 2, "reps", "Torso at 45 degrees, pull to the lower belly"],
  ["ex-db-row", "Single-Arm Dumbbell Row", "h_pull", ["back"], ["biceps", "shoulders"], ["dumbbell"], "beginner", true, 1, "per_side", "Stretch at the bottom, row into the hip pocket"],
  ["chest-supported-db-row", "Chest-Supported Dumbbell Row", "h_pull", ["back"], ["biceps", "shoulders"], ["dumbbell"], "beginner", true, 1, "reps", "Chest on the bench, squeeze the shoulder blades"],
  ["ex-seated-cable-row", "Seated Cable Row", "h_pull", ["back"], ["biceps", "shoulders"], ["cable"], "beginner", true, 1, "reps", "Squeeze the shoulder blades together"],
  ["ex-t-bar-row", "T-Bar Row", "h_pull", ["back"], ["biceps", "shoulders"], ["machine"], "intermediate", true, 2, "reps", "Chest up, elbows drive back"],
  ["band-row", "Resistance Band Row", "h_pull", ["back"], ["biceps"], ["band"], "beginner", true, 1, "reps", "Pause with the hands at the ribs"],
  ["inverted-row", "Inverted Row", "h_pull", ["back"], ["biceps", "shoulders"], BW, "beginner", true, 1, "reps", "Under a sturdy bar or table, body straight"],

  // --- Vertical pull ---
  ["ex-lat-pulldown", "Lat Pulldown (Cable)", "v_pull", ["back"], ["biceps"], ["cable"], "beginner", true, 1, "reps", "Drive the elbows down to the hips"],
  ["neutral-pulldown", "Neutral-Grip Lat Pulldown", "v_pull", ["back"], ["biceps"], ["cable"], "beginner", true, 1, "reps", "Pull to the upper chest, full stretch on top"],
  ["ex-pullup", "Pull Up", "v_pull", ["back"], ["biceps"], BW, "intermediate", true, 2, "reps", "Full hang to chin over the bar"],
  ["ex-chinup", "Chin Up", "v_pull", ["back", "biceps"], [], BW, "intermediate", true, 2, "reps", "Underhand grip, chest to the bar"],
  ["negative-pull-up", "Negative Pull Up", "v_pull", ["back"], ["biceps"], BW, "beginner", true, 1, "reps", "Jump to the top, lower over 4 seconds"],
  ["band-pull-up", "Band-Assisted Pull Up", "v_pull", ["back"], ["biceps"], ["band", "bodyweight"], "beginner", true, 1, "reps", "Band under the knee, full range"],

  // --- Chest isolation ---
  ["ex-cable-fly", "Cable Chest Fly", "iso_chest", ["chest"], [], ["cable"], "beginner", false, 1, "reps", "Deep stretch and a hard 1-second squeeze"],
  ["ex-pec-deck", "Pec Deck Fly (Machine)", "iso_chest", ["chest"], [], ["machine"], "beginner", false, 1, "reps", "Soft elbows, hug the handles together"],
  ["db-fly", "Dumbbell Chest Fly", "iso_chest", ["chest"], [], ["dumbbell"], "beginner", false, 1, "reps", "Wide arc, stop when the chest stretches"],
  ["wide-push-up", "Wide-Grip Push Up", "iso_chest", ["chest"], ["shoulders"], BW, "beginner", false, 1, "reps", "Hands wide, slow lowering"],

  // --- Side delts ---
  ["ex-db-lat-raise", "Dumbbell Lateral Raise", "iso_delt_side", ["shoulders"], [], ["dumbbell"], "beginner", false, 1, "reps", "Controlled lowering, lead with the elbows"],
  ["ex-cable-lat-raise", "Cable Lateral Raise", "iso_delt_side", ["shoulders"], [], ["cable"], "beginner", false, 1, "per_side", "Constant tension, raise to shoulder height"],
  ["machine-lat-raise", "Machine Lateral Raise", "iso_delt_side", ["shoulders"], [], ["machine"], "beginner", false, 1, "reps", "Pause at the top for a second"],
  ["band-lat-raise", "Band Lateral Raise", "iso_delt_side", ["shoulders"], [], ["band"], "beginner", false, 1, "reps", "Stand on the band, raise out to the sides"],
  ["prone-y-raise", "Prone Y-Raise", "iso_delt_side", ["shoulders"], ["back"], BW, "beginner", false, 1, "reps", "Face down, thumbs up, lift the arms in a Y"],

  // --- Rear delts ---
  ["ex-face-pull", "Face Pull (Cable)", "iso_delt_rear", ["shoulders"], ["back"], ["cable"], "beginner", false, 1, "reps", "Thumbs back, rotate out at the end"],
  ["ex-rear-delt-fly", "Rear Delt Dumbbell Fly", "iso_delt_rear", ["shoulders"], ["back"], ["dumbbell"], "beginner", false, 1, "reps", "Hinge over, sweep the arms wide"],
  ["reverse-pec-deck", "Reverse Pec Deck", "iso_delt_rear", ["shoulders"], ["back"], ["machine"], "beginner", false, 1, "reps", "Lead with the pinkies"],
  ["band-pull-apart", "Band Pull-Apart", "iso_delt_rear", ["shoulders"], ["back"], ["band"], "beginner", false, 1, "reps", "Straight arms, band to the chest"],
  ["prone-t-raise", "Prone T-Raise", "iso_delt_rear", ["shoulders"], ["back"], BW, "beginner", false, 1, "reps", "Face down, lift the arms out in a T"],

  // --- Biceps ---
  ["ex-barbell-curl", "Barbell Bicep Curl", "iso_biceps", ["biceps"], [], ["barbell"], "beginner", false, 1, "reps", "Elbows pinned, no hip swing"],
  ["ex-db-curl", "Dumbbell Bicep Curl", "iso_biceps", ["biceps"], [], ["dumbbell"], "beginner", false, 1, "reps", "Turn the palms up as you curl"],
  ["ex-incline-db-curl", "Incline Dumbbell Curl", "iso_biceps", ["biceps"], [], ["dumbbell"], "intermediate", false, 1, "reps", "Deep long-head stretch at the bottom"],
  ["ex-hammer-curl", "Dumbbell Hammer Curl", "iso_biceps", ["biceps"], [], ["dumbbell"], "beginner", false, 1, "reps", "Neutral grip, slow lowering"],
  ["ex-preacher-curl", "Preacher Curl (EZ Bar)", "iso_biceps", ["biceps"], [], ["barbell"], "intermediate", false, 1, "reps", "Full extension without bouncing"],
  ["ex-cable-curl", "Cable Bicep Curl", "iso_biceps", ["biceps"], [], ["cable"], "beginner", false, 1, "reps", "Squeeze hard at the top"],
  ["band-curl", "Band Bicep Curl", "iso_biceps", ["biceps"], [], ["band"], "beginner", false, 1, "reps", "Stand on the band, elbows still"],
  ["chin-up-hold", "Chin-Up Hold", "iso_biceps", ["biceps"], ["back"], BW, "beginner", false, 1, "seconds", "Chin over the bar, elbows tight"],

  // --- Triceps ---
  ["ex-tricep-pushdown", "Tricep Rope Pushdown", "iso_triceps", ["triceps"], [], ["cable"], "beginner", false, 1, "reps", "Flare the rope at the bottom for a full lockout"],
  ["ex-overhead-tricep-ext", "Overhead Rope Tricep Extension", "iso_triceps", ["triceps"], [], ["cable"], "beginner", false, 1, "reps", "Full long-head stretch behind the head"],
  ["ex-skull-crusher", "Skull Crusher (EZ Bar)", "iso_triceps", ["triceps"], [], ["barbell"], "intermediate", false, 1, "reps", "Lower to the forehead, elbows stay narrow"],
  ["ex-close-grip-bench", "Close-Grip Bench Press", "iso_triceps", ["triceps"], ["chest"], ["barbell"], "intermediate", true, 2, "reps", "Hands shoulder-width, elbows tucked"],
  ["db-overhead-ext", "Dumbbell Overhead Triceps Extension", "iso_triceps", ["triceps"], [], ["dumbbell"], "beginner", false, 1, "reps", "Both hands on one dumbbell, elbows forward"],
  ["band-pushdown", "Band Triceps Pushdown", "iso_triceps", ["triceps"], [], ["band"], "beginner", false, 1, "reps", "Anchor high, lock out each rep"],
  ["bench-dip", "Bench Dip", "iso_triceps", ["triceps"], ["chest"], BW, "beginner", false, 1, "reps", "Hands on a bench, elbows point back"],
  ["diamond-push-up", "Diamond Push Up", "iso_triceps", ["triceps"], ["chest"], BW, "intermediate", false, 1, "reps", "Hands together under the chest"],

  // --- Quads isolation ---
  ["ex-leg-extension", "Leg Extension (Machine)", "iso_quads", ["quads"], [], ["machine"], "beginner", false, 1, "reps", "Pause for a second at the top"],
  ["wall-sit", "Wall Sit", "iso_quads", ["quads"], ["glutes"], BW, "beginner", false, 1, "seconds", "Thighs parallel to the floor"],
  ["sissy-squat", "Sissy Squat", "iso_quads", ["quads"], [], BW, "intermediate", false, 1, "reps", "Knees travel forward, hips stay open"],

  // --- Hamstrings isolation ---
  ["ex-lying-leg-curl", "Lying Leg Curl (Machine)", "iso_hams", ["hamstrings"], [], ["machine"], "beginner", false, 1, "reps", "Slow 2-second lowering"],
  ["ex-seated-leg-curl", "Seated Leg Curl (Machine)", "iso_hams", ["hamstrings"], [], ["machine"], "beginner", false, 1, "reps", "Strict form, no hip lifting"],
  ["db-leg-curl", "Dumbbell Leg Curl", "iso_hams", ["hamstrings"], [], ["dumbbell"], "intermediate", false, 1, "reps", "Dumbbell between the feet, face down on a bench"],
  ["sliding-leg-curl", "Sliding Leg Curl", "iso_hams", ["hamstrings"], ["glutes"], BW, "beginner", false, 1, "reps", "Heels on a towel, hips stay up"],
  ["nordic-curl", "Nordic Hamstring Curl", "iso_hams", ["hamstrings"], [], BW, "advanced", false, 2, "reps", "Fall forward as slowly as you can"],

  // --- Glutes isolation ---
  ["ex-hip-thrust", "Barbell Hip Thrust", "iso_glutes", ["glutes"], ["hamstrings"], ["barbell"], "beginner", false, 1, "reps", "Chin tucked, 1-second hold at the top"],
  ["db-hip-thrust", "Dumbbell Hip Thrust", "iso_glutes", ["glutes"], ["hamstrings"], ["dumbbell"], "beginner", false, 1, "reps", "Dumbbell on the hips, full lockout"],
  ["cable-kickback", "Cable Glute Kickback", "iso_glutes", ["glutes"], [], ["cable"], "beginner", false, 1, "per_side", "Kick back and slightly out, no lower-back arch"],
  ["band-glute-bridge", "Banded Glute Bridge", "iso_glutes", ["glutes"], ["hamstrings"], ["band"], "beginner", false, 1, "reps", "Band above the knees, push them out"],
  ["glute-bridge", "Glute Bridge", "iso_glutes", ["glutes"], ["hamstrings"], BW, "beginner", false, 1, "reps", "Drive through the heels, squeeze at the top"],
  ["sl-glute-bridge", "Single-Leg Glute Bridge", "iso_glutes", ["glutes"], ["hamstrings"], BW, "intermediate", false, 1, "per_side", "Hips stay level"],

  // --- Calves ---
  ["ex-standing-calf-raise", "Standing Calf Raise", "calves", ["calves"], [], ["machine"], "beginner", false, 1, "reps", "1-second pause in the bottom stretch"],
  ["ex-seated-calf-raise", "Seated Calf Raise", "calves", ["calves"], [], ["machine"], "beginner", false, 1, "reps", "Full range, slow lowering"],
  ["db-calf-raise", "Dumbbell Calf Raise", "calves", ["calves"], [], ["dumbbell"], "beginner", false, 1, "reps", "Balls of the feet on a step"],
  ["sl-calf-raise", "Single-Leg Calf Raise", "calves", ["calves"], [], BW, "beginner", false, 1, "per_side", "On a step, all the way up and down"],

  // --- Core: anti-extension / flexion ---
  ["ex-plank", "Plank", "core_anti_ext", ["core"], [], BW, "beginner", false, 1, "seconds", "Squeeze the glutes, ribs down"],
  ["dead-bug", "Dead Bug", "core_anti_ext", ["core"], [], BW, "beginner", false, 1, "per_side", "Lower back pressed into the floor"],
  ["ex-ab-wheel", "Ab Wheel Rollout", "core_anti_ext", ["core"], [], BW, "intermediate", false, 1, "reps", "Roll out only as far as the back stays flat"],
  ["ex-hanging-leg-raise", "Hanging Leg Raise", "core_anti_ext", ["core"], [], BW, "intermediate", false, 1, "reps", "Controlled, no swinging"],
  ["cable-crunch", "Cable Crunch", "core_anti_ext", ["core"], [], ["cable"], "beginner", false, 1, "reps", "Curl the ribs toward the hips"],

  // --- Core: rotation / anti-rotation ---
  ["ex-cable-woodchopper", "Cable Woodchopper", "core_rot", ["core"], [], ["cable"], "beginner", false, 1, "per_side", "Rotate through the hips, arms stay long"],
  ["pallof-press", "Pallof Press", "core_rot", ["core"], [], ["cable"], "beginner", false, 1, "per_side", "Resist the pull, press straight out"],
  ["band-pallof", "Band Pallof Press", "core_rot", ["core"], [], ["band"], "beginner", false, 1, "per_side", "Band anchored at chest height"],
  ["side-plank", "Side Plank", "core_rot", ["core"], [], BW, "beginner", false, 1, "seconds", "Hips high, body in one line"],
  ["russian-twist", "Russian Twist", "core_rot", ["core"], [], BW, "beginner", false, 1, "reps", "Lean back, rotate the shoulders"],

  // --- Conditioning ---
  ["jumping-jacks", "Jumping Jacks", "conditioning", [], [], BW, "beginner", false, 1, "seconds", "Steady pace, land softly"],
  ["mountain-climbers", "Mountain Climbers", "conditioning", ["core"], [], BW, "beginner", false, 1, "seconds", "Hips low, drive the knees fast"],
  ["burpee", "Burpee", "conditioning", [], [], BW, "intermediate", false, 2, "reps", "Chest to the floor, jump at the top"],
  ["rower-intervals", "Rowing Machine Intervals", "conditioning", [], [], ["machine"], "beginner", false, 1, "seconds", "Legs, then hips, then arms"],
  ["bike-sprints", "Air Bike Sprints", "conditioning", [], [], ["machine"], "beginner", false, 1, "seconds", "Hard effort, easy recovery between rounds"],
  ["kb-swing-intervals", "Kettlebell Swing Intervals", "conditioning", ["glutes"], [], ["kettlebell"], "beginner", false, 1, "seconds", "Swing for time, crisp hip snaps"],
];

export const EXERCISE_LIBRARY: readonly LibraryExercise[] = ROWS.map(
  ([id, name, pattern, primary, secondary, equipment, minLevel, compound, fatigue, repStyle, cue]) => ({
    id,
    name,
    pattern,
    primary,
    secondary,
    equipment,
    minLevel,
    compound,
    fatigue,
    repStyle,
    cue,
  })
);
