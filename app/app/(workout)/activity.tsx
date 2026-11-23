import ActivityAdd from "@/components/workout/activity/ActivityAdd";
import ActivityItem from "@/components/workout/activity/ActivityItem";
import SafeArea from "@/components/workout/ui/SafeArea";
import Title from "@/components/workout/ui/Title";
import Button from "@/components/workout/ui/Button";
import { useActivity } from "@/lib/workout/hooks/useActivity";
import { at } from "@/lib/workout/utils/safeAccess";
import { Href, useRouter } from "expo-router";
import { ChevronLeftIcon } from "lucide-react-native";
import React, { useState } from "react";
import { Dimensions, FlatList, StyleSheet, View } from "react-native";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import RTLMirror from "@/components/ui/RTLMirror";
import { useTranslation } from "@/lib/i18n";

export default function WorkoutActivityScreen() {
  const { t } = useTranslation();
  const getColor = useLegacyColor();
  const data = useActivity();
  const [currentIndex, setCurrentIndex] = useState(data.length - 1);
  const router = useRouter();

  const screenWidth = Dimensions.get("window").width;
  const currentDate = at(data, currentIndex)?.date ?? new Date();

  return (
    <SafeArea style={styles.safeArea} edges={["top"]}>
      <View style={{ position: "relative", flex: 1 }}>
        <View style={styles.titleRow}>
          <Button
            variant="ghost"
            text={false}
            accessibilityLabel={t("common.back")}
            containerStyle={styles.backContainer}
            pressableStyle={styles.backPressable}
            onPress={() => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace("/app" as Href);
              }
            }}
          >
            <RTLMirror><ChevronLeftIcon color={getColor("foreground")} /></RTLMirror>
          </Button>
          <Title>{t("workout.activity")}</Title>
        </View>

        <FlatList
          data={data}
          style={{ flex: 1 }}
          horizontal
          pagingEnabled
          directionalLockEnabled
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyExtractor={({ date }) => date.toDateString()}
          getItemLayout={(_, index) => ({
            length: screenWidth,
            offset: screenWidth * index,
            index,
          })}
          onMomentumScrollEnd={(ev) => {
            const index = Math.round(
              ev.nativeEvent.contentOffset.x / screenWidth
            );
            setCurrentIndex(index);
          }}
          renderItem={({ item }) => (
            <ActivityItem key={item.date.toDateString()} item={item} />
          )}
          initialNumToRender={3}
          maxToRenderPerBatch={3}
          windowSize={5}
          initialScrollIndex={Math.max(data.length - 1, 0)}
          overScrollMode="never"
          bounces={false}
          alwaysBounceVertical={false}
        />

        <ActivityAdd date={currentDate} />
      </View>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    paddingHorizontal: 0,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingLeft: 8,
    paddingRight: 16,
  },
  backContainer: {
    borderRadius: 999,
  },
  backPressable: {
    height: 40,
    width: 40,
    padding: 0,
    borderRadius: 999,
  },
});
