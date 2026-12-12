import { CheckIcon, GlobeIcon } from "lucide-react-native";

import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import { Toast } from "@/components/ui/Toast";
import {
  ScreenMain,
  ScreenMainScrollView,
  ScreenMainTitle,
} from "@/components/ui/screen/ScreenMain";
import { haptic } from "@/lib/ui/haptics";
import useColors from "@/lib/ui/useColors";
import {
  useTranslation,
  SUPPORTED_LANGUAGES,
  type LanguagePreference,
} from "@/lib/i18n";

export default function LanguageScreen() {
  const { color } = useColors();
  const {
    t,
    preference,
    setLanguage,
    systemLanguage,
    supportedLanguages,
  } = useTranslation();

  const handleSelect = (value: LanguagePreference, displayName: string) => {
    if (value !== preference) haptic.selection();
    setLanguage(value);
    Toast.show({
      text: displayName,
      variant: "success",
    });
  };

  const detectedMeta = SUPPORTED_LANGUAGES[systemLanguage];

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView
        safeAreaProps={{ edges: ["left", "right", "bottom"] }}
      >
        <ScreenMainTitle
          description={t("settings.languageSubtitle")}
        />

        <ListSection>
          <ListRow
            icon={GlobeIcon}
            title={t("settings.systemDefault")}
            subtitle={`${detectedMeta.nativeName} (${detectedMeta.name})`}
            trailing={preference === "system" ? <CheckIcon size={20} strokeWidth={2.25} color={color("accent")} /> : undefined}
            chevron={false}
            onPress={() => {
              handleSelect("system", t("settings.systemDefault"));
            }}
          />
          {supportedLanguages.map((lang) => (
            <ListRow
              key={`lang-${lang.code}`}
              title={lang.nativeName}
              subtitle={lang.name}
              trailing={preference === lang.code ? <CheckIcon size={20} strokeWidth={2.25} color={color("accent")} /> : undefined}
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
