import { useRef, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { space } from "@/lib/ui/tokens";
import { useSafeArea } from "./SafeArea";

/**
 * Fills the screen and shrinks to sit above the keyboard, so a footer stays in reach.
 * Measures where it starts, because a header above it would otherwise push the footer
 * behind the keyboard by the header's height.
 */
export default function KeyboardFill({ children }: { children: ReactNode }) {
  const insets = useSafeArea();
  const frame = useRef<View>(null);
  const [top, setTop] = useState(0);
  return (
    <View
      ref={frame}
      collapsable={false}
      style={styles.fill}
      onLayout={() => {
        // Not measureInWindow: on Android that leaves out the status bar.
        frame.current?.measure((_x, _y, _width, _height, _pageX, y) => {
          setTop(Math.max(0, y));
        });
      }}
    >
      {/* The footer's own bottom inset is hidden by the keyboard, so it isn't counted twice. */}
      <KeyboardAvoidingView
        style={styles.fill}
        behavior="padding"
        keyboardVerticalOffset={top - insets.bottom + space.lg}
      >
        {children}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
