import { ComponentProps } from "react";
import SafeArea from "../SafeArea";
import Animated from "react-native-reanimated";
import {
  ScrollViewProps,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from "react-native";
import WithSkeleton from "../WithSkeleton";
import Text from "../Text";

export function ScreenMain(props: ComponentProps<typeof SafeArea>) {
  return <SafeArea {...props} />;
}

export function ScreenMainScrollView({
  children,
  scrollViewProps,
  safeAreaProps,
}: {
  children: React.ReactNode;
  scrollViewProps?: ScrollViewProps;
  safeAreaProps?: ComponentProps<typeof SafeArea>;
}) {
  return (
    <Animated.ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={styles.scrollView}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      {...scrollViewProps}
    >
      <SafeArea
        {...safeAreaProps}
        style={[{ flex: 0, flexGrow: 1 }, safeAreaProps?.style]}
      >
        {children}
      </SafeArea>
    </Animated.ScrollView>
  );
}

export function ScreenMainTitle({
  title,
  description,
  loading = false,
  style,
}: {
  title?: string;
  description?: string;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.titleContainer, style]}>
      <WithSkeleton
        loading={loading}
        skeletonStyle={{
          height: 28,
          width: "75%",
          borderRadius: 8,
        }}
      >
        <Text variant="title1">{title}</Text>
      </WithSkeleton>
      {description && (
        <Text variant="subhead" tone="textSecondary">
          {description}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  scrollView: {
    flexGrow: 1,
    paddingBottom: 24,
  },
  titleContainer: {
    paddingBottom: 16,
    gap: 4,
  },
});
