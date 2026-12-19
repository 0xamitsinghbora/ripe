import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Button from "@/components/ui/Button";
import FullScreenModal from "@/components/ui/FullScreenModal";
import ModalHeader from "@/components/ui/ModalHeader";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import TextInput, { type TextInputHandle } from "@/components/ui/TextInput";
import Title from "@/components/ui/Title";
import { Toast } from "@/components/ui/Toast";
import { trackEvent } from "@/lib/analytics";
import { useWeighIns } from "@/lib/db/hooks";
import { addWeighIns } from "@/lib/db/repositories/bodyweightRepository";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { weightInUnit, weightToKg } from "@/lib/units/conversions";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { parseLocaleFloat } from "@/shared/math";

type Props = {
  visible: boolean;
  setVisible: (visible: boolean) => void;
};

/** Logs today's weight into the same log the workout screens use. */
export default function LogWeightModal({ visible, setVisible }: Props) {
  const { color } = useColors();
  const [bodyweight, setBodyweight] = useState("");
  const inputRef = useRef<TextInputHandle>(null);
  const unit = useWeightUnit();
  const lastWeighIn = useWeighIns().at(-1);
  const lastWeight = lastWeighIn && weightInUnit(lastWeighIn.kg, unit);

  const close = () => {
    setVisible(false);
  };

  const handleSubmit = () => {
    const parsed = parseLocaleFloat(bodyweight);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      inputRef.current?.flashError();
      return;
    }
    addWeighIns([{ at: Date.now(), kg: weightToKg(parsed, unit) }]);
    trackEvent("bodyweight_logged", { unit, source: "manual", count: 1 });
    Toast.show({ text: `${parsed} ${unit}`, variant: "success" });
    setBodyweight("");
    close();
  };

  return (
    <FullScreenModal modalVisible={visible} setModalVisible={setVisible}>
      <View style={[styles.container, { backgroundColor: color("bg") }]}>
        <ModalHeader title="" pillClose onClose={close} />
        <View style={styles.header}>
          <Text variant="overline" tone="diet">
            Check-in
          </Text>
          <Title variant="title1" serif>
            Log bodyweight
          </Title>
          <Text variant="subhead" tone="textSecondary">
            {lastWeight !== undefined
              ? `Last logged at ${lastWeight} ${unit}. Tap enter or log today's reading.`
              : `Enter today's reading in ${unit} to update your trend.`}
          </Text>
        </View>
        <Surface padding="lg" style={styles.card}>
          <TextInput
            ref={inputRef}
            placeholder={
              lastWeight !== undefined
                ? `Bodyweight (${lastWeight} ${unit})`
                : `Bodyweight (${unit})`
            }
            suffix={unit}
            keyboardType="numeric"
            submitBehavior={lastWeight !== undefined && !bodyweight ? "submit" : "blurAndSubmit"}
            returnKeyType={lastWeight !== undefined && !bodyweight ? "next" : "done"}
            value={bodyweight}
            onChangeText={setBodyweight}
            onSubmitEditing={() => {
              if (lastWeight !== undefined && !bodyweight) {
                setBodyweight(String(lastWeight));
              } else {
                handleSubmit();
              }
            }}
          />
          <Button onPress={handleSubmit}>Log</Button>
        </Surface>
      </View>
    </FullScreenModal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: space.lg,
    gap: space["2xl"],
  },
  header: {
    gap: space.xs,
  },
  card: {
    gap: space.lg,
  },
});
