# Technical Specification: Zero-Storage Voice Logging (Workout & Diet)

## 1. Overview & Goals

This specification defines a cross-platform speech-to-text (STT) architecture for an **Expo (React Native)** fitness and nutrition app. It is designed specifically for short-burst logs (5–15 seconds) such as *"3 sets of 10 incline dumbbell press at 20 kg"* or *"2 rotis, 1 bowl dal, 150 grams paneer."*

### Core Constraints
* **0 MB Model Storage:** No bundled or on-demand downloaded ML weights (critical for users with 80–90% full device storage).
* **0 Server STT Cost:** All transcription runs using OS-managed speech engines.
* **High Domain Accuracy:** Achieved via OS-native vocabulary biasing + a lightweight (<100 KB) TypeScript post-processing and fuzzy-matching pipeline.
* **Broad Device Support:** Works smoothly across budget Android phones, flagships, and iPhones.

---

## 2. Expo Setup & Native Module Strategy

Because OS-native speech recognition and vocabulary biasing require native permissions and APIs, this feature requires **Expo Development Builds** (`npx expo prebuild` / EAS Build) rather than Expo Go.

### Recommended Package Strategy
1. **Baseline Cross-Platform Engine (Fastest to Ship):**
   Use **`expo-speech-recognition`** (a dedicated Expo module wrapping Android's `SpeechRecognizer`—including `EXTRA_BIASING_STRINGS` on API 33+—and iOS's `SFSpeechRecognizer` with `contextualStrings`).
2. **Optional Next-Gen Upgrade (Custom Expo Module via `create-expo-module`):**
   * **Android 12+ (API 31+):** Wrap `com.google.mlkit:genai-speech-recognition:1.0.0-beta1` for continuous Kotlin Flow streaming and Gemini Nano on supported flagships.
   * **iOS 26+:** Wrap Apple's `SpeechAnalyzer` with `DictationTranscriber` and `AnalysisContext.contextualStrings`.

---

## 3. Platform Routing Architecture

All UI components interact with a single TypeScript interface (`VoiceLoggerService`). Underneath, the app routes to the best available 0 MB OS engine:

| Platform & Version | Primary Engine | Fallback Engine | Vocabulary Biasing Support |
|---|---|---|---|
| **Android 12+ (Flagships w/ AICore)** | ML Kit GenAI Speech Recognition (`MODE_ADVANCED`) | `SpeechRecognizer` + `EXTRA_BIASING_STRINGS` | Context-aware (Gemini Nano) / Biasing strings on fallback |
| **Android 13+ (API 33+)** | `SpeechRecognizer` (via `expo-speech-recognition`) | ML Kit GenAI (`Basic` mode) for continuous streaming | Yes (`EXTRA_BIASING_STRINGS`) |
| **Android 11 & Older** | Standard `SpeechRecognizer` | N/A | No (rely on post-STT fuzzy mapper) |
| **iOS 26+** | `SpeechAnalyzer` (`DictationTranscriber`) | `SFSpeechRecognizer` | Yes (`AnalysisContext.contextualStrings`) |
| **iOS 15–25** | `SFSpeechRecognizer` (via `expo-speech-recognition`) | N/A | Yes (`contextualStrings`) |

> **iOS 26 Note:** Always use `DictationTranscriber` rather than `SpeechTranscriber`, as `SpeechTranscriber` ignores custom `contextualStrings`.

---

## 4. Permissions & `app.json` Configuration

Configure microphone and speech recognition permissions in `app.json` (or `app.config.ts`):

```json
{
  "expo": {
    "plugins": [
      [
        "expo-speech-recognition",
        {
          "microphonePermission": "Allow $(PRODUCT_NAME) to access your microphone to log workouts and meals by voice.",
          "speechRecognitionPermission": "Allow $(PRODUCT_NAME) to convert your speech into workout and diet logs."
        }
      ]
    ],
    "android": {
      "permissions": [
        "android.permission.RECORD_AUDIO"
      ]
    }
  }
}
```

---

## 5. Dynamic Vocabulary Biasing

OS recognizers perform significantly better when given a focused list of domain terms. Keep the biasing array **under 100 short phrases** per session and swap it dynamically based on the active screen.

### Context A: Workout Mode
Combine the user's **top 20 recent exercises** with core gym terminology:
```ts
export const WORKOUT_BIASING_STRINGS = [
  // Units & structure
  "sets", "reps", "kg", "kilos", "lbs", "pounds", "RPE", "PR", "superset", "dropset",
  // Common exercises prone to misrecognition
  "RDL", "lat pulldown", "incline dumbbell press", "barbell row", "Bulgarian split squat",
  "face pulls", "tricep pushdown", "hammer curls", "leg press", "calf raises",
  "deadlift", "bench press", "overhead press", "pull ups", "dips"
];
```

### Context B: Diet Mode
Combine the user's **top 30 frequent foods** with common nutrition units and regional terms:
```ts
export const DIET_BIASING_STRINGS = [
  // Units
  "grams", "ml", "scoop", "scoops", "bowl", "katori", "slice", "tbsp", "tsp", "cup",
  // Foods & supplements prone to misrecognition
  "whey protein", "creatine", "paneer", "roti", "chapati", "dal", "paratha",
  "poha", "upma", "idli", "dosa", "oats", "chia seeds", "peanut butter",
  "chicken breast", "egg whites", "curd", "dahi", "lassi", "rajma", "chole"
];
```

---

## 6. UX & Recording Flow

Legacy Android `SpeechRecognizer` frequently cuts off users during brief pauses while they think (*"3 sets of... uh... 12 reps"*). The UI pattern directly solves this:

1. **Interaction Pattern:** Use **Push-to-Talk (Press & Hold)** or **Tap-to-Start / Tap-to-Stop** with a clear waveform indicator.
2. **Live Partial Preview:** Stream interim results (`interimResults: true`) directly into an editable text box so the user sees immediate feedback.
3. **Final-Phrase Retention:** When the user taps **Stop**, retain the latest partial transcript in state if the native engine does not emit a final result within `400ms`, preventing dropped trailing words.
4. **One-Tap Confirmation:** Parse the transcript into structured chips (e.g., `[Incline Dumbbell Press] [3 sets] [10 reps] [20 kg]`) with quick inline tap-to-edit before saving.

---

## 7. Zero-ML Post-STT Cleanup & Parser Pipeline (< 100 KB)

Run every raw transcript through a deterministic 3-stage TypeScript pipeline in `< 2ms`:

### Stage 1: Normalization
* Lowercase and strip filler words (`"uh"`, `"um"`, `"like"`, `"actually"`).
* Convert spoken numbers to digits (`"two"` -> `"2"`, `"half"` -> `"0.5"`, `"one and a half"` -> `"1.5"`).
* Standardize units (`"kilos"` / `"kilograms"` -> `"kg"`, `"gms"` / `"grams"` -> `"g"`, `"pounds"` -> `"lbs"`).

### Stage 2: Homophone & Fuzzy Correction
Fix predictable STT confusions using a lightweight map + Levenshtein/fuzzy match against your local exercise/food catalog:

```ts
const COMMON_STT_FIXES: Record<string, string> = {
  // Workout fixes
  "way protein": "whey protein",
  "lot pulldown": "lat pulldown",
  "lad pulldown": "lat pulldown",
  "sex of": "sets of",
  "reps of": "reps of",
  "rdls": "RDL",
  // Diet fixes
  "doll": "dal",
  "daal": "dal",
  "panir": "paneer",
  "rotti": "roti",
  "chapatti": "chapati",
  "creatin": "creatine",
  "way": "whey"
};
```

### Stage 3: Structured Extraction (Regex + Catalog Lookup)

#### Workout Output Schema
```ts
export interface ParsedWorkoutLog {
  rawTranscript: string;
  exerciseName: string;
  exerciseId?: string; // Matched from local catalog
  sets: number | null;
  reps: number | null;
  weight: number | null;
  unit: "kg" | "lbs" | null;
  confidence: "high" | "medium" | "low";
}
```
*Example Input:* `"3 sets of 10 incline dumbbell press at 20 kg"`  
*Example Output:* `{ exerciseName: "Incline Dumbbell Press", sets: 3, reps: 10, weight: 20, unit: "kg", confidence: "high" }`

#### Diet Output Schema
```ts
export interface ParsedDietItem {
  foodName: string;
  foodId?: string; // Matched from local catalog
  quantity: number;
  unit: string; // "g", "ml", "scoop", "piece", "bowl"
}

export interface ParsedDietLog {
  rawTranscript: string;
  mealType?: "breakfast" | "lunch" | "dinner" | "snack";
  items: ParsedDietItem[];
  confidence: "high" | "medium" | "low";
}
```
*Example Input:* `"2 rotis, 1 bowl dal, 150 grams paneer"`  
*Example Output:*
```json
{
  "rawTranscript": "2 rotis, 1 bowl dal, 150 grams paneer",
  "items": [
    { "foodName": "Roti", "quantity": 2, "unit": "piece" },
    { "foodName": "Dal", "quantity": 1, "unit": "bowl" },
    { "foodName": "Paneer", "quantity": 150, "unit": "g" }
  ],
  "confidence": "high"
}
```

---

## 8. Error Handling & Edge Cases

| Scenario | Required Handling |
|---|---|
| **Permission Denied** | Show an inline prompt explaining why mic access is needed with a deep-link button to OS App Settings (`Linking.openSettings()`). |
| **Offline / Poor Network** | Pass `requiresOnDeviceRecognition: true` when supported by the device; if the OS lacks an offline language pack, fall back gracefully to standard recognition and notify the user if completely offline. |
| **No Speech Detected** | Auto-stop after 5 seconds of silence; show subtle toast *"Didn't catch that—try holding the mic button."* |
| **Unlocked Bootloader (Android)** | If using the optional ML Kit GenAI module, catch availability failure via `checkStatus()` and silently route to `SpeechRecognizer`. |
| **Low Confidence Parse** | If `sets`/`reps` or `quantity` cannot be extracted, pre-fill the raw transcript into the manual search/entry field so the user never loses their input. |

---

## 9. Implementation Roadmap

1. **Phase 1 (MVP — 1–2 Days):** Install `expo-speech-recognition`, configure `app.json`, build the Push-to-Talk hook with `contextualStrings` / `EXTRA_BIASING_STRINGS`, and wire up Stage 1 & 2 text cleanup.
2. **Phase 2 (Structured Parsing — 2–3 Days):** Build the Workout & Diet regex/fuzzy parser and confirmation chip UI.
3. **Phase 3 (Optional Flagship Upgrade):** Add a custom Expo Native Module for Android ML Kit GenAI Speech Recognition (`1.0.0-beta1`) and iOS 26 `SpeechAnalyzer` (`DictationTranscriber`) behind the same `VoiceLoggerService` interface.