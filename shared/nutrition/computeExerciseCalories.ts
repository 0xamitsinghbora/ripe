type WeeklyWorkouts = "0-2" | "3-5" | "6+";
type LiftingExperience = "none" | "beginner" | "intermediate" | "advanced";

type Params = {
  weeklyWorkouts: WeeklyWorkouts;
  training: "none" | "both";
  weight: number;
  liftingExperience: LiftingExperience;
};

const WORKOUTS_PER_WEEK: Record<WeeklyWorkouts, number> = {
  "0-2": 1.5,
  "3-5": 4,
  "6+": 6.5,
};

const LIFTING_MET: Record<LiftingExperience, number> = {
  none: 2.0,
  beginner: 3.5,
  intermediate: 5.0,
  advanced: 6.0,
};

const LIFTING_MINUTES: Record<LiftingExperience, number> = {
  none: 0,
  beginner: 45,
  intermediate: 60,
  advanced: 70,
};

const CARDIO_MET = 5.0;
const CARDIO_MINUTES = 35;

export default function computeExerciseCalories({
  weeklyWorkouts,
  training,
  weight,
  liftingExperience,
}: Params) {
  if (training === "none") return 0;

  const totalWeeklySessions = WORKOUTS_PER_WEEK[weeklyWorkouts];
  const liftSessions = Math.max(0, Math.round(totalWeeklySessions * 0.6));
  const cardioSessions = Math.max(0, totalWeeklySessions - liftSessions);

  const liftKcalPerSession =
    ((LIFTING_MET[liftingExperience] * 3.5 * weight) / 200) * LIFTING_MINUTES[liftingExperience];
  const cardioKcalPerSession = ((CARDIO_MET * 3.5 * weight) / 200) * CARDIO_MINUTES;

  return (liftSessions * liftKcalPerSession + cardioSessions * cardioKcalPerSession) / 7;
}
