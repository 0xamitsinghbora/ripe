import { CheckIcon } from "lucide-react-native";

import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import { Toast } from "@/components/ui/Toast";
import {
  ScreenHeader,
  ScreenHeaderBackButton,
  ScreenHeaderTitle,
} from "@/components/ui/screen/ScreenHeader";
import {
  ScreenMain,
  ScreenMainScrollView,
  ScreenMainTitle,
} from "@/components/ui/screen/ScreenMain";
import useScrollY from "@/lib/hooks/reanimated/useScrollY";
import useColors from "@/lib/ui/useColors";
import {
  useTranslation,
  SUPPORTED_LANGUAGES,
  type LanguagePreference,
} from "@/lib/i18n";

export default function LanguageScreen() {
  const { scrollY, onScroll } = useScrollY();
  const { color } = useColors();
  const {
    t,
    preference,
    setLanguage,
    systemLanguage,
    supportedLanguages,
  } = useTranslation();

  const handleSelect = (value: LanguagePreference, displayName: string) => {
    setLanguage(value);
    Toast.show({
      text: displayName,
      variant: "success",
    });
  };

  const detectedMeta = SUPPORTED_LANGUAGES[systemLanguage] ?? SUPPORTED_LANGUAGES.en;

  return (
    <ScreenMain edges={[]}>
      <ScreenHeader scrollY={scrollY}>
        <ScreenHeaderBackButton />
        <ScreenHeaderTitle revealOnScroll title={t("settings.language")} />
      </ScreenHeader>

      <ScreenMainScrollView
        scrollViewProps={{ onScroll }}
        safeAreaProps={{ edges: ["left", "right"] }}
      >
        <ScreenMainTitle
          title={t("settings.language")}
          description={t("settings.languageSubtitle")}
        />

        <ListSection>
          <ListRow
            title={t("settings.systemDefault")}
            subtitle={`${detectedMeta.flag} ${detectedMeta.nativeName} (${detectedMeta.name})`}
            trailing={preference === "system" ? <CheckIcon size={20} strokeWidth={2.25} color={color("text")} /> : undefined}
            chevron={false}
            onPress={() => {
              handleSelect("system", t("settings.systemDefault"));
            }}
          />
          {supportedLanguages.map((lang) => (
            <ListRow
              key={`lang-${lang.code}`}
              title={`${lang.flag}  ${lang.nativeName}`}
              subtitle={lang.name}
              trailing={preference === lang.code ? <CheckIcon size={20} strokeWidth={2.25} color={color("text")} /> : undefined}
              chevron={false}
              onPress={() => {
                handleSelect(lang.code, lang.nativeName);
              }}
            />
          ))}
        </ListSection>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}
