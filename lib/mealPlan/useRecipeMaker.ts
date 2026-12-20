import { useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { generateCravingRecipe, importRecipeUrl } from "@/lib/api/client";
import { ApiRequestError } from "@/lib/api/errors";
import { isAuthRequiredError } from "@/lib/auth/authHelpers";
import { openAuthSheet } from "@/lib/auth/authModalBus";
import { useProfile } from "@/lib/db/hooks";
import { getPaywallGateReason } from "@/lib/pricing/entitlementStore";
import { haptic } from "@/lib/ui/haptics";
import type { DietaryPreference, DietPlanMeal } from "@/shared/plans";
import type { CatalogRecipe } from "./catalogMeal";

type RecipeAsk =
  | { mode: "craving"; prompt: string; mealType?: DietPlanMeal["mealType"]; maxBudgetInr?: number }
  | { mode: "import"; url?: string; rawText?: string };

export type RecipeMakerState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "done"; recipe: CatalogRecipe }
  /** `unreadable`: the link had no recipe in it, so ask for the text instead. */
  /** `not_food`: what was typed isn't a dish, so trying again won't help. */
  | { status: "error"; reason: "pro" | "sign_in" | "busy" | "unreadable" | "not_food" | "failed"; message: string };

const SIGN_IN = "Sign in to get recipes.";
const BUSY_CODES = ["ai_unavailable", "rate_limited", "upstream_failed"];

/** Turns a craving, a link or a caption into a recipe. `diet`: for a plan day that is stricter than usual. */
export default function useRecipeMaker(diet?: DietaryPreference) {
  const { data } = useProfile();
  const [state, setState] = useState<RecipeMakerState>({ status: "idle" });

  const make = async (ask: RecipeAsk) => {
    const person = {
      dietaryPreference: diet ?? data?.dietaryPreference ?? ("none" as const),
      allergies: (data?.allergies ?? []).filter((name) => name !== "none"),
      appliances: data?.kitchenAppliances,
    };
    setState({ status: "loading" });
    try {
      const { mode, ...fields } = ask;
      const { recipe } =
        ask.mode === "craving"
          ? await generateCravingRecipe({
              prompt: ask.prompt,
              mealType: ask.mealType,
              maxBudgetInr: ask.maxBudgetInr,
              ...person,
            })
          : await importRecipeUrl({ ...fields, ...person });
      trackEvent("craving_recipe_generated", { mode, source: recipe.source, is_pro_gated: false });
      haptic.success();
      setState({ status: "done", recipe });
    } catch (error) {
      setState(failure(error, ask.mode));
    }
  };

  return { state, make };
}

function failure(error: unknown, mode: RecipeAsk["mode"]): RecipeMakerState {
  if (isAuthRequiredError(error)) {
    openAuthSheet({ reason: SIGN_IN });
    return { status: "error", reason: "sign_in", message: SIGN_IN };
  }
  if (getPaywallGateReason(error)) {
    trackEvent("craving_recipe_generated", { mode, source: "gated", is_pro_gated: true });
    const message = error instanceof ApiRequestError && error.message ? error.message : "More recipes come with Ripe Pro.";
    return { status: "error", reason: "pro", message };
  }
  if (error instanceof ApiRequestError && BUSY_CODES.includes(error.code)) {
    return { status: "error", reason: "busy", message: "Recipes are busy right now. Try again in a minute." };
  }
  if (error instanceof ApiRequestError && error.code === "not_food") {
    return { status: "error", reason: "not_food", message: error.message || "That doesn't look like a dish. Try its name." };
  }
  if (mode === "import" && error instanceof ApiRequestError && error.code === "bad_request") {
    return { status: "error", reason: "unreadable", message: "Couldn't read that link. Paste the caption text instead." };
  }
  return { status: "error", reason: "failed", message: "Couldn't get a recipe. Check your connection and try again." };
}
