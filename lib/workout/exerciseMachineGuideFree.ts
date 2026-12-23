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
 * Plain-English station & setup guides for free-weight, kettlebell, band,
 * bodyweight, and conditioning exercises (Phase B — completes 123/123 coverage).
 */
export const FREE_STATION_GUIDES: Readonly<Partial<Record<string, MachineSpotGuide>>> = {
  // --- Squat & Lunge ---
  "goblet-squat": {
    commonLabel: "Single Dumbbell + Open Floor",
    howToSpot: "Any open floor space near the dumbbell rack; no bench or rack needed.",
    quickSetup: "Cup one end of a light-to-medium dumbbell tight against your chest.",
  },
  "kb-goblet-squat": {
    commonLabel: "Single Kettlebell + Open Floor",
    howToSpot: "Clear rubber floor space near the kettlebell rack.",
    quickSetup: "Hold the kettlebell by the side horns close to your collarbone.",
  },
  "bw-squat": {
    commonLabel: "No Equipment / Open Floor",
    howToSpot: "Any flat patch of floor where you can step shoulder-width apart.",
    quickSetup: "Turn toes slightly out and point knees the same direction as you drop.",
    stationNote: "No machine needed — great when squat racks are busy.",
  },
  "pistol-squat": {
    commonLabel: "No Equipment + Support (Optional)",
    howToSpot: "Open floor, optionally beside a rack post or doorway for light balance.",
    quickSetup: "Test one slow rep near a sturdy frame or bench until balance feels steady.",
  },
  "ex-bulgarian-split-squat": {
    commonLabel: "Flat Bench + Dumbbells",
    howToSpot: "Any flat bench with two steps of clear floor directly in front of it.",
    quickSetup: "Rest your back laces on the bench edge; front foot flat about two feet forward.",
  },
  "ex-lunges": {
    commonLabel: "Clear Walkway + Dumbbells",
    howToSpot: "Open turf strip or aisle free of benches and dropped plates.",
    quickSetup: "Grab matching dumbbells and keep shoulders relaxed over your hips.",
  },
  "db-step-up": {
    commonLabel: "Plyo Box or Flat Bench",
    howToSpot: "Knee-height wooden box, sturdy aerobic step, or flat bench.",
    quickSetup: "Pick a height where your top thigh sits roughly level with the floor.",
  },
  "bb-reverse-lunge": {
    commonLabel: "Squat / Power Rack",
    howToSpot: "Power rack with a 20 kg Olympic bar and two steps of clear space behind.",
    quickSetup: "Set J-hooks at mid-chest and double-check nothing sits behind your heel.",
  },
  "bw-reverse-lunge": {
    commonLabel: "No Equipment / Open Floor",
    howToSpot: "Flat floor space with one long stride of room behind you.",
    quickSetup: "Keep a wall or chair within fingertip reach if balance feels wobbly.",
  },
  "bw-split-squat": {
    commonLabel: "No Equipment / Open Floor",
    howToSpot: "Any quiet floor spot; a folded mat cushions the back knee.",
    quickSetup: "Take a wide staggered stance like railroad tracks, not a tightrope.",
  },

  // --- Hinge ---
  "ex-db-rdl": {
    commonLabel: "Pair of Dumbbells + Open Floor",
    howToSpot: "Open floor beside the dumbbell rack with room to hinge forward.",
    quickSetup: "Hold dumbbells right in front of your thighs before pushing hips back.",
  },
  "good-morning": {
    commonLabel: "Squat / Power Rack",
    howToSpot: "Power rack holding a 20 kg Olympic barbell.",
    quickSetup: "Set hooks at mid-chest height and place the bar across upper back muscle, not neck.",
  },
  "kb-swing": {
    commonLabel: "Kettlebell + Clear Space",
    howToSpot: "Open turf or mat area with plenty of room ahead of your swing path.",
    quickSetup: "Start with the bell one foot in front of your toes so you can hike it back.",
  },
  "bw-sl-hinge": {
    commonLabel: "No Equipment / Open Floor",
    howToSpot: "Flat floor near a rack post or wall if you want fingertip balance.",
    quickSetup: "Keep a soft bend in the standing knee and both hips pointing straight down.",
  },

  // --- Chest & Push ---
  "ex-db-bench": {
    commonLabel: "Flat Bench + Dumbbells",
    howToSpot: "Standalone flat bench near the dumbbell rack.",
    quickSetup: "Sit with dumbbells on your thighs, then kick them up smoothly as you lie back.",
  },
  "ex-incline-db-bench": {
    commonLabel: "Adjustable Bench + Dumbbells",
    howToSpot: "Adjustable bench with a pin/notch backrest near the dumbbells.",
    quickSetup: "Click the backrest to about 30 degrees (1–2 notches above flat) and lift the seat.",
  },
  "db-fly": {
    commonLabel: "Flat Bench + Light Dumbbells",
    howToSpot: "Standalone flat bench near the lighter end of the dumbbell rack.",
    quickSetup: "Pick lighter weights than presses; start straight overhead with a slight elbow bend.",
  },
  "ex-pushups": {
    commonLabel: "Floor Mat (Optional)",
    howToSpot: "Any open floor area; no machine needed.",
    quickSetup: "Place hands slightly wider than shoulders with wrists stacked under them.",
    stationNote: "No machine needed — swap in if chest presses are taken.",
  },
  "incline-push-up": {
    commonLabel: "Bench, Box, or Rack Bar",
    howToSpot: "Flat bench, sturdy table, or barbell locked waist-high in a rack.",
    quickSetup: "Higher hands make it easier; lock the bench or bar so it cannot slide.",
  },
  "decline-push-up": {
    commonLabel: "Floor + Flat Bench / Step",
    howToSpot: "Low step or flat bench with push-up space directly in front.",
    quickSetup: "Place toes firmly on the edge and brace your core before lowering.",
  },
  "wall-push-up": {
    commonLabel: "Clear Wall Space",
    howToSpot: "Any flat, unobstructed wall with non-slip flooring.",
    quickSetup: "Stand an arm's length away with hands flat at chest height.",
  },
  "wide-push-up": {
    commonLabel: "Floor Mat (Optional)",
    howToSpot: "Flat floor space with elbow room on both sides.",
    quickSetup: "Set hands wider than shoulder-width while keeping fingers pointed forward.",
  },

  // --- Shoulders ---
  "ex-db-shoulder-press": {
    commonLabel: "Upright Bench + Dumbbells",
    howToSpot: "Adjustable bench set almost vertical near the dumbbell rack.",
    quickSetup: "Set backrest one notch below straight upright so your lower back stays braced.",
  },
  "ex-arnold-press": {
    commonLabel: "Upright Bench + Dumbbells",
    howToSpot: "Adjustable bench set high near the dumbbell rack.",
    quickSetup: "Use slightly lighter dumbbells than standard presses while learning the rotation.",
  },
  "kb-press": {
    commonLabel: "Single Kettlebell + Open Floor",
    howToSpot: "Open floor area with clear ceiling height overhead.",
    quickSetup: "Tuck the bell on the back of your forearm with your wrist straight and firm.",
  },
  "pike-push-up": {
    commonLabel: "Floor Mat (Optional)",
    howToSpot: "Open floor patch; no equipment required.",
    quickSetup: "Walk feet toward hands into an upside-down V so hips stack high.",
  },
  "incline-pike-push-up": {
    commonLabel: "Bench, Chair, or Low Step",
    howToSpot: "Sturdy flat bench or knee-high box with floor space behind.",
    quickSetup: "Keep the bench braced and walk feet back until your torso angles overhead.",
  },
  hspu: {
    commonLabel: "Clear Wall + Mat",
    howToSpot: "Empty wall section with a thin floor mat placed at the base.",
    quickSetup: "Place hands slightly wider than shoulders about 6–12 inches from the wall.",
  },
  "ex-db-lat-raise": {
    commonLabel: "Light Dumbbells + Open Floor",
    howToSpot: "Standing area beside the dumbbell rack (often facing a mirror).",
    quickSetup: "Pick light weights you can lift smoothly without swinging your torso.",
  },
  "band-lat-raise": {
    commonLabel: "Long Resistance Band",
    howToSpot: "Thin loop or tube band with handles, usually on the stretching rack.",
    quickSetup: "Stand evenly on the middle of the band so tension matches left and right.",
  },
  "prone-y-raise": {
    commonLabel: "Floor Mat",
    howToSpot: "Flat floor mat with overhead arm room.",
    quickSetup: "Lie face down with forehead resting lightly on a towel and thumbs pointing up.",
  },
  "ex-rear-delt-fly": {
    commonLabel: "Light Dumbbells + Optional Bench",
    howToSpot: "Open floor or flat bench beside the light dumbbells.",
    quickSetup: "Hinge torso nearly flat (or rest chest on an incline bench) with soft elbows.",
  },
  "band-pull-apart": {
    commonLabel: "Light Resistance Band",
    howToSpot: "Flat thin loop band or tube band on the mobility rack.",
    quickSetup: "Hold shoulder-width at chest height with arms straight and slight slack.",
  },
  "prone-t-raise": {
    commonLabel: "Floor Mat",
    howToSpot: "Flat floor mat with space to open both arms wide.",
    quickSetup: "Lie face down with arms straight out in a T shape and thumbs pointing up.",
  },

  // --- Back & Pull ---
  "ex-db-row": {
    commonLabel: "Flat Bench + Single Dumbbell",
    howToSpot: "Flat bench with space alongside it to plant one knee and hand.",
    quickSetup: "Rest same-side knee and palm squarely on the bench with a flat spine.",
  },
  "chest-supported-db-row": {
    commonLabel: "Incline Bench + Dumbbells",
    howToSpot: "Adjustable bench pitched around 30–45 degrees near the dumbbells.",
    quickSetup: "Sit chest-down with feet braced behind you and chin just above the top edge.",
  },
  "band-row": {
    commonLabel: "Resistance Band + Anchor",
    howToSpot: "Sturdy upright post, rack, or door anchor with a looped band.",
    quickSetup: "Loop the band securely around the anchor at rib height before stepping back.",
  },
  "doorframe-row": {
    commonLabel: "Sturdy Doorframe or Post",
    howToSpot: "Solid vertical doorframe or heavy rack upright (never a hollow door).",
    quickSetup: "Grip firmly near waist height and walk feet closer until your back leans taut.",
  },
  "inverted-row": {
    commonLabel: "Smith Bar or Low Rack Bar",
    howToSpot: "Fixed horizontal bar set around waist height on a Smith machine or rack.",
    quickSetup: "Test the bar locks before hanging underneath; bend knees to make it easier.",
  },
  "negative-pull-up": {
    commonLabel: "Pull-Up Bar + Step Box",
    howToSpot: "Overhead pull-up bar with a sturdy plyo box or bench underneath.",
    quickSetup: "Set the box high enough to step smoothly up to chin-over-bar height.",
  },
  "superman-lat-pull": {
    commonLabel: "Floor Mat",
    howToSpot: "Any quiet floor mat with space to reach arms overhead.",
    quickSetup: "Lie face down with ribs relaxed and gaze straight at the mat.",
  },
  "band-pull-up": {
    commonLabel: "Pull-Up Bar + Thick Loop Band",
    howToSpot: "High pull-up bar with a wide heavy-duty assist band hanging from it.",
    quickSetup: "Loop the band firmly over the bar and tuck one knee or foot safely inside.",
  },

  // --- Arms ---
  "ex-barbell-curl": {
    commonLabel: "Straight or Preset Barbell",
    howToSpot: "Preset curl rack (10–30 kg fixed bars) or EZ-curl bar.",
    quickSetup: "Stand tall, grip shoulder-width palms up, and pin elbows to your sides.",
  },
  "ex-db-curl": {
    commonLabel: "Dumbbells + Standing Space",
    howToSpot: "Open spot near the dumbbell rack, clear of foot traffic.",
    quickSetup: "Start arms long beside your thighs with shoulders dropped down.",
  },
  "ex-incline-db-curl": {
    commonLabel: "Incline Bench + Dumbbells",
    howToSpot: "Adjustable bench pitched around 45–60 degrees near the dumbbells.",
    quickSetup: "Sit back so your arms hang straight down behind your torso.",
  },
  "ex-hammer-curl": {
    commonLabel: "Dumbbells + Standing Space",
    howToSpot: "Any clear standing spot beside the dumbbell rack.",
    quickSetup: "Hold dumbbells with palms facing each other (thumbs up) the whole rep.",
  },
  "band-curl": {
    commonLabel: "Resistance Band",
    howToSpot: "Long loop or handle band from the stretching rack.",
    quickSetup: "Stand evenly on the band with feet hip-width to set the tension.",
  },
  "towel-curl": {
    commonLabel: "Hand Towel + No Machine",
    howToSpot: "Any floor spot or chair with a sturdy folded hand towel.",
    quickSetup: "Loop the towel under one foot and resist smoothly as you pull upward.",
  },
  "chin-up-hold": {
    commonLabel: "Pull-Up Bar + Step Box",
    howToSpot: "Overhead pull-up bar with a box or bench to reach the top.",
    quickSetup: "Step up palms facing you, chin clear of the bar, then lift feet off the box.",
  },
  "ex-close-grip-bench": {
    commonLabel: "Flat Bench Press Rack",
    howToSpot: "Same flat bench rack used for standard barbell bench press.",
    quickSetup: "Move hands inward to shoulder-width and keep elbows tucked closer to ribs.",
  },
  "db-overhead-ext": {
    commonLabel: "Single Dumbbell + Bench/Floor",
    howToSpot: "Upright bench or open floor with clear ceiling height.",
    quickSetup: "Cup the top inner plate with both hands and keep elbows pointing forward.",
  },
  "band-pushdown": {
    commonLabel: "Band + High Anchor",
    howToSpot: "Pull-up bar or high rack crossbeam with a looped light band.",
    quickSetup: "Pull the band securely overhead and pin your elbows beside your ribs.",
  },
  "wall-triceps-extension": {
    commonLabel: "Clear Wall Space",
    howToSpot: "Flat unobstructed wall with firm grip underfoot.",
    quickSetup: "Place forearms flat against the wall at shoulder height and step feet back.",
  },
  "bench-dip": {
    commonLabel: "Flat Bench + Floor Space",
    howToSpot: "Sturdy flat bench pushed sideways with open floor out front.",
    quickSetup: "Grip the front edge beside your hips; keep knees bent to start easier.",
  },
  "diamond-push-up": {
    commonLabel: "Floor Mat (Optional)",
    howToSpot: "Any flat floor area; no machine needed.",
    quickSetup: "Bring thumbs and index fingers close together under the center of your chest.",
  },

  // --- Lower Body Isolation ---
  "wall-sit": {
    commonLabel: "Smooth Wall Space",
    howToSpot: "Flat clear wall section with non-slip flooring.",
    quickSetup: "Slide down until thighs sit parallel to the floor and knees stack over ankles.",
  },
  "sissy-squat": {
    commonLabel: "Floor + Upright Support",
    howToSpot: "Rack post, cable column, or doorframe you can lightly hold for balance.",
    quickSetup: "Stand tall beside the post and lower only as far as your knees feel smooth.",
  },
  "straight-leg-raise": {
    commonLabel: "Floor Mat",
    howToSpot: "Quiet floor mat with room to stretch both legs out.",
    quickSetup: "Sit tall or lie back with one knee bent flat and the working leg locked straight.",
  },
  "band-terminal-knee-ext": {
    commonLabel: "Band + Low Post",
    howToSpot: "Sturdy rack upright or bench leg with a medium loop band.",
    quickSetup: "Anchor the band at knee height and step back until the loop pulls taut behind knee.",
  },
  "db-leg-curl": {
    commonLabel: "Flat Bench + Single Dumbbell",
    howToSpot: "Flat bench with a light dumbbell positioned near the foot end.",
    quickSetup: "Lie face down, clamp the dumbbell handle securely between your arches, then lift.",
  },
  "sliding-leg-curl": {
    commonLabel: "Smooth Floor + Sliders / Towel",
    howToSpot: "Wood/tile/turf floor with gym gliders, socks, or two small towels.",
    quickSetup: "Lie on a mat with heels resting on the towels and hips lifted off the floor.",
  },
  "nordic-curl": {
    commonLabel: "Floor Mat + Ankle Anchor",
    howToSpot: "Low padded bar, partner, or heavy loaded bench you can hook heels under.",
    quickSetup: "Pad your knees well and anchor both ankles snugly before leaning forward.",
  },
  "db-hip-thrust": {
    commonLabel: "Flat Bench + Dumbbell",
    howToSpot: "Low flat bench wedged against a wall or rack with a dumbbell nearby.",
    quickSetup: "Rest upper shoulder blades on the bench edge and center the dumbbell across hips.",
  },
  "band-glute-bridge": {
    commonLabel: "Floor Mat + Mini Band",
    howToSpot: "Floor mat with a short fabric or rubber loop band above your knees.",
    quickSetup: "Lie flat with heels near hips and press knees gently outward against the band.",
  },
  "glute-bridge": {
    commonLabel: "Floor Mat",
    howToSpot: "Any open mat area; no machine needed.",
    quickSetup: "Lie on your back with knees bent and feet flat, about a palm away from glutes.",
  },
  "sl-glute-bridge": {
    commonLabel: "Floor Mat",
    howToSpot: "Open floor mat with space to extend one leg straight.",
    quickSetup: "Plant one heel firmly near your hip and hold the opposite knee tucked or straight.",
  },
  "db-calf-raise": {
    commonLabel: "Step Edge + Dumbbells",
    howToSpot: "Aerobic step, weight plate stack, or rack base beside light dumbbells.",
    quickSetup: "Stand on the edge with only the balls of your feet supported; hold frame if needed.",
  },
  "sl-calf-raise": {
    commonLabel: "Step Edge + Hand Support",
    howToSpot: "Sturdy step or raised edge next to a wall or rack post for balance.",
    quickSetup: "Hook the free foot behind your working ankle so the full rep stays steady.",
  },

  // --- Core & Conditioning ---
  "ex-plank": {
    commonLabel: "Floor Mat",
    howToSpot: "Quiet flat mat with space to lie full length.",
    quickSetup: "Stack elbows straight under your shoulders and press forearms flat.",
    stationNote: "No machine needed.",
  },
  "dead-bug": {
    commonLabel: "Floor Mat",
    howToSpot: "Open floor mat with room to reach arms overhead and legs forward.",
    quickSetup: "Press your lower back flat against the mat before lowering opposite limbs.",
  },
  "band-pallof": {
    commonLabel: "Band + Mid Anchor",
    howToSpot: "Upright rack post or door anchor with a medium resistance band.",
    quickSetup: "Clip the band at chest height, turn sideways, and step out until it pulls.",
  },
  "side-plank": {
    commonLabel: "Floor Mat",
    howToSpot: "Flat floor mat with clear body length.",
    quickSetup: "Stack your elbow directly beneath your shoulder; bend bottom knee for easier setup.",
  },
  "russian-twist": {
    commonLabel: "Floor Mat",
    howToSpot: "Open mat; optionally keep a light plate or dumbbell beside you.",
    quickSetup: "Sit tall, lean slightly back with a flat chest, and keep heels resting to start.",
  },
  "jumping-jacks": {
    commonLabel: "Open Floor",
    howToSpot: "Flat non-slip patch with headroom to clap overhead.",
    quickSetup: "Check surrounding floor is clear of bags, weights, and water bottles.",
  },
  "mountain-climbers": {
    commonLabel: "Floor Mat",
    howToSpot: "High-grip mat or turf strip with full plank length.",
    quickSetup: "Stack shoulders over wrists and keep hips level before driving knees in.",
  },
  burpee: {
    commonLabel: "Open Floor / Turf",
    howToSpot: "Clear space with enough ceiling height to jump cleanly at the top.",
    quickSetup: "Step feet back and up instead of jumping if you want lower impact.",
  },
  "kb-swing-intervals": {
    commonLabel: "Kettlebell + Timer",
    howToSpot: "Open floor near the kettlebell rack with a visible clock or phone timer.",
    quickSetup: "Pick a weight you can swing smoothly for the full work interval with a flat back.",
  },
  "shadow-boxing": {
    commonLabel: "Open Floor",
    howToSpot: "Clear patch of floor with an arm's length free in every direction.",
    quickSetup: "Keep hands up at chin height and pivot lightly through the balls of your feet.",
  },
};
