import {
  SUPPORTED_LANGUAGES,
  TRANSLATIONS,
  type SupportedLanguage,
} from "../lib/i18n";
import {
  isRTLLanguage,
  getRTLFlexDirection,
  getRTLTransform,
  getRTLTextAlign,
  toLogicalMargins,
} from "../lib/i18n/rtl";
import resolveFontFamily from "../lib/ui/resolveFontFamily";

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

console.log("=== Testing RTL Languages Registration ===");

// 1. Check supported languages
assert(SUPPORTED_LANGUAGES.ar.isRTL === true, "Arabic is RTL");
assert(SUPPORTED_LANGUAGES.he.isRTL === true, "Hebrew is RTL");
assert(SUPPORTED_LANGUAGES.fa.isRTL === true, "Persian is RTL");
assert(SUPPORTED_LANGUAGES.en.isRTL === false, "English is LTR");

assert(isRTLLanguage("ar"), "isRTLLanguage('ar') is true");
assert(isRTLLanguage("ar-SA"), "isRTLLanguage('ar-SA') is true");
assert(isRTLLanguage("he"), "isRTLLanguage('he') is true");
assert(isRTLLanguage("he-IL"), "isRTLLanguage('he-IL') is true");
assert(isRTLLanguage("fa"), "isRTLLanguage('fa') is true");
assert(!isRTLLanguage("en"), "isRTLLanguage('en') is false");
assert(!isRTLLanguage("es"), "isRTLLanguage('es') is false");

// 2. Translation coverage for RTL languages
const rtlLanguages: SupportedLanguage[] = ["ar", "he", "fa"];
for (const lang of rtlLanguages) {
  const dict = TRANSLATIONS[lang];
  assert(!!dict, `Dictionary for ${lang} must exist`);
  assert(!!dict.common?.next, `${lang} common.next must exist`);
  assert(!!dict.tabs?.home, `${lang} tabs.home must exist`);
  assert(!!dict.settings?.language, `${lang} settings.language must exist`);
  assert(!!dict.workout?.title, `${lang} workout.title must exist`);
  assert(!!dict.diet?.title, `${lang} diet.title must exist`);
}

console.log("=== Testing Bidirectional Layout Helpers ===");

// 3. Flex direction
assert(getRTLFlexDirection(false) === "row", "LTR row is row");
assert(getRTLFlexDirection(true) === "row-reverse", "RTL row is row-reverse");

// 4. Transform mirroring
assert(getRTLTransform(false) === undefined, "LTR has no scaleX transform");
const rtlTransform = getRTLTransform(true);
assert(rtlTransform?.transform[0].scaleX === -1, "RTL mirrors via scaleX: -1");

// 5. Text alignment
assert(getRTLTextAlign(false) === "left", "LTR aligns left");
assert(getRTLTextAlign(true) === "right", "RTL aligns right");

// 6. Logical margins
const margins = toLogicalMargins({ marginLeft: 16, marginRight: 8 });
assert(margins.marginStart === 16, "marginStart is 16");
assert(margins.marginEnd === 8, "marginEnd is 8");

console.log("=== Testing Font Resolution for Arabic, Hebrew & Persian ===");

// 7. RTL font resolution
const arFont = resolveFontFamily({ weight: "700", isRTL: true, language: "ar" });
assert(typeof arFont === "string" && arFont.length > 0, "Arabic font resolved");

const heFont = resolveFontFamily({ weight: "400", isRTL: true, language: "he" });
assert(typeof heFont === "string" && heFont.length > 0, "Hebrew font resolved");

const enFont = resolveFontFamily({ weight: "600", isRTL: false });
assert(enFont === "Inter_600SemiBold", "English maps to Inter_600SemiBold");

console.log("All RTL layout, typography, and dictionary tests passed successfully!");
