# Global Localization & Internationalization (i18n / l10n) Roadmap

This document outlines the phased roadmap for transforming **Flow** into a truly global, culturally aware, offline-first health, nutrition, and fitness platform.

---

## Architecture Principles

1. **Strict Metric Internal Storage**: All internal database models, calculations, and formulas (BMR, TDEE, Mifflin-St Jeor, BMI, macro ratios, barbell load) always store and compute values in standard metric units (`kg`, `meters`, `cm`, `g`, `ml`). Unit preferences (`imperial` vs `metric`) and localized conversions are strictly presentation and input layer concerns.
2. **Offline-First & Zero Bloat**: Translations, country metadata, and formatting use Hermes-native `Intl` APIs (`Intl.DisplayNames`, `Intl.DateTimeFormat`, `Intl.NumberFormat`, `Intl.RelativeTimeFormat`) and MMKV key-value storage without bundling bulky runtime dependencies.
3. **Respect User Autonomy**: System device defaults auto-configure initial settings seamlessly, but users can independently override country, language, measurement system (Metric vs Imperial), scale unit (`g` vs `oz`), and first day of the week at any time.

---

## Phase Overview

```
Phase 0: Worldwide Countries & Measurement Systems [COMPLETED]
   │
   ├── Phase 1: Multilingual UI Translation Architecture (i18n) [COMPLETED]
   │
   ├── Phase 2: Cultural Cuisines & Religious / Dietary Preferences [COMPLETED]
   │
   ├── Phase 3: Global Food Database & Barcode Scanning (Open Food Facts)
   │
   ├── Phase 4: Calendar, Clock & Temporal Localization
   │
   ├── Phase 5: Workout, Barbell & Gym Equipment Localization
   │
   ├── Phase 6: Population-Specific Health & Physiological Guidelines
   │
   └── Phase 7: RTL (Right-to-Left) Layout & Typography (Arabic / Hebrew)
```

---

## Phase 0: Worldwide Countries & Units [COMPLETED]

- [x] **Universal Country Database (`lib/units/countries.ts`)**:
  - [x] Explicit profiles with localized budget tiers, currencies, and default body stats for 30+ major countries across all continents.
  - [x] Dynamic fallback for all 249 ISO 3166-1 alpha-2 countries and territories worldwide.
  - [x] Dynamic flag generation via Unicode regional indicator symbol pairs (`0x1F1A5 + charCode`).
  - [x] Dynamic country name localization via `Intl.DisplayNames(['en'], { type: 'region' })`.
  - [x] Auto-detection (`detectUserCountry`) combining device locale, timezone resolution, currency codes, and fail-safe try/catches.
- [x] **Measurement System Mapping**:
  - [x] Imperial (`lbs`, `ft/in`, `in`, `oz` scale): US, Liberia, Myanmar, US territories, and personal body metric conventions in Canada and the UK.
  - [x] Metric (`kg`, `cm`, `cm`, `g` scale): Rest of the world (Europe, Asia, Latin America, Middle East, Africa, Oceania).
- [x] **Zero-Friction Automatic Country Detection**:
  - [x] Auto-detection (`detectUserCountry`) prioritizing device timezone (e.g. `Asia/Kolkata` / `Asia/Calcutta`), UTC offset (`-330` for India), currency, and locales to guarantee 100% accurate country selection without mistakenly falling back to US when a device uses English (US).
  - [x] Onboarding does not prompt the user for their country — it is configured 100% automatically in the background. Users can override country and measurement units at any time in **Settings → Units & Region**.
- [x] **Units & Region Settings**:
  - [x] Dedicated settings screen (`app/app/(settings)/units.tsx`) enabling independent country and measurement system toggling.
  - [x] Profile header region indicator linked to units settings.
- [x] **Presentation Layer Updates**:
  - [x] Stylized Digital Twin, Physique Inspection Modal, Workout Loggers, and Meal Plan Generator dynamically adapt units.

---

## Phase 1: Multilingual UI Translation Architecture (i18n) [COMPLETED]

### Goal
Provide a lightweight, offline-first translation engine supporting major global languages with automatic system language detection and manual user override.

### Target Languages
- **English (`en`)**: Default source language.
- **Spanish (`es`)**: 500M+ native speakers (Spain, Mexico, Latin America, US).
- **Hindi (`hi`)**: 600M+ speakers across India and diaspora.
- **French (`fr`)**: France, Canada, Belgium, Switzerland, West Africa.
- **German (`de`)**: Germany, Austria, Switzerland.
- **Japanese (`ja`)**: Japan.
- **Portuguese (`pt`)**: Brazil, Portugal.

### Detailed Todos
- [x] **1.1. Core Translation Engine (`lib/i18n/`)**:
  - [x] Implement `lib/i18n/types.ts`: Define strict nested key paths and parameter interpolation types.
  - [x] Implement `lib/i18n/translations/`:
    - [x] `en.json` (Source strings for onboarding, navigation, meal plan, workouts, settings, errors).
    - [x] `es.json` (Spanish).
    - [x] `hi.json` (Hindi).
    - [x] `fr.json` (French).
    - [x] `de.json` (German).
    - [x] `ja.json` (Japanese).
    - [x] `pt.json` (Portuguese).
  - [x] Implement `lib/i18n/index.ts`:
    - [x] `t(key, params)` helper with variable replacement (`{count}`, `{name}`, etc.).
    - [x] Pluralization helper (cardinal rules via `Intl.PluralRules`).
    - [x] Safe fallback chain: `userLanguage` -> `systemLanguage` -> `"en"`.
- [x] **1.2. React Hook & Context (`lib/i18n/useTranslation.ts`)**:
  - [x] Create `useTranslation()` hook returning `{ t, language, setLanguage, isRTL }`.
  - [x] Store language preference in MMKV (`settingsRepository`).
- [x] **1.3. Settings & Onboarding Integration**:
  - [x] Add **Language** selector to `app/app/(settings)/units.tsx` or new `app/app/(settings)/language.tsx`.
  - [x] Translate onboarding flow: Welcome, Country, Sex, Birth Date, Height, Weight, Activity Level, Goals.
  - [x] Translate main tab navigation headers and labels (`Today`, `Diet`, `Workout`, `Profile`).

---

## Phase 2: Cultural Cuisines & Religious / Dietary Preferences [COMPLETED]

### Goal
Empower the meal plan generator and nutrition engine to produce realistic, culturally authentic meal plans tailored to regional cuisines and religious dietary guidelines.

### Detailed Todos
- [x] **2.1. Regional Cuisine Databases in Meal Generator (`lib/mealPlan/`)**:
  - [x] **East Asian Food Database (`EAST_ASIAN_FOOD_DATABASE`)**:
    - [x] Staples: Steamed brown/white rice, soba noodles, silken/firm tofu, edamame, salmon, mackerel, miso soup, kimchi, bok choy, seaweed/nori, boiled eggs.
  - [x] **Mediterranean Food Database (`MEDITERRANEAN_FOOD_DATABASE`)**:
    - [x] Staples: Extra virgin olive oil, lentils, chickpeas, Greek yogurt, feta, sardines, wild tuna, tomatoes, zucchini, whole grain sourdough, walnuts.
  - [x] **Latin American Food Database (`LATIN_AMERICAN_FOOD_DATABASE`)**:
    - [x] Staples: Black beans, pinto beans, corn tortillas, plantains, grilled chicken breast, lean flank steak, avocado, queso fresco, eggs.
  - [x] **Middle Eastern Food Database (`MIDDLE_EASTERN_FOOD_DATABASE`)**:
    - [x] Staples: Hummus, tahini, lentil soups (shorbat adas), mujaddara, labneh, chicken shish tawook, halloumi, cucumbers, flatbreads.
  - [x] Auto-select default food database based on selected user country, while allowing the user to select their preferred culinary style in meal plan generation.
- [x] **2.2. Religious & Cultural Dietary Filters**:
  - [x] **Halal**: Automatic strict exclusion of pork, lard, gelatin, and alcohol-derived ingredients.
  - [x] **Kosher**: Strict separation of dairy and meat in meals; automatic exclusion of pork, shellfish, and non-kosher seafood.
  - [x] **Eggetarian**: Vegetarian diet with whole eggs and egg whites permitted (very common in South Asia).
  - [x] **Jain Vegetarian**: Lacto-vegetarian with complete exclusion of root vegetables (potatoes, onions, garlic, carrots, radishes).
  - [x] **Pescatarian**: Plant-based and vegetarian foods plus fish and seafood.
- [x] **2.3. Onboarding & Meal Plan Generation UI**:
  - [x] Update `components/onboarding/steps/basics/OnboardingDietaryPreference.tsx` and `app/app/(mealPlan)/generate.tsx` to include new dietary preferences.
  - [x] Add culinary preference step/sheet to the meal planner generator.

---

## Phase 3: Global Food Database & Barcode Scanning (Open Food Facts) [COMPLETED]

### Goal
Complement the USDA FoodData Central catalog with global packaged food barcode data and international ingredient synonyms so users anywhere in the world can log food effortlessly.

### Detailed Todos
- [x] **3.1. Open Food Facts API Client (`lib/nutrition/openFoodFacts.ts`)**:
  - [x] Integrate Open Food Facts REST API (`https://world.openfoodfacts.org/api/v2/product/{barcode}.json`).
  - [x] Map Open Food Facts nutritional fields (energy-kcal, proteins, carbohydrates, fat, fiber) to internal `MacroNutrients`.
  - [x] Extract localized product names, brands, serving sizes, and product images.
  - [x] Cache scanned barcode items locally in SQLite/MMKV for instant offline re-access.
- [x] **3.2. Barcode Scanner UI (`components/nutrition/BarcodeScannerModal.tsx`)**:
  - [x] Integrate with `expo-camera` to scan EAN-13, EAN-8, UPC-A, and UPC-E barcodes.
  - [x] Display instant nutritional breakdown sheet with metric serving adjustment (`100g`, `serving`).
- [x] **3.3. Localized Food Synonym & Alias Index (`lib/nutrition/synonyms.ts`)**:
  - [x] Build a regional synonym map for food search:
    - *Aubergine* (UK/FR) ↔ *Eggplant* (US)
    - *Coriander* (UK/IN) ↔ *Cilantro* (US)
    - *Courgette* (UK/FR) ↔ *Zucchini* (US)
    - *Capsicum* (IN/AU) ↔ *Bell Pepper* (US)
    - *Paneer* (IN) ↔ *Cottage Cheese* (US)
    - *Roti / Chapati* (IN) ↔ *Flatbread / Tortilla* (US)
    - *Minced Meat* (UK/AU) ↔ *Ground Beef* (US)
    - *Rocket* (UK/AU) ↔ *Arugula* (US)
  - [x] Inject synonyms into SQLite query builder during search.

---

## Phase 4: Calendar, Clock & Temporal Localization [COMPLETED]

### Goal
Align the app's calendar views, weekly workout splits, adherence tracking, and timestamps with regional conventions.

### Detailed Todos
- [x] **4.1. First Day of the Week Calibration**:
  - [x] Country-aware first day of the week:
    - **Sunday (0)**: US, Canada, Japan, India.
    - **Monday (1)**: UK, Continental Europe, Australia, Latin America, ISO 8601 standard.
    - **Saturday (6)**: Middle East (Saudi Arabia, UAE, etc.).
  - [x] Update date calculations (`date-fns/startOfWeek`, `date-fns/eachDayOfInterval`) across calendar pickers, weekly workout logs, and diet charts.
  - [x] Add explicit override setting under **Units & Region**: "First Day of Week" (Auto / Monday / Sunday / Saturday).
- [x] **4.2. Time Formatting (12-Hour vs 24-Hour)**:
  - [x] Format workout and meal log timestamps using `Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', hourCycle })`.
  - [x] Respect 24-hour preference in Europe/Latin America and 12-hour AM/PM in US/UK/India.
- [x] **4.3. Localized Relative Timestamps**:
  - [x] Implement `formatRelativeTime(date, locale)` using `Intl.RelativeTimeFormat`.
  - [x] Displays "just now", "15 minutes ago", "yesterday", or localized equivalents ("hace 15 minutos", "hier", "vor 15 Minuten").

---

## Phase 5: Workout, Barbell & Gym Equipment Localization [COMPLETED]

### Goal
Provide native gym tooling that feels natural whether lifting in London, Tokyo, New York, Sydney, or Mumbai.

### Detailed Todos
- [x] **5.1. Barbell & Plate Presets (`lib/workout/equipment.ts`)**:
  - [x] **Standard Olympic Barbell**:
    - Metric: `20 kg` (Men's standard) / `15 kg` (Women's standard).
    - Imperial: `45 lbs` (Men's standard) / `35 lbs` (Women's standard).
  - [x] **Plate Inventory Calculator**:
    - Metric Plates: `25 kg`, `20 kg`, `15 kg`, `10 kg`, `5 kg`, `2.5 kg`, `1.25 kg`.
    - Imperial Plates: `45 lb`, `35 lb`, `25 lb`, `10 lb`, `5 lb`, `2.5 lb`.
  - [x] Plate loading visualization component showing exactly which plates to slide onto each side of the bar.
- [x] **5.2. Cardio & Endurance Localization (`lib/workout/cardio.ts`)**:
  - [x] Distance: Kilometers (`km`) for metric; Miles (`mi`) for imperial.
  - [x] Pace formatting: `min/km` vs `min/mi`.
  - [x] Elevation / Treadmill Incline: Meters (`m`) vs Feet (`ft`), incline `%`.
- [x] **5.3. Hydration & Fluid Tracking (`lib/nutrition/hydration.ts` & `components/nutrition/HydrationCard.tsx`)**:
  - [x] Milliliters (`ml`) and Liters (`L`) for metric countries.
  - [x] Fluid ounces (`fl oz`) for US/Imperial.
  - [x] Quick-log container presets (`250 ml`, `330 ml`, `500 ml`, `750 ml`, `1000 ml` vs `8 fl oz`, `16.9 fl oz`, `24 fl oz`, `32 fl oz`).
  - [x] Dashboard Hydration Card with dynamic localized progress and instant logging.

---

## Phase 6: Population-Specific Health & Physiological Guidelines [COMPLETED]

### Goal
Incorporate medically recognized, population-adjusted health standards to deliver accurate diagnostic feedback.

### Detailed Todos
- [x] **6.1. WHO Asian Population-Adjusted BMI Cutoffs (`lib/units/healthStandards.ts`)**:
  - [x] Background: The WHO and ICMR recognize that Asian populations exhibit higher percentage body fat and increased cardiovascular/diabetic risk at lower BMI levels.
  - [x] **Classification Logic**:
    ```ts
    // Standard WHO (Western)
    // Underweight: < 18.5 | Normal: 18.5 - 24.9 | Overweight: 25.0 - 29.9 | Obese: 30.0+

    // WHO Asian Classification (South Asian, East Asian, Southeast Asian)
    // Underweight: < 18.5 | Normal: 18.5 - 22.9 | Overweight: 23.0 - 24.9 | Obese: 25.0+
    ```
  - [x] Display contextual badge in Physique Inspection Modal: e.g. *"Normal (Asian Health Criteria)"* or *"Normal (WHO Standard)"*.
- [x] **6.2. Waist-to-Height & Central Adiposity Thresholds**:
  - [x] Localized waist circumference risk markers based on International Diabetes Federation (IDF) regional guidelines:
    - Europid / Western: Increased risk > 94 cm (Men), > 80 cm (Women).
    - South Asian, Chinese, Japanese: Increased risk > 90 cm (Men), > 80 cm (Women).
  - [x] Waist-to-Height Ratio (WHtR) universal indicator ("Keep waist to less than half your height").
- [x] **6.3. Climate-Aware Hydration Calculation**:
  - [x] Apply baseline fluid intake multiplier based on user's geographic climate zone (tropical/arid vs temperate/cold, 1.15x multiplier).

---

## Phase 7: RTL (Right-to-Left) Layout & Typography [COMPLETED]

### Goal
Provide full bidirectional design support for Arabic (`ar`), Hebrew (`he`), and Persian (`fa`).

### Detailed Todos
- [x] **7.1. React Native RTL Setup**:
  - [x] Configure `I18nManager.isRTL` and `I18nManager.allowRTL(true)` in `lib/i18n/rtl.ts`.
  - [x] Replaced directional layout properties with logical flexbox properties (`marginStart`, `marginEnd`, `writingDirection`).
  - [x] Native translation dictionaries for Arabic (`ar`), Hebrew (`he`), and Persian (`fa`).
- [x] **7.2. Icon & Progress Bar Inversion**:
  - [x] Mirror back navigation chevrons and forward progression arrows for RTL (`ScreenHeaderBackButton`, `HomeMealPlanCard`).
  - [x] Linear hydration progress bars and SVG circular rings inverted for right-to-left progression in RTL mode (`CircularProgress`, `HydrationCard`).
- [x] **7.3. Typography & Font Stacks**:
  - [x] Dynamic font family resolver supporting native Arabic (`Geeza Pro` / `Noto Sans Arabic`), Hebrew (`Arial Hebrew` / `Noto Sans Hebrew`), and Persian with full diacritic (tashkeel/niqqud) preservation in `lib/ui/resolveFontFamily.ts` and `components/ui/Text.tsx`.

---

## Tracking & Progress Summary

| Phase | Title | Status | Scope |
|---|---|---|---|
| **Phase 0** | Worldwide Countries & Measurement Systems | **Completed** | 249 ISO countries, Units & Region settings, Onboarding |
| **Phase 1** | Multilingual UI Translation Architecture | **Ready** | Core translation engine, Spanish, Hindi, French, German, Japanese |
| **Phase 2** | Cultural Cuisines & Religious Diets | **Ready** | East Asian, Mediterranean, Latin, Middle Eastern, Halal, Jain |
| **Phase 3** | Global Food Database & Barcode Scanning | **Ready** | Open Food Facts API, barcode scanner, food synonym map |
| **Phase 4** | Calendar, Clock & Temporal Localization | **Completed** | First day of week, 12h/24h time, relative timestamps |
| **Phase 5** | Workout & Gym Equipment Localization | **Completed** | Barbell weights (20kg vs 45lb), plate calculator, km vs mi |
| **Phase 6** | Population-Specific Health Guidelines | **Completed** | WHO Asian BMI cutoffs, waist risk markers, climate hydration |
| **Phase 7** | RTL Layout & Typography | **Completed** | Arabic & Hebrew support, layout mirroring, logical styling |
