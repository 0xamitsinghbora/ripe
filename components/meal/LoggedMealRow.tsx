import { useRouter } from "expo-router";
import { ArrowLeftRightIcon, PencilIcon, RepeatIcon, StarIcon, Trash2Icon } from "lucide-react-native";
import { useRef, useState } from "react";
import { View } from "react-native";
import RowMenu, { type RowAction, type RowRect } from "@/components/ui/RowMenu";
import SwipeToDelete from "@/components/ui/SwipeToDelete";
import { useProfile } from "@/lib/db/hooks";
import { moveMeal } from "@/lib/db/repositories/mealRepository";
import { mealTypeLabel } from "@/lib/meal/mealTypes";
import { dayOf } from "@/lib/progress/streaks";
import { haptic } from "@/lib/ui/haptics";
import { formatTime } from "@/lib/units/temporal";
import { dayRollover, type Meal } from "@/shared/domain";
import FoodRow from "./FoodRow";
import { mealSlot } from "./mealSlot";
import MealWhenSheet from "./MealWhenSheet";
import useMealActions from "./useMealActions";

/**
 * A meal already counted: tap opens it, a swipe left deletes it, and holding
 * it opens what people do weekly. Screen readers get the same as actions.
 */
export default function LoggedMealRow({ meal }: { meal: Meal }) {
  const router = useRouter();
  const rollover = dayRollover(useProfile().data);
  const slot = mealTypeLabel(meal.mealType ?? "snack", rollover);
  const look = mealSlot(meal.mealType);
  const { copyToDay, saveAsUsual, remove } = useMealActions(meal.id, slot);
  const row = useRef<View>(null);
  const [rect, setRect] = useState<RowRect | null>(null);
  const [isMoving, setIsMoving] = useState(false);
  const [isToday] = useState(() => dayOf(meal.createdAt, rollover) >= dayOf(Date.now(), rollover));

  const open = () => {
    router.push({ pathname: "/app/(meal)/meal", params: { mealId: meal.id } });
  };
  const actions: RowAction[] = [
    {
      key: "copy",
      label: isToday ? "Copy to tomorrow" : "Copy to today",
      icon: RepeatIcon,
      onPress: () => {
        copyToDay(isToday ? "tomorrow" : "today");
      },
    },
    {
      key: "move",
      label: "Move to another meal",
      icon: ArrowLeftRightIcon,
      onPress: () => {
        setIsMoving(true);
      },
    },
    {
      key: "usual",
      label: `Save as usual ${slot.toLowerCase()}`,
      icon: StarIcon,
      onPress: () => {
        saveAsUsual();
      },
    },
    { key: "amount", label: "Change amount", icon: PencilIcon, onPress: open },
    { key: "delete", label: "Delete", icon: Trash2Icon, onPress: remove },
  ];

  const shown = {
    name: meal.name ?? "Untitled meal",
    meta: [meal.mealType ? slot : undefined, formatTime(meal.createdAt), meal.estimated ? "Estimated" : undefined]
      .filter(Boolean)
      .join(" · "),
    calories: meal.totalMacros?.calories ?? 0,
    family: look.family,
    icon: look.icon,
  };

  return (
    <>
      <SwipeToDelete onDelete={remove}>
        <View ref={row} collapsable={false}>
          <FoodRow
            {...shown}
            onPress={open}
            actions={actions}
            onLongPress={() => {
              haptic.medium();
              row.current?.measureInWindow((x, y, width, height) => {
                setRect({ x, y, width, height });
              });
            }}
          />
        </View>
      </SwipeToDelete>
      <RowMenu
        rect={rect}
        actions={actions}
        onClose={() => {
          setRect(null);
        }}
      >
        <FoodRow {...shown} />
      </RowMenu>
      <MealWhenSheet
        visible={isMoving}
        when={{ mealType: meal.mealType ?? "snack", createdAt: meal.createdAt }}
        onClose={() => {
          setIsMoving(false);
        }}
        onSave={(when) => {
          setIsMoving(false);
          moveMeal(meal.id, when);
        }}
      />
    </>
  );
}
