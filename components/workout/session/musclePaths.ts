import type { Muscle } from "@/shared/planning/exerciseLibrary";

/**
 * Clean, minimal front and back anatomical silhouette & muscle-group paths on
 * a `0 0 100 180` viewBox (original vector geometry matching Ripe's calm UI).
 * Can be swapped verbatim with offline `human-muscle-rig` (CC BY 4.0) path
 * exports if finer sub-muscle highlights are added in a future phase.
 */
export const BODY_VIEWBOX = "0 0 100 180";

/** Outer head + torso + arms + legs outline shared by both front and back views. */
export const BODY_BASE_PATH = [
  // Head & neck
  "M50 8 C56 8 60 13 60 20 C60 26 56 31 50 31 C44 31 40 26 40 20 C40 13 44 8 50 8 Z",
  "M45 30 L55 30 L56 37 L44 37 Z",
  // Torso, arms, legs silhouette
  "M44 36 C36 37 28 40 24 46 C20 52 17 65 14 78 C12 86 10 92 10 96 C10 99 13 100 16 98 C18 96 20 90 22 83 L27 65 L30 57 L31 74 L29 91 L30 112 L33 139 L34 166 C34 171 38 173 41 171 C43 169 44 164 44 158 L46 132 L49 108 L50 102 L51 108 L54 132 L56 158 C56 164 57 169 59 171 C62 173 66 171 66 166 L67 139 L70 112 L71 91 L69 74 L70 57 L73 65 L78 83 C80 90 82 96 84 98 C87 100 90 99 90 96 C90 92 88 86 86 78 C83 65 80 52 76 46 C72 40 64 37 56 36 Z",
].join(" ");

export const FRONT_MUSCLE_PATHS: Partial<Record<Muscle, readonly string[]>> = {
  shoulders: [
    "M34 39 C29 40 25 44 24 50 C24 53 26 55 29 54 C32 52 34 46 36 42 Z",
    "M66 39 C71 40 75 44 76 50 C76 53 74 55 71 54 C68 52 66 46 64 42 Z",
  ],
  chest: [
    "M35 42 C39 41 46 42 49 44 L49 55 C44 57 38 56 34 53 C32 50 32 45 35 42 Z",
    "M65 42 C61 41 54 42 51 44 L51 55 C56 57 62 56 66 53 C68 50 68 45 65 42 Z",
  ],
  biceps: [
    "M25 54 C21 56 18 63 18 69 C19 72 23 71 25 66 C27 61 28 56 25 54 Z",
    "M75 54 C79 56 82 63 82 69 C81 72 77 71 75 66 C73 61 72 56 75 54 Z",
  ],
  core: [
    "M42 57 L58 57 L57 86 C54 88 46 88 43 86 Z",
  ],
  quads: [
    "M33 93 C37 91 44 92 47 97 L45 129 C42 132 37 132 35 127 C32 117 31 103 33 93 Z",
    "M67 93 C63 91 56 92 53 97 L55 129 C58 132 63 132 65 127 C68 117 69 103 67 93 Z",
  ],
};

export const BACK_MUSCLE_PATHS: Partial<Record<Muscle, readonly string[]>> = {
  shoulders: [
    "M34 39 C29 40 25 44 24 50 C24 53 26 55 29 54 C32 52 34 46 36 42 Z",
    "M66 39 C71 40 75 44 76 50 C76 53 74 55 71 54 C68 52 66 46 64 42 Z",
  ],
  back: [
    "M37 40 L63 40 L66 56 L59 77 L50 81 L41 77 L34 56 Z",
  ],
  triceps: [
    "M25 54 C21 56 18 63 18 70 C20 72 24 70 26 65 C27 60 28 56 25 54 Z",
    "M75 54 C79 56 82 63 82 70 C80 72 76 70 74 65 C73 60 72 56 75 54 Z",
  ],
  glutes: [
    "M33 82 C38 80 46 81 49 85 L49 99 C43 102 35 100 32 95 C30 90 31 85 33 82 Z",
    "M67 82 C62 80 54 81 51 85 L51 99 C57 102 65 100 68 95 C70 90 69 85 67 82 Z",
  ],
  hamstrings: [
    "M33 102 C38 100 44 101 47 104 L45 129 C41 132 36 131 35 126 C33 118 32 109 33 102 Z",
    "M67 102 C62 100 56 101 53 104 L55 129 C59 132 64 131 65 126 C67 118 68 109 67 102 Z",
  ],
  calves: [
    "M35 136 C38 134 42 134 44 138 C45 144 43 153 40 158 C37 153 34 144 35 136 Z",
    "M65 136 C62 134 58 134 56 138 C55 144 57 153 60 158 C63 153 66 144 65 136 Z",
  ],
};
