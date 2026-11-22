import React from "react";
import { StyleSheet } from "react-native";
import Animated, { useSharedValue } from "react-native-reanimated";
import LogScreenMain from "./LogScreenMain";
import LogScreenSelector from "./LogScreenSelector";
import getColor from "@/lib/workout/getColor";
import SafeArea from "../ui/SafeArea";
import useThemedStyles from "@/lib/ui/useThemedStyles";

type Props = {
  onClose: () => void;
  logLiftTitle?: string;
  logLiftDescription?: string;
  logBodyweightTitle?: string;
  logBodyweightDescription?: string;
  logDate?: Date;
}

export default function LogScreen({
  onClose,
  logLiftTitle,
  logLiftDescription,
  logBodyweightTitle,
  logBodyweightDescription,
  logDate,
}: Props) {
  const styles = useThemedStyles(makeStyles);
  const scrollViewRef = React.useRef<Animated.ScrollView>(null);
  const scrollX = useSharedValue(0);

  return (
    <SafeArea style={styles.safeArea} edges={["top", "bottom"]}>
      <LogScreenMain
        onClose={onClose}
        scrollViewRef={scrollViewRef}
        scrollX={scrollX}
        logLiftTitle={logLiftTitle}
        logLiftDescription={logLiftDescription}
        logBodyweightTitle={logBodyweightTitle}
        logBodyweightDescription={logBodyweightDescription}
        logDate={logDate}
      />
      <LogScreenSelector scrollViewRef={scrollViewRef} scrollX={scrollX} />
    </SafeArea>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  safeArea: {
    justifyContent: "space-between",
    flex: 1,
    backgroundColor: getColor("background"),
    paddingHorizontal: 0,
  },
});
