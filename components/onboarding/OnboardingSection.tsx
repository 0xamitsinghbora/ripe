import Description from "@/components/ui/Description";
import Header from "@/components/ui/Header";
import Title from "@/components/ui/Title";
import { LayoutChangeEvent, StyleSheet, View } from "react-native";
import Text from "@/components/ui/Text";
import { CheckIcon } from "lucide-react-native";
import { useState } from "react";
import SafeArea from "../ui/SafeArea";
import useLegacyColor from "@/lib/ui/useLegacyColor";

const sections = [
  {
    title: "Basics",
    description:
      "We'll start by getting to know you and understanding your metabolism to lay the foundation for your personalized program.",
  },
  {
    title: "Measurements",
    description:
      "Your body measurements help us estimate body composition and fine-tune your calorie targets.",
  },
  {
    title: "Goal",
    description:
      "See where you stand and choose the physique you want to work toward.",
  },
];

type Props = {
  section: number;
};

export default function OnboardingSection({ section: sectionNumber }: Props) {
  const getColor = useLegacyColor();
  const [positions, setPositions] = useState<{ x: number; y: number }[]>([]);

  const handleRowLayout = (index: number, event: LayoutChangeEvent) => {
    const { x, y, height } = event.nativeEvent.layout;
    const circleSize = 36;
    setPositions((prev) => {
      const next = [...prev];
      next[index] = { x: x + circleSize / 2, y: y + height / 2 };
      return next;
    });
  };

  return (
    <SafeArea style={styles.safeArea} edges={[]}>
      <Header style={styles.header}>
        <Title>Let&apos;s get started!</Title>
        <Description>Your personalized program awaits</Description>
      </Header>
      <View style={styles.container}>
        {positions.length === sections.length &&
          positions.slice(0, -1).map((pos, index) => {
            const next = positions[index + 1];
            return (
              <View
                key={`line-${index}`}
                style={[
                  styles.line,
                  {
                    left: pos.x,
                    top: pos.y,
                    height: next.y - pos.y,
                    backgroundColor:
                      index < sectionNumber
                        ? getColor("foreground")
                        : getColor("secondary"),
                  },
                ]}
              />
            );
          })}
        {sections.map((section, index) => (
          <View
            key={`${section.title}-${index}`}
            style={styles.sectionContainer}
            onLayout={(event) => {
              handleRowLayout(index, event);
            }}
          >
            <View
              style={[
                styles.numberContainer,
                {
                  backgroundColor:
                    index <= sectionNumber
                      ? getColor("foreground")
                      : getColor("secondary"),
                },
              ]}
            >
              {index >= sectionNumber ? (
                <Text
                  weight="500"
                  color={
                    index <= sectionNumber
                      ? getColor("background")
                      : getColor("foreground")
                  }
                >
                  {index + 1}
                </Text>
              ) : (
                <CheckIcon
                  size={18}
                  strokeWidth={2.5}
                  color={getColor("background")}
                />
              )}
            </View>
            <View style={styles.textContainer}>
              <Title
                size="16"
                style={{
                  color:
                    index === sectionNumber
                      ? getColor("foreground")
                      : getColor("mutedForeground"),
                }}
              >
                {section.title}
              </Title>
              {index === sectionNumber && (
                <Description size="14">{section.description}</Description>
              )}
            </View>
          </View>
        ))}
      </View>
    </SafeArea>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    paddingVertical: 24,
    flex: 1,
    gap: 36,
  },
  header: {
    alignItems: "center",
  },
  container: {
    flex: 1,
    gap: 28,
  },
  line: {
    position: "absolute",
    transform: [{ translateX: "-50%" }],
    width: 2,
  },
  sectionContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  numberContainer: {
    height: 36,
    width: 36,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  textContainer: {
    flex: 1,
    gap: 4,
  },
});
