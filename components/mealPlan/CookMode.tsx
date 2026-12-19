import { useKeepAwake } from "expo-keep-awake";
import { LightbulbIcon, ListIcon } from "lucide-react-native";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import FullScreenModal from "@/components/ui/FullScreenModal";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import ModalHeader from "@/components/ui/ModalHeader";
import ModalSheet from "@/components/ui/ModalSheet";
import RoundButton from "@/components/ui/RoundButton";
import Text from "@/components/ui/Text";
import { parseStepTimer } from "@/lib/mealPlan/stepTimer";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import CookTimerCard from "./CookTimerCard";

type Props = {
  visible: boolean;
  steps: string[];
  tips: string[];
  /** What the last step's button does: "Done cooking", or "Done" when the meal is logged already. */
  doneLabel: string;
  onDone: () => void;
  onClose: () => void;
};

/** FD-10: one step at a time in letters big enough to read from the stove. */
export default function CookMode({ visible, onClose, ...rest }: Props) {
  return (
    <FullScreenModal modalVisible={visible} setModalVisible={onClose}>
      <Cooking {...rest} onClose={onClose} />
    </FullScreenModal>
  );
}

function Cooking({ steps, tips, doneLabel, onDone, onClose }: Omit<Props, "visible">) {
  // Wet hands can't wake a sleeping screen.
  useKeepAwake();
  const { color } = useColors();
  const [index, setIndex] = useState(0);
  const [isListOpen, setIsListOpen] = useState(false);
  const step = steps[index];
  const time = parseStepTimer(step);
  const tip = tips.at(index);
  const isLast = index === steps.length - 1;

  return (
    <View style={styles.screen}>
      <ModalHeader
        title={`Step ${index + 1} of ${steps.length}`}
        onClose={onClose}
        right={
          <RoundButton
            icon={ListIcon}
            label="All steps"
            onPress={() => {
              setIsListOpen(true);
            }}
          />
        }
      />
      <View style={styles.bars} importantForAccessibility="no-hide-descendants">
        {steps.map((_, i) => (
          <View key={i} style={[styles.bar, { backgroundColor: color(i <= index ? "accent" : "track") }]} />
        ))}
      </View>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text variant="title1" weight="700" accessibilityLiveRegion="polite" style={styles.step}>
          {time ? (
            <>
              {step.slice(0, time.start)}
              <Text variant="title1" weight="700" style={styles.time}>
                {step.slice(time.start, time.end)}
              </Text>
              {step.slice(time.end)}
            </>
          ) : (
            step
          )}
        </Text>
        {/* All of them stay mounted, so a timer keeps running while you read ahead. */}
        {steps.map((text, i) => {
          const seconds = parseStepTimer(text)?.seconds;
          return seconds ? <CookTimerCard key={i} seconds={seconds} stepNumber={i + 1} isCurrent={i === index} /> : null;
        })}
        {tip ? (
          <View style={styles.tip}>
            <LightbulbIcon size={16} strokeWidth={2} color={color("textSecondary")} style={styles.tipIcon} />
            <Text variant="subhead" weight="500" tone="textSecondary" style={styles.grow}>
              {tip}
            </Text>
          </View>
        ) : null}
      </ScrollView>
      <View style={styles.footer}>
        {index > 0 ? (
          <Button
            size="lg"
            variant="secondary"
            style={styles.back}
            onPress={() => {
              setIndex(index - 1);
            }}
          >
            Back
          </Button>
        ) : null}
        <Button
          size="lg"
          style={styles.next}
          onPress={() => {
            if (isLast) onDone();
            else setIndex(index + 1);
          }}
        >
          {isLast ? doneLabel : "Next step"}
        </Button>
      </View>
      <ModalSheet
        visible={isListOpen}
        onClose={() => {
          setIsListOpen(false);
        }}
      >
        <Text variant="title2" weight="800" accessibilityRole="header">
          All steps
        </Text>
        <ScrollView style={styles.list} contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
          <ListSection>
            {steps.map((text, i) => (
              <ListRow
                key={i}
                title={`Step ${i + 1}`}
                subtitle={text}
                chevron={false}
                onPress={() => {
                  setIndex(i);
                  setIsListOpen(false);
                }}
              />
            ))}
          </ListSection>
        </ScrollView>
      </ModalSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bars: { flexDirection: "row", gap: space.xs, paddingTop: space.md },
  bar: { flex: 1, height: 4, borderRadius: radius.full },
  // Out to the screen edges, so the timer card's shadow isn't cut.
  scroll: { marginHorizontal: -space.lg },
  content: { paddingHorizontal: space.lg, paddingTop: space["2xl"], paddingBottom: space["2xl"], gap: space["2xl"] },
  step: { lineHeight: 38 },
  time: { lineHeight: 38, textDecorationLine: "underline" },
  tip: { flexDirection: "row", gap: space.sm },
  tipIcon: { marginTop: 2 },
  grow: { flex: 1, minWidth: 0 },
  footer: { flexDirection: "row", gap: space.sm, paddingVertical: space.md },
  back: { flex: 1 },
  next: { flex: 2 },
  list: { flexShrink: 1 },
  // Room for the card's shadow, which the scroll view would cut.
  listContent: { padding: 2 },
});
