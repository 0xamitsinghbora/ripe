import { CheckIcon } from "lucide-react-native";

import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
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
import { useTheme } from "@/context/ThemeContext";
import { haptic } from "@/lib/ui/haptics";

type ThemePreference = "system" | "light" | "dark";

const OPTIONS: { value: ThemePreference; label: string; description: string }[] =
  [
    { value: "system", label: "System", description: "Follow device setting" },
    { value: "light", label: "Light", description: "Always light" },
    { value: "dark", label: "Dark", description: "Always dark" },
  ];

export default function ThemeScreen() {
  const { scrollY, onScroll } = useScrollY();
  const { color } = useColors();
  const { preference, setPreference } = useTheme();

  return (
    <ScreenMain edges={[]}>
      <ScreenHeader scrollY={scrollY}>
        <ScreenHeaderBackButton />
        <ScreenHeaderTitle revealOnScroll title="Appearance" />
      </ScreenHeader>

      <ScreenMainScrollView
        scrollViewProps={{ onScroll }}
        safeAreaProps={{ edges: ["left", "right"] }}
      >
        <ScreenMainTitle
          title="Appearance"
          description="Choose how the app looks. System uses your device's light or dark setting."
        />

        <ListSection>
          {OPTIONS.map((option) => (
            <ListRow
              key={`theme-${option.value}`}
              title={option.label}
              subtitle={option.description}
              trailing={option.value === preference ? <CheckIcon size={20} strokeWidth={2.25} color={color("text")} /> : undefined}
              onPress={() => {
                if (option.value !== preference) haptic.selection();
                setPreference(option.value);
              }}
              chevron={false}
            />
          ))}
        </ListSection>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}
