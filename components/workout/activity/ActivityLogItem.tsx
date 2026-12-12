import getColor from "@/lib/ui/getColor";
import { bodyweightIn } from "@/lib/workout/hooks/bodyweight/useBodyweightLogs";
import { LogType } from "@/lib/workout/hooks/useActivity";
import { formatTime, formatLocalDate } from "@/lib/units/temporal";
import { DumbbellIcon, WeightIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Text from "../ui/Text";
import ActivityEditModal from "./ActivityEditModal";
import Button from "../ui/Button";
import { useProfile } from "@/lib/db/hooks";
import { getUserLocaleInfo } from "@/lib/units/localization";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import { useTranslation } from "@/lib/i18n";
import { radius, typeScale } from "@/lib/ui/tokens";

type Props = {
  log: LogType;
  showDate?: boolean;
}

export default function ActivityLogItem({ log, showDate = false }: Props) {
  const { t } = useTranslation();
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const profile = useProfile();
  const isImperial =
    (profile.data?.measurementSystem ?? getUserLocaleInfo().measurementSystem) ===
    "imperial";
  const weightUnit = isImperial ? "lbs" : "kg";
  const [editModalVisible, setEditModalVisible] = useState(false);

  const Icon = log.type === "lift" ? DumbbellIcon : WeightIcon;
  const primaryText = log.type === "lift" ? log.exercise.name : t("workout.bodyweight");
  const secondaryText =
    log.type === "lift"
      ? `${log.weight} ${weightUnit} x ${log.reps} reps`
      : `${bodyweightIn(log, weightUnit, weightUnit)} ${weightUnit}`;
  const date = showDate
    ? formatLocalDate(log.date, { month: "short", day: "numeric" })
    : formatTime(log.date);

  return (
    <View style={styles.container}>
      <Button
        variant="ghost"
        containerStyle={styles.buttonContainer}
        pressableStyle={styles.buttonPressable}
        onPress={() => { setEditModalVisible(true); }}
        text={false}
      >
        <View style={styles.iconContainer}>
          <Icon size={24} strokeWidth={1.75} color={getColor("accent")} />
        </View>
        <View style={styles.textContainer}>
          <Text style={styles.primaryText}>{primaryText}</Text>
          <Text style={styles.secondaryText}>{secondaryText}</Text>
        </View>
        <View style={styles.timeContainer}>
          <Text style={styles.timeText}>{date}</Text>
        </View>
      </Button>

      <ActivityEditModal
        log={log}
        visible={editModalVisible}
        onClose={() => { setEditModalVisible(false); }}
      />
    </View>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  container: {
    overflow: "hidden",
    borderRadius: radius.sm,
    marginHorizontal: 8,
  },
  buttonContainer: {
    borderRadius: radius.sm,
  },
  buttonPressable: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: radius.sm,
    padding: 8,
  },
  iconContainer: {
    height: 50,
    width: 50,
    borderRadius: radius.sm,
    backgroundColor: getColor("fill"),
    justifyContent: "center",
    alignItems: "center",
  },
  textContainer: {
    marginLeft: 12,
    flexShrink: 1,
    gap: 2,
  },
  primaryText: {
    fontSize: typeScale.subhead.fontSize,
    color: getColor("text"),
    fontWeight: 500,
  },
  secondaryText: {
    color: getColor("textSecondary"),
  },
  timeContainer: {
    marginLeft: "auto",
    paddingRight: 4,
    paddingLeft: 12,
  },
  timeText: {
    color: getColor("textSecondary"),
  },
});
