import React, { useCallback, useEffect, useRef, useState } from "react";
import { radius, shadows } from "@/lib/ui/tokens";
import { BackHandler, View, StyleSheet } from "react-native";
import {
  BottomSheetModal,
  BottomSheetView,
  BottomSheetBackdrop,
  BottomSheetBackdropProps,
} from "@gorhom/bottom-sheet";
import SafeArea from "@/components/ui/SafeArea";
import useColors from "@/lib/ui/useColors";

type Props = {
  Trigger: React.ReactElement<{ onPress?: () => void }>;
  children: React.ReactNode;
  ref?: React.Ref<BottomSheetModal>;
};

export default function BottomSheet({ Trigger, children, ref }: Props) {
  const { color } = useColors();
  const bottomSheetModalRef = useRef<BottomSheetModal>(null);
  const [isOpen, setIsOpen] = useState(false);

  // Android Back closes the sheet and stops there. Added when the sheet
  // opens, so it runs before the screen's own Back handler (the newest
  // listener goes first) and the screen underneath doesn't also go back.
  useEffect(() => {
    if (!isOpen) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      bottomSheetModalRef.current?.dismiss();
      return true;
    });
    return () => {
      subscription.remove();
    };
  }, [isOpen]);

  const mergedRef = (node: BottomSheetModal | null) => {
    bottomSheetModalRef.current = node;
    if (typeof ref === "function") {
      ref(node);
    } else if (ref) {
      (ref as { current: BottomSheetModal | null }).current = node;
    }
  };

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        disappearsOnIndex={-1}
        opacity={1}
        style={[props.style, { backgroundColor: color("scrim", 0.35) }]}
      />
    ),
    [color]
  );

  return (
    <>
      {React.cloneElement(Trigger, {
        onPress: () => bottomSheetModalRef.current?.present(),
      })}
      <BottomSheetModal
        ref={mergedRef}
        onChange={(index) => {
          setIsOpen(index >= 0);
        }}
        onDismiss={() => {
          setIsOpen(false);
        }}
        backdropComponent={renderBackdrop}
        handleComponent={() => (
          <View style={styles.handleContainer}>
            <View
              style={[styles.handle, { backgroundColor: color("grabber") }]}
            />
          </View>
        )}
        backgroundStyle={{
          borderTopLeftRadius: SHEET_RADIUS,
          borderTopRightRadius: SHEET_RADIUS,
          backgroundColor: color("bg"),
        }}
        style={styles.bottomSheet}
      >
        <BottomSheetView>
          <SafeArea
            edges={["bottom", "left", "right"]}
            style={{ backgroundColor: color("bg") }}
          >
            {children}
          </SafeArea>
        </BottomSheetView>
      </BottomSheetModal>
    </>
  );
}

/** Sheets read as cards rising from the bottom edge: generous top corners only. */
const SHEET_RADIUS = radius.xl;

const styles = StyleSheet.create({
  handleContainer: {
    height: 30,
    alignItems: "center",
    justifyContent: "center",
  },
  handle: {
    width: 36,
    height: 5,
    borderRadius: radius.full,
  },
  bottomSheet: {
    borderTopLeftRadius: SHEET_RADIUS,
    borderTopRightRadius: SHEET_RADIUS,
    boxShadow: shadows.sheet,
  },
});
