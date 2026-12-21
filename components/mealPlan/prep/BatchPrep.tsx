import { startOfWeek } from "date-fns";
import { StyleSheet, View } from "react-native";
import { RecipeTips } from "@/components/mealPlan/recipe/RecipeSteps";
import TickCircle from "@/components/mealPlan/TickCircle";
import { ProUpgradeBanner } from "@/components/pricing/ProUpgradeBanner";
import Button from "@/components/ui/Button";
import ErrorBanner from "@/components/ui/ErrorBanner";
import PressableRow from "@/components/ui/PressableRow";
import Skeleton from "@/components/ui/Skeleton";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { dayKey } from "@/lib/mealPlan/planDay";
import type usePrepTicks from "@/lib/mealPlan/usePrepTicks";
import { formatPrepMinutes, prepStepTime } from "@/lib/mealPlan/prepTime";
import type useBatchPrep from "@/lib/mealPlan/useBatchPrep";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { BatchPrepTimeline } from "@/shared/api";

type Props = { batch: ReturnType<typeof useBatchPrep>; ticks: ReturnType<typeof usePrepTicks> };

/** One session that gets the week's main dishes ready, minute by minute. */
export default function BatchPrep({ batch, ticks }: Props) {
  const { timeline, isLoading, error, build } = batch;
  const plan = () => void build();
  return (
    <View style={styles.section}>
      <Text variant="overline" tone="textSecondary" accessibilityRole="header" style={styles.heading}>
        Sunday prep
      </Text>
      {isLoading ? (
        <Surface style={styles.card} accessible accessibilityRole="progressbar" accessibilityLabel="Planning your Sunday prep">
          <Skeleton style={{ height: 26, width: "46%" }} />
          <Skeleton style={{ height: 16, width: "84%" }} />
          <Skeleton style={{ height: 16, width: "72%" }} />
          <Skeleton style={{ height: 16, width: "80%" }} />
        </Surface>
      ) : timeline ? (
        <>
          <Surface style={styles.card}>
            <View>
              <Text variant="subhead" weight="500" tone="textSecondary">
                Total
              </Text>
              <Text variant="title1" weight="800" numeric>
                {formatPrepMinutes(timeline.totalMinutes)}
              </Text>
            </View>
            <Text variant="subhead" weight="500" tone="textSecondary">
              {timeline.summary}
            </Text>
          </Surface>
          <Surface padding="none">
            <Timeline timeline={timeline} batchKey={batch.key} ticks={ticks} />
          </Surface>
          <Button variant="text" size="sm" onPress={plan}>
            Plan it again
          </Button>
        </>
      ) : error ? null : (
        <Surface style={styles.card}>
          <View style={styles.pitch}>
            <Text weight="600">Cook the main dishes in one go</Text>
            <Text variant="subhead" weight="500" tone="textSecondary">
              One session of about an hour and a half, with the order to do things in.
            </Text>
          </View>
          <Button onPress={plan}>Plan my Sunday prep</Button>
        </Surface>
      )}
      {error?.needsPro ? <ProUpgradeBanner message={error.message} feature="batch_prep" reason="pro" /> : null}
      {error && !error.needsPro ? <ErrorBanner message={error.message} actionLabel="Try again" onAction={plan} /> : null}
      {timeline && !isLoading ? <RecipeTips title="Keeping it fresh" tips={timeline.storageTips} /> : null}
    </View>
  );
}

function Timeline({ timeline, batchKey, ticks }: { timeline: BatchPrepTimeline; batchKey: string; ticks: Props["ticks"] }) {
  const { color } = useColors();
  // Each week starts with a clean list (Monday–Sunday, matching the meal plan).
  const week = dayKey(startOfWeek(new Date(), { weekStartsOn: 1 }));
  const steps = timeline.steps.map((step, index) => {
    const key = `batch:${week}:${batchKey}:${index}`;
    return { step, key, isDone: ticks.isDone(key) };
  });
  const next = steps.findIndex((item) => !item.isDone);
  return steps.map(({ step, key, isDone }, index) => (
    <PressableRow
      key={key}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: isDone }}
      onPress={() => {
        ticks.toggle(key);
      }}
      style={styles.step}
    >
      <View style={styles.rail}>
        <View style={[styles.line, styles.lineTop, { backgroundColor: index === 0 ? "transparent" : color("track") }]} />
        <TickCircle state={isDone ? "done" : index === next ? "next" : "open"} />
        <View style={[styles.line, styles.lineBottom, { backgroundColor: index === steps.length - 1 ? "transparent" : color("track") }]} />
      </View>
      <View style={styles.text}>
        <Text variant="caption" weight="500" tone="textSecondary" numeric>
          {[prepStepTime(step), step.station].filter(Boolean).join(" · ")}
        </Text>
        <Text weight="600" tone={isDone ? "textSecondary" : "text"}>
          {step.title}
        </Text>
        {isDone ? null : (
          <Text variant="subhead" weight="500" tone="textSecondary">
            {step.detail}
          </Text>
        )}
      </View>
    </PressableRow>
  ));
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
  heading: { paddingHorizontal: space.xs },
  card: { gap: space.md },
  pitch: { gap: space.xs },
  step: { flexDirection: "row", gap: space.md, paddingHorizontal: space.lg },
  rail: { width: 22, alignItems: "center" },
  line: { width: 2 },
  // Lines the circle up with the first line of the step.
  lineTop: { height: 14 },
  lineBottom: { flex: 1 },
  text: { flex: 1, minWidth: 0, gap: 2, paddingVertical: space.md },
});
