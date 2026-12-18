import SingleSelectSection, { type SingleSelectOption } from "@/components/settings/SingleSelectSection";
import {
  ScreenMain,
  ScreenMainScrollView,
  ScreenMainTitle,
} from "@/components/ui/screen/ScreenMain";
import { useTheme } from "@/context/ThemeContext";

type ThemePreference = "system" | "light" | "dark";

const OPTIONS: SingleSelectOption<ThemePreference>[] = [
  { id: "system", title: "System", subtitle: "Follow device setting" },
  { id: "light", title: "Light", subtitle: "Always light" },
  { id: "dark", title: "Dark", subtitle: "Always dark" },
];

export default function ThemeScreen() {
  const { preference, setPreference } = useTheme();

  return (
    <ScreenMain edges={[]}>
      <ScreenMainScrollView
        safeAreaProps={{ edges: ["left", "right", "bottom"] }}
      >
        <ScreenMainTitle
          description="Choose how the app looks. System uses your device's light or dark setting."
        />

        <SingleSelectSection
          title="Theme"
          options={OPTIONS}
          selected={preference}
          onSelect={setPreference}
        />
      </ScreenMainScrollView>
    </ScreenMain>
  );
}
