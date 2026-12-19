import { ComponentProps } from "react";
import SafeArea from "../SafeArea";
import Animated from "react-native-reanimated";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import {
  ScrollViewProps,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from "react-native";
import WithSkeleton from "../WithSkeleton";
import Text from "../Text";
import { radius, space } from "@/lib/ui/tokens";
/** Space kept between a focused text field and the keyboard, dp. */
const KEYBOARD_GAP = 24;
/** A large button and its padding, when one rides above the keyboard. */
const FOOTER_HEIGHT = 88;

export function ScreenMain(props: ComponentProps<typeof SafeArea>) {
  return <SafeArea {...props} />;
}

export function ScreenMainScrollView({
  children,
  scrollViewProps,
  safeAreaProps,
  hasStickyFooter = false,
}: {
  children: React.ReactNode;
  /** A footer rides above the keyboard, so focused fields scroll clear of it too. */
  hasStickyFooter?: boolean;
  scrollViewProps?: ScrollViewProps;
  safeAreaProps?: ComponentProps<typeof SafeArea>;
}) {
  // Scrolls a focused text field above the keyboard, so people can see what
  // they type (custom budget, other foods, other allergies...).
  return (
    <KeyboardAwareScrollView
      ScrollViewComponent={Animated.ScrollView}
      bottomOffset={hasStickyFooter ? KEYBOARD_GAP + FOOTER_HEIGHT : KEYBOARD_GAP}
      contentInsetAdjustmentBehavior="automatic"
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
    </KeyboardAwareScrollView>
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
      {(title !== undefined || loading) && (
        <WithSkeleton
          loading={loading}
          skeletonStyle={{
            height: 28,
            width: "75%",
            borderRadius: radius.sm,
          }}
        >
          <Text variant="title1">{title}</Text>
        </WithSkeleton>
      )}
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
    paddingBottom: space["2xl"],
  },
  titleContainer: {
    paddingBottom: space.lg,
    gap: space.xs,
  },
});
