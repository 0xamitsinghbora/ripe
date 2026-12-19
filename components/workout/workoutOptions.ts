import type { EquipmentPreset } from "@/lib/workout/workoutEquipment";
import type { ExperienceLevel } from "@/shared/domain";

export const EXPERIENCE_COPY: Record<ExperienceLevel, { label: string; desc: string }> = {
  none: { label: "No experience", desc: "Brand new to resistance training and weightlifting" },
  beginner: { label: "Beginner", desc: "Under 1 year of consistent gym or home training" },
  intermediate: { label: "Intermediate", desc: "1 to 3 years of structured lifting & progressive overload" },
  advanced: { label: "Advanced", desc: "3+ years of dedicated, heavy strength training" },
};

export const EQUIP_PRESET_LABELS: Record<EquipmentPreset, string> = {
  gym: "Full gym",
  home: "Home with dumbbells",
  bodyweight: "No equipment",
};
