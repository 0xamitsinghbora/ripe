import React, { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { z } from "zod";
import Button from "../ui/Button";
import Description from "../ui/Description";
import TextInput, { TextInputHandle } from "../ui/TextInput";
import Title from "../ui/Title";
import useBodyweightLogs from "@/lib/workout/hooks/bodyweight/useBodyweightLogs";
import { last } from "@/lib/workout/utils/safeAccess";
import { useProfile } from "@/lib/db/hooks";
import { getUserLocaleInfo } from "@/lib/units/localization";
import { useTranslation } from "@/lib/i18n";

type LogBodyweightProps = {
  onInputFocus?: () => void;
  onInputBlur?: () => void;
  editingEnabled?: boolean;
  startingValues?: { bodyweight: string };
  handleLog: ({ bodyweight }: { bodyweight: number }) => void;
  onClose: () => void;
  title?: string;
  description?: string;
}
export default function LogBodyweight({
  onInputFocus,
  onInputBlur,
  editingEnabled = true,
  startingValues,
  handleLog,
  onClose,
  title,
  description,
}: LogBodyweightProps) {
  const { t } = useTranslation();
  const [bodyweight, setBodyweight] = useState(
    startingValues?.bodyweight ?? ""
  );
  const inputRef = useRef<TextInputHandle>(null);
  const profile = useProfile();
  const isImperial =
    (profile.data?.measurementSystem ?? getUserLocaleInfo().measurementSystem) ===
    "imperial";
  const unit = isImperial ? "lbs" : "kg";
  const lastLog = last(useBodyweightLogs());

  const LogBodyweightForm = z.object({
    bodyweight: z.preprocess(
      // Many keyboards only offer a decimal comma.
      (v) => parseFloat((v as string).replace(",", ".")),
      z.number().positive()
    ),
  });

  const handleSubmit = () => {
    const result = LogBodyweightForm.safeParse({ bodyweight });
    if (!result.success) {
      result.error.issues.forEach((err) => {
        if (err.path[0] === "bodyweight") {
          inputRef.current?.flashError();
        }
      });
      return;
    }
    const { bodyweight: bw } = result.data;
    handleLog({ bodyweight: bw });
    onClose();
  };

  return (
    <>
      <View style={{ marginBottom: 24, gap: 4 }}>
        <Title>{title ?? t("logBodyweight.title")}</Title>
        {description && <Description>{description}</Description>}
      </View>
      <TextInput
        ref={inputRef}
        placeholder={
          lastLog
            ? t("logBodyweight.field", { value: `${lastLog.bodyweight} ${unit}` })
            : t("logBodyweight.field", { value: unit })
        }
        keyboardType="numeric"
        submitBehavior={lastLog && !bodyweight ? "submit" : "blurAndSubmit"}
        returnKeyType={lastLog && !bodyweight ? "next" : "done"}
        value={bodyweight}
        onChangeText={setBodyweight}
        editable={editingEnabled}
        onFocus={onInputFocus}
        onBlur={onInputBlur}
        onSubmitEditing={() => {
          if (lastLog && !bodyweight) {
            setBodyweight(String(lastLog.bodyweight));
          } else {
            handleSubmit();
          }
        }}
      />
      <Button
        containerStyle={styles.confirmButtonContainer}
        onPress={handleSubmit}
      >
        {t("logLift.log")}
      </Button>
    </>
  );
}

const styles = StyleSheet.create({
  title: {
    marginBottom: 24,
  },
  confirmButtonContainer: {
    marginTop: 20,
  },
});
