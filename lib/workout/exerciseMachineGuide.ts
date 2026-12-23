import { findLibraryExercise } from "@/shared/planning/exerciseLibrary";

export type MachineSpotGuide = {
  /** Common label printed on gym machines / racks, e.g. "Pec Deck / Chest Fly". */
  commonLabel: string;
  /** One short sentence helping a beginner spot the right station in the gym. */
  howToSpot: string;
  /** One fast setup check before the first rep (seat height, pin, bench angle, grip). */
  quickSetup: string;
  /** Optional plain-English note when no machine is needed. */
  stationNote?: string;
};

/**
 * Plain-English gym station spotting & 10-second setup checks keyed by
 * canonical EXERCISE_LIBRARY id. Covers every machine and cable move plus
 * common rack/bench stations beginners mix up.
 */
export const MACHINE_SPOT_GUIDES: Readonly<Partial<Record<string, MachineSpotGuide>>> = {
  // --- Machines (Legs) ---
  "ex-leg-press": {
    commonLabel: "45° Leg Press",
    howToSpot: "Seated sled with a wide angled footplate and weight pegs on the sides.",
    quickSetup: "Feet hip-width in the middle of the plate; unlock safety handles before bending.",
  },
  "ex-hack-squat": {
    commonLabel: "Hack Squat Machine",
    howToSpot: "Slanted back pad with shoulder pads and a low angled platform.",
    quickSetup: "Tuck shoulders firmly under the pads and release the side safety levers at the top.",
  },
  "ex-leg-extension": {
    commonLabel: "Leg Extension",
    howToSpot: "Upright chair with one long roller pad hanging in front of your shins.",
    quickSetup: "Line your knees up with the side pivot bolt and rest the pad right above your ankles.",
  },
  "ex-lying-leg-curl": {
    commonLabel: "Lying Leg Curl",
    howToSpot: "Flat or slightly angled bench with a roller pad behind your ankles.",
    quickSetup: "Line your knees just past the bench edge and in line with the pivot circle.",
  },
  "ex-seated-leg-curl": {
    commonLabel: "Seated Leg Curl",
    howToSpot: "Chair with a thigh clamp pad on top and a movable roller pad under your calves.",
    quickSetup: "Lock the thigh pad snugly over your knees so your hips stay seated.",
  },
  "ex-standing-calf-raise": {
    commonLabel: "Standing Calf Raise",
    howToSpot: "Tall frame with two shoulder pads and a raised edge block to stand on.",
    quickSetup: "Place only the balls of your feet on the edge so your heels can drop fully.",
  },
  "ex-seated-calf-raise": {
    commonLabel: "Seated Calf Raise",
    howToSpot: "Low seat with a padded lever over your knees and a narrow foot bar.",
    quickSetup: "Adjust the knee pad snug at the bottom of your thighs and unlock the front lever.",
  },

  // --- Machines (Upper Body) ---
  "machine-chest-press": {
    commonLabel: "Chest Press Machine",
    howToSpot: "Seated bench with two forward handles that push straight out in front of you.",
    quickSetup: "Set seat height so the handles line up with the middle of your chest.",
  },
  "ex-pec-deck": {
    commonLabel: "Pec Deck / Chest Fly",
    howToSpot: "Upright seat with two long arms or handles that swing together in front.",
    quickSetup: "Adjust the seat so handles sit level with mid-chest and keep a soft bend in elbows.",
  },
  "machine-shoulder-press": {
    commonLabel: "Shoulder Press Machine",
    howToSpot: "High-backed chair with two handles sitting near ear level overhead.",
    quickSetup: "Set seat so grips start just above your shoulders without shrugging.",
  },
  "machine-lat-raise": {
    commonLabel: "Lateral Raise Machine",
    howToSpot: "Upright seat with side arm pads that lift out to the sides like wings.",
    quickSetup: "Line your shoulders up with the hinge points and press out with the pads, not wrists.",
  },
  "reverse-pec-deck": {
    commonLabel: "Reverse Fly / Rear Delt",
    howToSpot: "Same machine as the Pec Deck, turned around so your chest faces the pad.",
    quickSetup: "Swing the arms forward with the top pins and hold the handles with palms down or in.",
  },
  "ex-t-bar-row": {
    commonLabel: "Chest-Supported T-Bar Row",
    howToSpot: "Angled chest pad facing a pivoted weight bar with angled handles.",
    quickSetup: "Stand so the top of the chest pad sits just below your collarbone.",
  },

  // --- Machines (Cardio / Conditioning) ---
  "rower-intervals": {
    commonLabel: "Rowing Machine (Erg)",
    howToSpot: "Long low rail with a sliding seat, front flywheel fan, and a tethered handle.",
    quickSetup: "Strap feet across the widest part of your shoes and set the damper around 4–6.",
  },
  "bike-sprints": {
    commonLabel: "Air Bike / Assault Bike",
    howToSpot: "Stationary bike with a big fan wheel and moving push-pull arm handles.",
    quickSetup: "Set seat height so your leg has a slight bend at the bottom of the pedal stroke.",
  },

  // --- Cable Stations ---
  "ex-lat-pulldown": {
    commonLabel: "Lat Pulldown Station",
    howToSpot: "Tall cable tower with a seat, thigh pad, and a wide bar hanging overhead.",
    quickSetup: "Lower the thigh pad snugly over your legs so your hips stay anchored down.",
  },
  "neutral-pulldown": {
    commonLabel: "Lat Pulldown (V-Handle)",
    howToSpot: "Same pulldown tower as a wide pulldown, clipped with a narrow parallel grip.",
    quickSetup: "Swap the wide bar for the close V-handle and pin the thigh pad snugly.",
  },
  "ex-seated-cable-row": {
    commonLabel: "Seated Cable Row",
    howToSpot: "Low pulley bench with two angled footplates and a close triangle handle.",
    quickSetup: "Brace feet on the plates with softly bent knees before pulling the handle back.",
  },
  "ex-cable-fly": {
    commonLabel: "Dual Cable Crossover",
    howToSpot: "Two tall cable towers facing each other with single D-handles clipped on.",
    quickSetup: "Set both pulleys near shoulder height and pick matching light pins on each side.",
  },
  "ex-cable-lat-raise": {
    commonLabel: "Single Cable Column",
    howToSpot: "Adjustable cable tower with one D-handle clipped near the bottom.",
    quickSetup: "Drop the pulley to wrist or hip height and step one arm's length to the side.",
  },
  "ex-face-pull": {
    commonLabel: "High Cable + Rope",
    howToSpot: "Adjustable cable tower with a black braided rope clipped near head height.",
    quickSetup: "Set the pulley around face height and step back until the stack lifts slightly.",
  },
  "ex-cable-curl": {
    commonLabel: "Low Cable + Straight Bar",
    howToSpot: "Adjustable cable tower with a short bar or EZ bar clipped at the bottom.",
    quickSetup: "Drop the pulley to the lowest hole and step a foot back for steady tension.",
  },
  "ex-tricep-pushdown": {
    commonLabel: "High Cable + Rope",
    howToSpot: "High cable pulley with a short black rope attached overhead.",
    quickSetup: "Raise the pulley to the top slot and hold the rope ends with elbows at your ribs.",
  },
  "ex-overhead-tricep-ext": {
    commonLabel: "Cable Tower + Rope",
    howToSpot: "Same rope attachment clipped around hip to chest height, facing away.",
    quickSetup: "Face away from the tower, take a staggered stance, and bring the rope behind your head.",
  },
  "cable-pull-through": {
    commonLabel: "Low Cable + Rope",
    howToSpot: "Cable tower with the rope attachment set on the lowest hole.",
    quickSetup: "Face away, straddle the rope between your knees, and walk out two steps.",
  },
  "cable-kickback": {
    commonLabel: "Low Cable + Ankle Strap",
    howToSpot: "Low pulley tower clipped to a Velcro cuff instead of a handle.",
    quickSetup: "Wrap the cuff snugly above your ankle and hold the tower frame for balance.",
  },
  "cable-crunch": {
    commonLabel: "High Cable + Rope",
    howToSpot: "High pulley tower with a rope attachment and a floor mat below it.",
    quickSetup: "Kneel a step back from the tower and pin the rope knots beside your temples.",
  },
  "ex-cable-woodchopper": {
    commonLabel: "Adjustable Cable + Handle",
    howToSpot: "Single cable column with one D-handle set near shoulder height.",
    quickSetup: "Stand sideways to the tower with enough room to pivot your hips cleanly.",
  },
  "pallof-press": {
    commonLabel: "Mid Cable + D-Handle",
    howToSpot: "Single cable column with one D-handle clipped near chest height.",
    quickSetup: "Stand sideways, clasp the handle with both hands, and step out until the cable pulls.",
  },

  // --- Common Rack & Bench Stations (Free Weights) ---
  "ex-squat": {
    commonLabel: "Squat / Power Rack",
    howToSpot: "Upright cage holding a 20 kg Olympic barbell with adjustable safety bars.",
    quickSetup: "Set the J-hooks at mid-chest height and safety rails just below your bottom squat.",
    stationNote: "Standard Olympic bar weighs 20 kg (45 lb) before plates.",
  },
  "ex-front-squat": {
    commonLabel: "Squat / Power Rack",
    howToSpot: "Power rack or squat stand holding a standard 20 kg barbell.",
    quickSetup: "Set J-hooks slightly below collarbone height so you can step cleanly underneath.",
  },
  "ex-deadlift": {
    commonLabel: "Deadlift Platform / Floor",
    howToSpot: "Open rubber mat area with a barbell and large round bumper or iron plates.",
    quickSetup: "Use full-size plates (or stack mats underneath) so the bar sits at mid-shin height.",
  },
  "ex-rdl": {
    commonLabel: "Barbell or Rack",
    howToSpot: "Power rack holding a 20 kg barbell, or preset straight barbell rack.",
    quickSetup: "Set rack hooks near mid-thigh so you unrack standing tall instead of off the floor.",
  },
  "ex-bench-press": {
    commonLabel: "Flat Bench Press Rack",
    howToSpot: "Horizontal bench bolted under uprights holding a 20 kg Olympic bar.",
    quickSetup: "Lie with eyes directly under the bar; set safety arms just below chest level if solo.",
  },
  "ex-incline-bench": {
    commonLabel: "Incline Bench Rack",
    howToSpot: "Fixed angled bench rack with the backrest tilted around 30 degrees.",
    quickSetup: "Lie with eyes under the bar and slide the seat pad so you don't slip forward.",
  },
  "ex-ohp": {
    commonLabel: "Squat / Power Rack",
    howToSpot: "Standing space inside or facing a power rack with a 20 kg barbell.",
    quickSetup: "Set the hooks at upper-chest height so you can unrack cleanly onto your shoulders.",
  },
  "ex-barbell-row": {
    commonLabel: "Barbell or Open Floor",
    howToSpot: "Free Olympic bar near a rack or preset barbell stand.",
    quickSetup: "Start with the bar resting at hip height on low hooks or blocks if new to hinging.",
  },
  "ex-pullup": {
    commonLabel: "Pull-Up Bar / Rig",
    howToSpot: "High overhead bar on a cable tower, squat rack, or standalone frame.",
    quickSetup: "Use a box or step if you need help reaching the bar with palms facing away.",
  },
  "ex-chinup": {
    commonLabel: "Pull-Up Bar / Rig",
    howToSpot: "Overhead horizontal bar on a rack or assisted pull-up frame.",
    quickSetup: "Grab the bar shoulder-width with palms facing you.",
  },
  "ex-dips-chest": {
    commonLabel: "Dip Station / Parallel Bars",
    howToSpot: "Two waist-to-chest-high parallel bars on a standalone tower or rig.",
    quickSetup: "Pick the narrower or wider end so your hands sit comfortably just outside shoulders.",
  },
  "ex-preacher-curl": {
    commonLabel: "Preacher Bench + EZ Bar",
    howToSpot: "Low seat with an angled armrest pad and a zigzag EZ-curl bar.",
    quickSetup: "Set seat height so your armpits rest snugly over the top edge of the pad.",
  },
  "ex-skull-crusher": {
    commonLabel: "Flat Bench + EZ Bar",
    howToSpot: "Flat dumbbell bench paired with the wavy EZ-curl barbell.",
    quickSetup: "Plant both feet flat and set your head near the end of the bench for room behind.",
  },
  "ex-hip-thrust": {
    commonLabel: "Flat Bench + Barbell Pad",
    howToSpot: "Low sturdy bench with an Olympic bar and a foam hip pad nearby.",
    quickSetup: "Wrap the foam pad centered on the bar and wedge the bench against a wall or rack.",
  },
  "ex-ab-wheel": {
    commonLabel: "Ab Roller + Mat",
    howToSpot: "Small double-wheel roller with side handles, usually near the stretching mats.",
    quickSetup: "Fold a floor mat under your knees and start near a wall to limit your rollout distance.",
  },
  "ex-hanging-leg-raise": {
    commonLabel: "Pull-Up Bar / Captain's Chair",
    howToSpot: "High overhead bar, or a vertical frame with forearm pads and a backrest.",
    quickSetup: "Use the padded arm-rest station first if your grip gives out before your core.",
  },
};

/**
 * Returns plain-English gym/machine spotting guidance matched by canonical id
 * or case-insensitive exercise name. Returns undefined for unknown/custom moves
 * so the UI hides the card cleanly.
 */
export function getMachineSpotGuide(idOrName: string): MachineSpotGuide | undefined {
  const direct = MACHINE_SPOT_GUIDES[idOrName.trim()];
  if (direct) return direct;
  const ex = findLibraryExercise(idOrName);
  return ex ? MACHINE_SPOT_GUIDES[ex.id] : undefined;
}
