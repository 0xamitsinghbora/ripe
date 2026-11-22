export type SupportedLanguage =
  | "en"
  | "es"
  | "hi"
  | "fr"
  | "de"
  | "ja"
  | "pt"
  | "ar"
  | "he"
  | "fa";

export type LanguagePreference = SupportedLanguage | "system";

export type LanguageMeta = {
  code: SupportedLanguage;
  name: string;
  nativeName: string;
  flag: string;
  isRTL: boolean;
};

export const SUPPORTED_LANGUAGES: Record<SupportedLanguage, LanguageMeta> = {
  en: {
    code: "en",
    name: "English",
    nativeName: "English",
    flag: "🇺🇸",
    isRTL: false,
  },
  es: {
    code: "es",
    name: "Spanish",
    nativeName: "Español",
    flag: "🇪🇸",
    isRTL: false,
  },
  hi: {
    code: "hi",
    name: "Hindi",
    nativeName: "हिन्दी",
    flag: "🇮🇳",
    isRTL: false,
  },
  fr: {
    code: "fr",
    name: "French",
    nativeName: "Français",
    flag: "🇫🇷",
    isRTL: false,
  },
  de: {
    code: "de",
    name: "German",
    nativeName: "Deutsch",
    flag: "🇩🇪",
    isRTL: false,
  },
  ja: {
    code: "ja",
    name: "Japanese",
    nativeName: "日本語",
    flag: "🇯🇵",
    isRTL: false,
  },
  pt: {
    code: "pt",
    name: "Portuguese",
    nativeName: "Português",
    flag: "🇧🇷",
    isRTL: false,
  },
  ar: {
    code: "ar",
    name: "Arabic",
    nativeName: "العربية",
    flag: "🇸🇦",
    isRTL: true,
  },
  he: {
    code: "he",
    name: "Hebrew",
    nativeName: "עברית",
    flag: "🇮🇱",
    isRTL: true,
  },
  fa: {
    code: "fa",
    name: "Persian",
    nativeName: "فارسی",
    flag: "🇮🇷",
    isRTL: true,
  },
};

export type InterpolationParams = {
  count?: number;
  [key: string]: string | number | undefined;
};

type Primitive = string | number | boolean | null | undefined;

export type NestedKeyOf<T> = T extends Primitive
  ? never
  : {
      [K in Extract<keyof T, string>]: T[K] extends Primitive
        ? K
        : T[K] extends Record<string, unknown>
        ? `${K}.${NestedKeyOf<T[K]>}` | K
        : K;
    }[Extract<keyof T, string>];

export type TranslationDictionary = {
  common: {
    next: string;
    back: string;
    continue: string;
    skip: string;
    cancel: string;
    save: string;
    done: string;
    edit: string;
    delete: string;
    reset: string;
    search: string;
    searchPlaceholder: string;
    loading: string;
    error: string;
    confirm: string;
    close: string;
    yearsOld: string;
  };
  tabs: {
    today: string;
    home: string;
    diet: string;
    workout: string;
    profile: string;
  };
  onboarding: {
    quickSetup: string;
    getStarted: string;
    continue: string;
    country: {
      title: string;
      description: string;
      searchPlaceholder: string;
      currentRegion: string;
      popularCountries: string;
      allCountries: string;
      noCountriesFound: string;
    };
    sex: {
      title: string;
      male: string;
      female: string;
    };
    birthDate: {
      title: string;
    };
    height: {
      title: string;
      centimeters: string;
      feetInches: string;
      cm: string;
      ft: string;
      in: string;
    };
    weight: {
      title: string;
      kilograms: string;
      pounds: string;
      kg: string;
      lbs: string;
    };
    activityLevel: {
      title: string;
      sedentary: string;
      sedentaryDesc: string;
      lightlyActive: string;
      lightlyActiveDesc: string;
      moderatelyActive: string;
      moderatelyActiveDesc: string;
      veryActive: string;
      veryActiveDesc: string;
    };
    goals: {
      title: string;
      lose: string;
      loseDesc: string;
      maintain: string;
      maintainDesc: string;
      gain: string;
      gainDesc: string;
    };
  };
  settings: {
    title: string;
    language: string;
    languageSubtitle: string;
    systemDefault: string;
    systemDefaultWithLang: string;
    unitsAndRegion: string;
    scaleUnit: string;
    appearance: string;
    adjustMacros: string;
    workoutRoutine: string;
    physique: string;
    mealPlanDiet: string;
    resetData: string;
    resetDataTitle: string;
    resetDataDescription: string;
    metricOption: string;
    imperialOption: string;
    measurementSystem: string;
  };
  profile: {
    title: string;
    sex: string;
    age: string;
    height: string;
    weight: string;
    region: string;
    activityLevel: string;
    goal: string;
    workoutLevel: string;
    diet: string;
    waist: string;
    male: string;
    female: string;
    fatLoss: string;
    maintenance: string;
    muscleGain: string;
  };
  workout: {
    title: string;
    activity: string;
    exercises: string;
    workoutSettings: string;
    score: string;
    bodyweight: string;
    startWorkout: string;
    logExercise: string;
    history: string;
    noWorkouts: string;
  };
  diet: {
    title: string;
    mealPlan: string;
    generateMealPlan: string;
    loggedMeals: string;
    noMeals: string;
    calories: string;
    protein: string;
    carbs: string;
    fat: string;
    streak: string;
  };
  errors: {
    generic: string;
    network: string;
    notFound: string;
    saveFailed: string;
  };
};

export type TranslationKey =
  | NestedKeyOf<TranslationDictionary>
  | (string & {});

export type TranslateFn = (
  key: TranslationKey,
  params?: InterpolationParams,
  fallback?: string
) => string;

export type TranslationContextValue = {
  t: TranslateFn;
  language: SupportedLanguage;
  preference: LanguagePreference;
  setLanguage: (lang: LanguagePreference) => void;
  isRTL: boolean;
  systemLanguage: SupportedLanguage;
  supportedLanguages: LanguageMeta[];
};
