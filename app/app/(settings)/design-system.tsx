import { useState } from "react";
import { StyleSheet, Switch, View } from "react-native";
import {
  BellIcon,
  CheckIcon,
  FlameIcon,
  GlobeIcon,
  PaletteIcon,
  SearchIcon,
  Trash2Icon,
  UtensilsIcon,
} from "lucide-react-native";

import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import Icon from "@/components/ui/Icon";
import LineChart, { type ChartDatum } from "@/components/ui/LineChart";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import MacroBar from "@/components/ui/MacroBar";
import PressableScale from "@/components/ui/PressableScale";
import ProgressRing from "@/components/ui/ProgressRing";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Skeleton from "@/components/ui/Skeleton";
import Stat from "@/components/ui/Stat";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { Toast } from "@/components/ui/Toast";
import {
  ScreenHeader,
  ScreenHeaderBackButton,
  ScreenHeaderTitle,
} from "@/components/ui/screen/ScreenHeader";
import {
  ScreenMain,
  ScreenMainScrollView,
} from "@/components/ui/screen/ScreenMain";
import useScrollY from "@/lib/hooks/reanimated/useScrollY";
import type { ColorName } from "@/lib/ui/getColor";
import { radius, space, typeScale, type TypeVariant } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { useTheme } from "@/context/ThemeContext";

/**
 * Hidden dev screen: every token and primitive in one place, used to check the
 * design system in light and dark. Open with `ripe://app/design-system`.
 */

/** 30 days of fake bodyweight with a few unlogged days. */
const SAMPLE_SERIES: ChartDatum[] = Array.from({ length: 30 }, (_, i) => {
  const day = new Date(2026, 9, 24 + i);
  const label = day.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  const value =
    i % 4 === 2
      ? null
      : Math.round((78.4 - i * 0.06 + Math.sin(i / 2.2) * 0.5) * 10) / 10;
  return { label, value };
});

const SWATCHES: ColorName[] = [
  "bg",
  "surface",
  "fill",
  "border",
  "text",
  "textSecondary",
  "textTertiary",
  "accent",
  "protein",
  "carbs",
  "fat",
  "success",
  "warning",
  "danger",
  "info",
];

export default function DesignSystemScreen() {
  const { scrollY, onScroll } = useScrollY();
  const { color } = useColors();
  const { preference, setPreference } = useTheme();
  const [segment, setSegment] = useState("Day");
  const [toggle, setToggle] = useState(true);

  return (
    <ScreenMain edges={[]}>
      <ScreenHeader scrollY={scrollY}>
        <ScreenHeaderBackButton />
        <ScreenHeaderTitle title="Design system" />
      </ScreenHeader>

      <ScreenMainScrollView
        scrollViewProps={{ onScroll }}
        safeAreaProps={{ edges: ["left", "right", "bottom"] }}
      >
        <View style={styles.page}>
          <SegmentedControl
            options={["system", "light", "dark"]}
            selectedOption={preference}
            onChange={(o) => {
              setPreference(o as typeof preference);
            }}
          />

          {/* Hero composition — the Cal AI home card */}
          <Surface style={styles.hero}>
            <Stat value={1448} label="Calories left" size="display" />
            <ProgressRing progress={0.62} size={104} strokeWidth={9}>
              <Icon icon={FlameIcon} />
            </ProgressRing>
          </Surface>

          <View style={styles.macroRow}>
            {(
              [
                ["protein", "Protein left", 92, 0.4],
                ["carbs", "Carbs left", 164, 0.55],
                ["fat", "Fat left", 38, 0.7],
              ] as const
            ).map(([tone, label, grams, p]) => (
              <Surface key={tone} padding="md" style={styles.macroCard}>
                <Stat value={grams} unit="g" label={label} size="headline" />
                <ProgressRing
                  progress={p}
                  size={64}
                  strokeWidth={6}
                  color={color(tone)}
                />
              </Surface>
            ))}
          </View>

          <Section title="Type scale">
            <Surface style={styles.stack}>
              {(Object.keys(typeScale) as TypeVariant[]).map((v) => (
                <Text key={v} variant={v} numberOfLines={1}>
                  {v} · {typeScale[v].fontSize}
                </Text>
              ))}
            </Surface>
          </Section>

          <Section title="Color">
            <View style={styles.swatches}>
              {SWATCHES.map((name) => (
                <View key={name} style={styles.swatch}>
                  <View
                    style={[
                      styles.chip,
                      {
                        backgroundColor: color(name),
                        borderColor: color("border"),
                      },
                    ]}
                  />
                  <Text
                    variant="caption"
                    tone="textSecondary"
                    numberOfLines={1}
                  >
                    {name}
                  </Text>
                </View>
              ))}
            </View>
          </Section>

          <Section title="Buttons">
            <View style={styles.stack}>
              <Button>Log meal</Button>
              <Button variant="secondary">Fix results</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="destructive">Delete</Button>
              <View style={styles.row}>
                <Button size="sm" style={styles.flex}>
                  Done
                </Button>
                <Button size="sm" variant="secondary" style={styles.flex}>
                  Cancel
                </Button>
              </View>
            </View>
          </Section>

          <Section title="Segmented control">
            <SegmentedControl
              options={["Day", "Week", "Month"]}
              selectedOption={segment}
              onChange={setSegment}
            />
          </Section>

          <Section title="Progress">
            <Surface style={styles.stack}>
              <MacroBar
                label="Protein"
                value={92}
                target={140}
                color={color("protein")}
              />
              <MacroBar
                label="Carbs"
                value={210}
                target={230}
                color={color("carbs")}
              />
              <MacroBar
                label="Sodium"
                value={2600}
                target={2300}
                unit="mg"
                status
              />
            </Surface>
          </Section>

          <Section title="Toast">
            <View style={styles.row}>
              <Button
                variant="secondary"
                style={styles.flex}
                onPress={() => {
                  Toast.show({ text: "Workout discarded" });
                }}
              >
                Default
              </Button>
              <Button
                variant="secondary"
                style={styles.flex}
                onPress={() => {
                  Toast.show({
                    text: "Meal logged to today",
                    variant: "success",
                  });
                }}
              >
                Success
              </Button>
              <Button
                variant="secondary"
                style={styles.flex}
                onPress={() => {
                  Toast.show({
                    text: "Couldn't log this meal. Try again.",
                    variant: "error",
                  });
                }}
              >
                Error
              </Button>
            </View>
          </Section>

          <Section title="Line chart">
            <Surface style={styles.stack}>
              <Stat value="76.9" unit="kg" label="Bodyweight · last 30 days" />
              <LineChart data={SAMPLE_SERIES} height={200} unit="kg" />
            </Surface>
            <Surface style={styles.stack}>
              <LineChart
                data={SAMPLE_SERIES.slice(0, 10)}
                height={140}
                tone="protein"
                unit="g"
              />
            </Surface>
          </Section>

          <ListSection
            title="Grouped list"
            footer="Rows are 52dp minimum, hairlines inset to text."
          >
            <ListRow
              icon={PaletteIcon}
              title="Appearance"
              value="System"
              onPress={() => undefined}
            />
            <ListRow
              icon={GlobeIcon}
              title="Language"
              value="English"
              onPress={() => undefined}
            />
            <ListRow
              icon={BellIcon}
              title="Reminders"
              subtitle="Breakfast, lunch, dinner"
              trailing={<Switch value={toggle} onValueChange={setToggle} />}
            />
            <ListRow
              title="Selected option"
              trailing={<CheckIcon size={20} color={color("text")} />}
            />
            <ListRow
              icon={Trash2Icon}
              title="Delete account"
              destructive
              onPress={() => undefined}
            />
          </ListSection>

          <Section title="Pressable tile">
            <View style={styles.row}>
              {[
                [UtensilsIcon, "Food database"],
                [SearchIcon, "Search"],
              ].map(([I, label]) => (
                <PressableScale
                  key={label as string}
                  feedback="light"
                  style={styles.flex}
                >
                  <Surface style={styles.tile}>
                    <Icon icon={I as typeof UtensilsIcon} size="lg" />
                    <Text variant="subhead">{label as string}</Text>
                  </Surface>
                </PressableScale>
              ))}
            </View>
          </Section>

          <Section title="Skeleton">
            <Surface style={styles.stack}>
              <Skeleton style={{ height: 20, width: "60%" }} />
              <Skeleton style={{ height: 14, width: "90%" }} />
              <Skeleton style={{ height: 14, width: "75%" }} />
            </Surface>
          </Section>

          <Surface padding="none">
            <EmptyState
              icon={UtensilsIcon}
              title="No meals yet"
              message="Tap + to log your first meal of the day."
              actionLabel="Scan a meal"
              onAction={() => undefined}
            />
          </Surface>
        </View>
      </ScreenMainScrollView>
    </ScreenMain>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      <Text variant="subhead" tone="textSecondary" style={styles.sectionTitle}>
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    paddingHorizontal: space.lg,
    paddingBottom: space["3xl"],
    gap: space.xl,
  },
  hero: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  macroRow: {
    flexDirection: "row",
    gap: space.sm,
  },
  macroCard: {
    flex: 1,
    gap: space.md,
    alignItems: "flex-start",
  },
  section: {
    gap: space.sm,
  },
  sectionTitle: {
    paddingHorizontal: space.xs,
  },
  stack: {
    gap: space.md,
  },
  row: {
    flexDirection: "row",
    gap: space.sm,
  },
  flex: {
    flex: 1,
  },
  swatches: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.md,
  },
  swatch: {
    width: 72,
    gap: space.xs,
  },
  chip: {
    height: 44,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tile: {
    gap: space.sm,
    alignItems: "flex-start",
  },
});
