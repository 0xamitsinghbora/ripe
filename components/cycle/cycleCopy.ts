import type { cycleConcern, CycleSymptom, Flow } from "@/lib/body/cycle";
import type { CycleSubPhase, MenopauseStage } from "@/shared/domain";

export const FLOW_LABELS: Record<Flow, string> = { light: "Light", medium: "Medium", heavy: "Heavy" };

export const SUB_PHASE_LABELS: Record<CycleSubPhase, string> = {
  menstrual: "Menstrual phase",
  follicular: "Follicular phase",
  ovulation: "Ovulation window",
  luteal: "Luteal phase",
};

export const SYMPTOM_LABELS: Record<CycleSymptom, string> = {
  cramps: "Cramps",
  bloating: "Bloating",
  cravings: "Cravings",
  headache: "Headache",
  tired: "Tired",
  low_mood: "Low mood",
};

export const STAGE_LABELS: Record<MenopauseStage, string> = {
  perimenopause: "Perimenopause",
  menopause: "Menopause",
};

/** What the plan does differently at each stage. */
export const STAGE_NOTES: Record<MenopauseStage, string> = {
  perimenopause:
    "Your plan has more protein to protect muscle, and more calcium and vitamin D. Gaps of 45 to 90 days between periods are treated as normal.",
  menopause:
    "Your plan has more protein to protect muscle, more calcium and vitamin D for your bones, and less iron. Water weight around a period is no longer expected.",
};

type Concern = NonNullable<ReturnType<typeof cycleConcern>>;

export const CONCERN_COPY: Record<Concern, { title: string; body: string }> = {
  absent: {
    title: "No period for 3 months",
    body: "If your periods have stopped and you're not pregnant, please see a gynaecologist. If you're cutting calories or training hard, ease off: eat a bit more and train a bit less.",
  },
  irregular: {
    title: "Your cycles look irregular",
    body: "Cycles shorter than 24 days, longer than 38, or changing a lot from month to month are common and often harmless, but worth showing a gynaecologist, especially if it's new for you.",
  },
  menopause_year: {
    title: "12 months without a period",
    body: "Going 12 months in a row without bleeding usually marks the transition into menopause. You can switch your life stage to Menopause below, or confirm with your doctor.",
  },
  postmenopausal: {
    title: "Bleeding logged after menopause",
    body: "Any bleeding once menopause is reached should be checked by a gynaecologist promptly, even if it is light.",
  },
};
