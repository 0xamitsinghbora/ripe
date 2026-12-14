/**
 * Form demos for exercises: two photos (start and end position) from
 * free-exercise-db (github.com/yuhonas/free-exercise-db, public domain),
 * plus a YouTube search for a full video. MuscleWiki's videos are not
 * licensed for reuse, so they are not embedded.
 *
 * Keys are our exercise ids (EXERCISE_CATALOG and EXERCISE_LIBRARY). An
 * exercise with no close match has no photos and only gets the video link.
 */

const IMAGE_BASE =
  "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises";

// prettier-ignore
const DEMO_IDS: Readonly<Record<string, string>> = {
  // Squat
  "ex-squat": "Barbell_Squat",
  "ex-front-squat": "Front_Barbell_Squat",
  "ex-leg-press": "Leg_Press",
  "ex-hack-squat": "Hack_Squat",
  "goblet-squat": "Goblet_Squat",
  "kb-goblet-squat": "Goblet_Squat",
  "bw-squat": "Bodyweight_Squat",
  "pistol-squat": "Kettlebell_Pistol_Squat",
  // Hinge
  "ex-deadlift": "Barbell_Deadlift",
  "ex-rdl": "Romanian_Deadlift",
  "ex-db-rdl": "Stiff-Legged_Dumbbell_Deadlift",
  "good-morning": "Good_Morning",
  "kb-swing": "One-Arm_Kettlebell_Swings",
  "kb-swing-intervals": "One-Arm_Kettlebell_Swings",
  "cable-pull-through": "Pull_Through",
  "bw-sl-hinge": "Kettlebell_One-Legged_Deadlift",
  // Lunge
  "ex-bulgarian-split-squat": "Split_Squat_with_Dumbbells",
  "ex-lunges": "Dumbbell_Lunges",
  "db-step-up": "Dumbbell_Step_Ups",
  "bw-reverse-lunge": "Dumbbell_Rear_Lunge",
  "bw-split-squat": "Split_Squats",
  // Horizontal push
  "ex-bench-press": "Barbell_Bench_Press_-_Medium_Grip",
  "ex-incline-bench": "Barbell_Incline_Bench_Press_-_Medium_Grip",
  "ex-db-bench": "Dumbbell_Bench_Press",
  "ex-incline-db-bench": "Incline_Dumbbell_Press",
  "machine-chest-press": "Machine_Bench_Press",
  "ex-pushups": "Pushups",
  "incline-push-up": "Incline_Push-Up",
  "decline-push-up": "Decline_Push-Up",
  "wide-push-up": "Push-Up_Wide",
  "diamond-push-up": "Push-Ups_-_Close_Triceps_Position",
  "ex-dips-chest": "Dips_-_Chest_Version",
  "ex-close-grip-bench": "Close-Grip_Barbell_Bench_Press",
  // Vertical push
  "ex-ohp": "Standing_Military_Press",
  "ex-db-shoulder-press": "Seated_Dumbbell_Press",
  "ex-arnold-press": "Arnold_Dumbbell_Press",
  "machine-shoulder-press": "Machine_Shoulder_Military_Press",
  "kb-press": "Two-Arm_Kettlebell_Military_Press",
  "hspu": "Handstand_Push-Ups",
  // Rows
  "ex-barbell-row": "Bent_Over_Barbell_Row",
  "ex-db-row": "One-Arm_Dumbbell_Row",
  "chest-supported-db-row": "Dumbbell_Incline_Row",
  "ex-seated-cable-row": "Seated_Cable_Rows",
  "ex-t-bar-row": "T-Bar_Row_with_Handle",
  "inverted-row": "Inverted_Row",
  // Vertical pull
  "ex-lat-pulldown": "Wide-Grip_Lat_Pulldown",
  "neutral-pulldown": "V-Bar_Pulldown",
  "ex-pullup": "Pullups",
  "negative-pull-up": "Pullups",
  "ex-chinup": "Chin-Up",
  "band-pull-up": "Band_Assisted_Pull-Up",
  // Chest isolation
  "ex-cable-fly": "Cable_Crossover",
  "ex-pec-deck": "Butterfly",
  "db-fly": "Dumbbell_Flyes",
  // Delts
  "ex-db-lat-raise": "Side_Lateral_Raise",
  "ex-cable-lat-raise": "Standing_Low-Pulley_Deltoid_Raise",
  "band-lat-raise": "Lateral_Raise_-_With_Bands",
  "ex-face-pull": "Face_Pull",
  "ex-rear-delt-fly": "Seated_Bent-Over_Rear_Delt_Raise",
  "reverse-pec-deck": "Reverse_Machine_Flyes",
  "band-pull-apart": "Band_Pull_Apart",
  "ex-db-shrugs": "Dumbbell_Shrug",
  // Biceps
  "ex-barbell-curl": "Barbell_Curl",
  "ex-db-curl": "Dumbbell_Bicep_Curl",
  "ex-incline-db-curl": "Incline_Dumbbell_Curl",
  "ex-hammer-curl": "Hammer_Curls",
  "ex-preacher-curl": "Preacher_Curl",
  "ex-cable-curl": "Standing_Biceps_Cable_Curl",
  // Triceps
  "ex-tricep-pushdown": "Triceps_Pushdown_-_Rope_Attachment",
  "ex-overhead-tricep-ext": "Cable_Rope_Overhead_Triceps_Extension",
  "ex-skull-crusher": "EZ-Bar_Skullcrusher",
  "db-overhead-ext": "Standing_Dumbbell_Triceps_Extension",
  "bench-dip": "Bench_Dips",
  // Legs isolation
  "ex-leg-extension": "Leg_Extensions",
  "sissy-squat": "Weighted_Sissy_Squat",
  "ex-lying-leg-curl": "Lying_Leg_Curls",
  "ex-seated-leg-curl": "Seated_Leg_Curl",
  "nordic-curl": "Natural_Glute_Ham_Raise",
  // Glutes
  "ex-hip-thrust": "Barbell_Hip_Thrust",
  "db-hip-thrust": "Barbell_Hip_Thrust",
  "cable-kickback": "One-Legged_Cable_Kickback",
  "glute-bridge": "Butt_Lift_Bridge",
  "band-glute-bridge": "Butt_Lift_Bridge",
  "sl-glute-bridge": "Single_Leg_Glute_Bridge",
  // Calves
  "ex-standing-calf-raise": "Standing_Calf_Raises",
  "ex-seated-calf-raise": "Seated_Calf_Raise",
  "db-calf-raise": "Standing_Dumbbell_Calf_Raise",
  // Core
  "ex-plank": "Plank",
  "side-plank": "Side_Bridge",
  "dead-bug": "Dead_Bug",
  "ex-ab-wheel": "Ab_Roller",
  "ex-hanging-leg-raise": "Hanging_Leg_Raise",
  "cable-crunch": "Cable_Crunch",
  "ex-cable-woodchopper": "Standing_Cable_Wood_Chop",
  "pallof-press": "Pallof_Press",
  "band-pallof": "Pallof_Press",
  "russian-twist": "Russian_Twist",
  // Conditioning
  "jumping-jacks": "Jumping_Jacks",
  "mountain-climbers": "Mountain_Climbers",
  "burpee": "Burpees",
  "rower-intervals": "Rowing_Stationary",
  "bike-sprints": "Fan_Bike",
  "shadow-boxing": "Shadow_Boxing",
};

type ExerciseDemo = {
  /** Start and end position photos; empty when there is no close match. */
  frames: string[];
  /** A YouTube search for the exercise's form, always present. */
  videoUrl: string;
};

export function getExerciseDemo(
  exerciseId: string,
  exerciseName: string,
): ExerciseDemo {
  const demoId = DEMO_IDS[exerciseId];
  return {
    frames: demoId
      ? [`${IMAGE_BASE}/${demoId}/0.jpg`, `${IMAGE_BASE}/${demoId}/1.jpg`]
      : [],
    videoUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(
      `${exerciseName} proper form`,
    )}`,
  };
}
