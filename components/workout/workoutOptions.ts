import type { EquipmentPreset } from "@/lib/workout/workoutEquipment";
import {
  BicepsFlexedIcon,
  BoneIcon,
  DumbbellIcon,
  FlameIcon,
  FootprintsIcon,
  HandIcon,
  ZapIcon,
  type LucideIcon,
} from "lucide-react-native";
import type { ExperienceLevel, TrainingFocus, WeeklyFrequency, WorkoutInjury } from "@/shared/domain";

export const EXPERIENCE_COPY: Record<ExperienceLevel, { label: string; desc: string }> = {
  none: { label: "No experience", desc: "Brand new to resistance training and weightlifting" },
  beginner: { label: "Beginner", desc: "Under 1 year of consistent gym or home training" },
  intermediate: { label: "Intermediate", desc: "1 to 3 years of structured lifting & progressive overload" },
  advanced: { label: "Advanced", desc: "3+ years of dedicated, heavy strength training" },
};

export const FREQUENCY_COPY: Record<WeeklyFrequency, { label: string; desc: string }> = {
  "0": {
    label: "0 Days (Diet + Steps Only)",
    desc: "Hide gym splits and focus on food targets & daily steps",
  },
  "0-2": { label: "1 - 2 days / week", desc: "Light schedule or full-body workouts" },
  "3-5": { label: "3 - 4 days / week", desc: "Balanced split (Upper/Lower or Push/Pull/Legs)" },
  "6+": { label: "5+ days / week", desc: "High volume or dedicated split routine" },
};

export const FOCUS_COPY: Record<TrainingFocus, { label: string; desc: string }> = {
  hypertrophy: { label: "Muscle building", desc: "Hypertrophy, aesthetics, and progressive volume" },
  strength: { label: "Strength & power", desc: "Heavy compound lifts and maximum 1RM power" },
  fitness: { label: "General fitness", desc: "Conditioning, endurance, and overall joint health" },
};

export const INJURY_COPY: Record<WorkoutInjury, { label: string; desc: string }> = {
  knee_pain: { label: "Knee pain", desc: "Avoids deep squats, lunges, and high-impact jumps" },
  lower_back_injury: { label: "Lower-back injury", desc: "Avoids heavy axial spinal loading and bent-over rows" },
  shoulder_impingement: {
    label: "Shoulder impingement",
    desc: "Avoids overhead presses, dips, and wide barbell bench",
  },
  wrist_elbow_pain: {
    label: "Wrist or elbow pain",
    desc: "Avoids floor wrist extension and heavy elbow-extension lifts",
  },
};

export const FOCUS_ICONS: Record<TrainingFocus, LucideIcon> = {
  hypertrophy: DumbbellIcon,
  strength: ZapIcon,
  fitness: FlameIcon,
};

export const INJURY_ICONS: Record<WorkoutInjury, LucideIcon> = {
  knee_pain: FootprintsIcon,
  lower_back_injury: BoneIcon,
  shoulder_impingement: BicepsFlexedIcon,
  wrist_elbow_pain: HandIcon,
};

export const EQUIP_PRESET_LABELS: Record<EquipmentPreset, string> = {
  gym: "Full gym",
  home: "Home gym",
  bodyweight: "No equipment",
};

export function formatWeeklyDaysShort(frequency: WeeklyFrequency | undefined): string {
  const days = frequency === "0-2" ? "1-2" : frequency === "6+" ? "5+" : "3-4";
  return `${days} days/wk`;
}
