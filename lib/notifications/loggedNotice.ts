import type { Macros } from "@/shared/domain";
import { formatInteger } from "@/shared/math";

const number = (value: number) => formatInteger(value);

/** What replaces a reminder once its meal is logged: "Lunch logged" / "1,120 kcal left · 73 g protein to go". */
export function loggedNotice(
  meal: string,
  eaten: Pick<Macros, "calories" | "protein">,
  target: Pick<Macros, "calories" | "protein">,
): { title: string; body: string } {
  const kcal = Math.round(target.calories - eaten.calories);
  const protein = Math.round(target.protein - eaten.protein);
  return {
    title: `${meal} logged`,
    body: [
      kcal >= 0 ? `${number(kcal)} kcal left` : `${number(-kcal)} kcal over`,
      protein > 0 ? `${number(protein)} g protein to go` : "Protein reached",
    ].join(" · "),
  };
}
