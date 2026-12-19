import type { Macros } from "@/shared/domain";
import type { Festival } from "@/shared/nutrition/festivals";

/** One of these as it is served: typical home or sweet-shop numbers, so a tap is close enough. */
export type FestivalFood = { name: string; amount: "each" | "a bowl" | "a slice" | "a glass"; macros: Macros };

const food = (
  name: string,
  amount: FestivalFood["amount"],
  calories: number,
  protein: number,
  carbs: number,
  fat: number,
): FestivalFood => ({ name, amount, macros: { calories, protein, carbs, fat } });

const KAJU_KATLI = food("Kaju katli", "each", 46, 1.2, 5.3, 2.2);
const GULAB_JAMUN = food("Gulab jamun", "each", 150, 2, 24, 5);
const LADDOO = food("Laddoo", "each", 185, 3, 22, 9.5);
const NAMAK_PARA = food("Namak para", "a bowl", 130, 2, 14, 7.3);
const SHEER_KHURMA = food("Sheer khurma", "a bowl", 290, 7, 38, 12);
const SEVIYAN = food("Seviyan", "a bowl", 240, 5, 38, 7.5);
const PHIRNI = food("Phirni", "a bowl", 180, 4.5, 28, 5.5);
const PAYASAM = food("Payasam", "a bowl", 270, 4, 42, 9.5);

export const FESTIVAL_FOODS: Record<Festival, readonly FestivalFood[]> = {
  diwali: [KAJU_KATLI, GULAB_JAMUN, LADDOO, NAMAK_PARA],
  holi: [
    food("Gujiya", "each", 215, 3.5, 25, 11.3),
    food("Thandai", "a glass", 240, 7, 28, 11),
    food("Dahi vada", "each", 120, 4.5, 14, 5),
    NAMAK_PARA,
  ],
  eid_al_fitr: [SHEER_KHURMA, SEVIYAN, PHIRNI, GULAB_JAMUN],
  eid_al_adha: [SHEER_KHURMA, SEVIYAN, PHIRNI, food("Shami kebab", "each", 120, 8, 5, 7.5)],
  christmas: [
    food("Plum cake", "a slice", 220, 3, 34, 8),
    food("Kulkul", "a bowl", 140, 2, 18, 6.6),
    food("Rose cookie", "each", 75, 1, 9, 4),
    food("Marzipan", "each", 68, 1.2, 9, 3),
  ],
  pongal: [
    food("Sakkarai pongal", "a bowl", 330, 5, 56, 9.5),
    food("Ven pongal", "a bowl", 240, 6, 34, 9),
    food("Medu vada", "each", 130, 4, 13, 7),
    food("Murukku", "each", 75, 1.2, 8.5, 4),
  ],
  onam: [PAYASAM, food("Banana chips", "a bowl", 135, 0.6, 14.5, 8.3), food("Sharkara varatti", "a bowl", 110, 0.6, 19, 3.5), LADDOO],
  durga_puja: [
    food("Sandesh", "each", 100, 3.5, 15, 3),
    food("Rasgulla", "each", 95, 2.5, 19, 1),
    food("Luchi", "each", 100, 1.7, 12, 5),
    food("Mishti doi", "a bowl", 190, 5, 29, 6),
  ],
};
