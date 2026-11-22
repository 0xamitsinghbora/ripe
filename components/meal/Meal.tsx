import MealMacros from "./MealMacros";
import {
  ScreenHeader,
  ScreenHeaderActions,
  ScreenHeaderBackButton,
  ScreenHeaderTitle,
} from "../ui/screen/ScreenHeader";
import { SparklesIcon, TrashIcon } from "lucide-react-native";
import { useRouter } from "expo-router";
import { useRef } from "react";
import {
  ScreenFooter,
  ScreenFooterButton,
  ScreenFooterButtonIcon,
  ScreenFooterButtonText,
} from "../ui/screen/ScreenFooter";
import getColor from "@/lib/ui/getColor";
import {
  ScreenMain,
  ScreenMainScrollView,
  ScreenMainTitle,
} from "../ui/screen/ScreenMain";
import useScrollY from "@/lib/hooks/reanimated/useScrollY";
import { updateMeal } from "@/lib/db/repositories/mealRepository";
import MealItems from "./MealItems";
import Carousel from "../ui/Carousel";
import SafeArea from "../ui/SafeArea";
import MealMicros from "./MealMicros";
import MealAlternatives from "./MealAlternatives";
import {
  MacrosType,
  MealAlternative,
  MealType,
  MicrosType,
} from "@/lib/db/types";
import { reidentifyMeal } from "@/lib/meal/analyzeMeal";
import { mealTypeLabel } from "@/lib/meal/mealTypes";
import logError from "@/lib/utils/logError";

type Props = {
  loading: boolean;
  name?: string;
  mealType?: MealType;
  mealId?: string;
  totalMacros?: MacrosType;
  totalMicros?: MicrosType;
  mealItems?: React.ComponentProps<typeof MealItems>["items"];
  alternatives?: MealAlternative[];
};

export default function Meal({
  loading,
  name,
  mealType,
  mealId,
  totalMacros,
  totalMicros,
  mealItems,
  alternatives,
}: Props) {
  const router = useRouter();
  const isDeletingRef = useRef(false);

  const handleSelectAlternative = (label: string) => {
    if (!mealId) return;
    reidentifyMeal(mealId, label).catch((error: unknown) => {
      logError("Failed to switch meal food", error);
    });
  };

  const { scrollY, onScroll } = useScrollY();

  const handleDelete = () => {
    if (!mealId || isDeletingRef.current) return;
    isDeletingRef.current = true;
    updateMeal(mealId, { status: "deleted" });
  };

  const handleFixMeal = () => {
    if (!mealId) return;
    router.push({ pathname: "/app/(meal)/fix-meal", params: { mealId } });
  };

  return (
    <ScreenMain edges={[]}>
      <ScreenHeader scrollY={scrollY}>
        <ScreenHeaderBackButton />
        <ScreenHeaderTitle revealOnScroll title="Meal" />
        <ScreenHeaderActions
          options={[
            {
              Icon: TrashIcon,
              text: "Delete",
              onPress: handleDelete,
              destructive: true,
            },
          ]}
        />
      </ScreenHeader>

      <ScreenMainScrollView
        scrollViewProps={{ onScroll }}
        safeAreaProps={{ edges: [] }}
      >
        <SafeArea edges={["left", "right"]} style={{ flex: 0 }}>
          <ScreenMainTitle
            title={name}
            description={mealType ? mealTypeLabel(mealType) : undefined}
            loading={loading}
          />
        </SafeArea>
        <Carousel showIndicators style={{ paddingBottom: 32 }}>
          <MealMacros macros={totalMacros} loading={loading} />
          <MealMicros
            source="meal"
            id={mealId}
            micros={totalMicros}
            loading={loading}
          />
        </Carousel>
        <SafeArea edges={["left", "right"]} style={{ flex: 0 }}>
          <MealAlternatives
            alternatives={alternatives}
            onSelect={handleSelectAlternative}
            disabled={loading}
          />
          <MealItems loading={loading} items={mealItems} />
        </SafeArea>
      </ScreenMainScrollView>

      <ScreenFooter>
        <ScreenFooterButton
          variant="outline"
          onPress={handleFixMeal}
          disabled={loading}
          style={{ position: "relative" }}
        >
          <ScreenFooterButtonIcon
            Icon={SparklesIcon}
            fill={getColor("foreground")}
          />
          <ScreenFooterButtonText text="Fix" />
        </ScreenFooterButton>
        <ScreenFooterButton
          onPress={() => {
            router.dismissTo("/app");
          }}
        >
          Done
        </ScreenFooterButton>
      </ScreenFooter>
    </ScreenMain>
  );
}
