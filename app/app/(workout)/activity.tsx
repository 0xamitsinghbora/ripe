import ActivityAdd from "@/components/workout/activity/ActivityAdd";
import ActivityItem from "@/components/workout/activity/ActivityItem";
import SafeArea from "@/components/ui/SafeArea";
import { useActivity } from "@/lib/workout/hooks/useActivity";
import { at } from "@/lib/workout/utils/safeAccess";
import React, { useState } from "react";
import { FlatList, StyleSheet, useWindowDimensions, View } from "react-native";

export default function WorkoutActivityScreen() {
  const data = useActivity();
  const [currentIndex, setCurrentIndex] = useState(data.length - 1);

  const { width: screenWidth } = useWindowDimensions();
  const currentDate = at(data, currentIndex)?.date ?? new Date();

  return (
    <SafeArea style={styles.safeArea} edges={["left", "right", "bottom"]}>
      <View style={styles.root}>
        <FlatList
          data={data}
          style={styles.list}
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
  root: {
    position: "relative",
    flex: 1,
  },
  list: {
    flex: 1,
  },
});
