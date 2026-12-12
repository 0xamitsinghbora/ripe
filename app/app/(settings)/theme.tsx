import { CheckIcon } from "lucide-react-native";

import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import {
  ScreenMain,
  ScreenMainScrollView,
  ScreenMainTitle,
} from "@/components/ui/screen/ScreenMain";
import useColors from "@/lib/ui/useColors";
import { useTheme } from "@/context/ThemeContext";
import { haptic } from "@/lib/ui/haptics";
import { useTranslation } from "@/lib/i18n";

type ThemePreference = "system" | "light" | "dark";

const OPTIONS: ThemePreference[] = ["system", "light", "dark"];

export default function ThemeScreen() {
  const { color } = useColors();
  const { preference, setPreference } = useTheme();
  const { t } = useTranslation();

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView
        safeAreaProps={{ edges: ["left", "right", "bottom"] }}
      >
        <ScreenMainTitle
          description={t("theme.description")}
        />

        <ListSection>
          {OPTIONS.map((option) => (
            <ListRow
              key={`theme-${option}`}
              title={t(`theme.${option}`)}
              subtitle={t(`theme.${option}Desc`)}
              trailing={option === preference ? <CheckIcon size={20} strokeWidth={2.25} color={color("accent")} /> : undefined}
              onPress={() => {
                if (option !== preference) haptic.selection();
                setPreference(option);
              }}
              chevron={false}
            />
          ))}
        </ListSection>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}
