import { PlayIcon, SquareIcon } from "lucide-react-native";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import Stepper from "@/components/ui/Stepper";
import Text from "@/components/ui/Text";
import { haptic } from "@/lib/ui/haptics";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { restLeft } from "@/lib/workout/liveSession";
import formatElapsed from "@/lib/workout/utils/formatElapsed";

const STEP = 5;

type Props = {
  seconds: number;
  onChange: (seconds: number) => void;
  /** Logs the set with the seconds held. */
  onDone: (seconds: number) => void;
};

/** A set held for time (a plank): count down, then it logs itself. */
export default function TimedSet({ seconds, onChange, onDone }: Props) {
  const { color } = useColors();
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [left, setLeft] = useState(seconds);
  const isRunning = endsAt !== null;

  useEffect(() => {
    if (endsAt === null) return;
    const id = setInterval(() => {
      const next = restLeft(endsAt, Date.now());
      setLeft(next);
      if (next > 0) return;
      setEndsAt(null);
      haptic.success();
      onDone(seconds);
    }, 250);
    return () => {
      clearInterval(id);
    };
  }, [endsAt, onDone, seconds]);

  return (
    <View style={styles.wrap}>
      <Text variant="display" weight="800" numeric accessibilityRole="timer" style={styles.time}>
        {formatElapsed(isRunning ? left : seconds)}
      </Text>
      {isRunning ? (
        <Button
          size="lg"
          variant="secondary"
          icon={<SquareIcon size={16} color={color("text")} fill={color("text")} />}
          onPress={() => {
            setEndsAt(null);
            onDone(Math.max(1, seconds - left));
          }}
        >
          Stop and log
        </Button>
      ) : (
        <>
          <View>
          <Stepper
            accessibilityLabel="Seconds to hold"
            value={seconds}
            label={`${seconds} sec`}
            min={STEP}
            max={600}
            onDecrement={() => {
              onChange(Math.max(STEP, seconds - STEP));
            }}
            onIncrement={() => {
              onChange(seconds + STEP);
            }}
          />
          </View>
          <Button
            size="lg"
            icon={<PlayIcon size={18} strokeWidth={2.2} color={color("onAccent")} />}
            onPress={() => {
              setLeft(seconds);
              setEndsAt(Date.now() + seconds * 1000);
            }}
            style={styles.stretch}
          >
            Start
          </Button>
          <Button
            variant="text"
            onPress={() => {
              onDone(seconds);
            }}
          >
            Done already
          </Button>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", gap: space.md },
  time: { textAlign: "center" },
  stretch: { alignSelf: "stretch" },
});
