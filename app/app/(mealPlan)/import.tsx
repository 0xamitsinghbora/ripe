import { useLocalSearchParams, useRouter } from "expo-router";
import { CheckCircle2Icon, CheckIcon, ShieldAlertIcon } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";
import CatalogRecipeBody from "@/components/mealPlan/recipe/CatalogRecipeBody";
import PromptField from "@/components/mealPlan/recipe/PromptField";
import RecipeMakerStatus from "@/components/mealPlan/recipe/RecipeMakerStatus";
import Button from "@/components/ui/Button";
import Chip from "@/components/ui/Chip";
import { ScreenMain, ScreenMainScrollView } from "@/components/ui/screen/ScreenMain";
import Surface from "@/components/ui/Surface";
import Switch from "@/components/ui/Switch";
import Text from "@/components/ui/Text";
import TextInput from "@/components/ui/TextInput";
import { Toast } from "@/components/ui/Toast";
import { trackEvent } from "@/lib/analytics";
import { useProfile } from "@/lib/db/hooks";
import { saveCatalogRecipe } from "@/lib/db/repositories/recipeRepository";
import type { CatalogRecipe } from "@/lib/mealPlan/catalogMeal";
import { readCopiedLink } from "@/lib/mealPlan/copiedLink";
import { recipeLink } from "@/lib/mealPlan/recipeLink";
import useRecipeMaker from "@/lib/mealPlan/useRecipeMaker";
import { platformLabel, resolveShareInput } from "@/lib/share/shareIntake";
import { consumeInstagramWatchResult } from "@/lib/share/instagramWatchHandoff";
import { instagramEmbedUrl } from "@/shared/share/instagramEmbed";
import { haptic } from "@/lib/ui/haptics";
import safeGoBack from "@/lib/ui/safeGoBack";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { auditRecipeFit, type RecipeFitFlag } from "@/shared/nutrition/recipeFitAudit";

/** FD-12: shared recipe from a link/caption/screenshot, checked for goal fit, customizable, and suggested in diet. */
export default function ImportRecipeScreen() {
  const router = useRouter();
  const { data, targets } = useProfile();
  const params = useLocalSearchParams<{ url?: string; text?: string }>();
  const { state, make, setState } = useRecipeMaker();
  const [link, setLink] = useState(params.url ?? "");
  const [caption, setCaption] = useState((params.text ?? "").replace(/\s*\|\s*/g, "\n"));
  const [customNote, setCustomNote] = useState("");
  const [includeInDiet, setIncludeInDiet] = useState(true);
  const [wantsCaption, setWantsCaption] = useState(Boolean(params.text));

  useEffect(() => {
    const preloaded = consumeInstagramWatchResult("recipe", params.url);
    if (preloaded?.kind !== "recipe") return;
    setState({
      status: "done",
      recipe: preloaded.recipe,
      platform: preloaded.platform,
      canonicalUrl: preloaded.canonicalUrl,
      sourceBasis: preloaded.sourceBasis,
    });
  }, [params.url, setState]);
  const isLoading = state.status === "loading";
  const isUnreadable = state.status === "error" && state.reason === "unreadable";
  const showsCaption = wantsCaption || isUnreadable;
  const recipe = state.status === "done" ? state.recipe : undefined;
  const linkInfo = link ? resolveShareInput({ url: link }) : null;

  useEffect(() => {
    if (params.url) return;
    let isOpen = true;
    void readCopiedLink().then((copied) => {
      if (isOpen && copied) setLink((typed) => (typed === "" ? copied : typed));
    });
    return () => {
      isOpen = false;
    };
  }, [params.url]);

  const readLink = () => {
    const url = recipeLink(link);
    if (!url) {
      Toast.show({ text: "Paste a full link, like https://example.com/rajma.", variant: "error" });
      return;
    }
    const ig = instagramEmbedUrl(url);
    if (ig) {
      router.replace({ pathname: "/app/(share)/intake", params: { url: ig.canonicalUrl } });
      return;
    }
    void make({ mode: "import", url });
  };
  const readCaption = () => {
    Keyboard.dismiss();
    void make({ mode: "import", url: recipeLink(link) ?? undefined, rawText: caption.trim() });
  };

  const customize = (addon: string) => {
    if (!recipe) return;
    Keyboard.dismiss();
    void make({
      mode: "craving",
      prompt: `${recipe.name}. Customize: ${addon}`.slice(0, 240),
    });
  };

  const audit =
    recipe?.nutrition
      ? auditRecipeFit({
          name: recipe.name,
          ingredientNames: recipe.ingredients.map((i) => i.name),
          calories: recipe.nutrition.calories,
          macros: recipe.nutrition.macros,
          goal: data?.goal,
          dietaryPreference: data?.dietaryPreference,
          allergies: data?.allergies,
          dailyCalories: targets.calories,
          dailyProtein: targets.protein,
        })
      : null;

  const save = (found: CatalogRecipe) => {
    const meta =
      state.status === "done"
        ? {
            sourceUrl: state.canonicalUrl ?? recipeLink(link) ?? undefined,
            sourcePlatform: state.platform,
            cookMinutes: found.prepMinutes + found.cookMinutes,
            includeInDiet,
          }
        : { includeInDiet };
    if (!saveCatalogRecipe(found, undefined, meta)) {
      Toast.show({ text: "Couldn't work out this recipe's calories, so it wasn't saved.", variant: "error" });
      return;
    }
    trackEvent("recipe_saved", { source: found.source });
    haptic.success();
    Toast.show({
      text: includeInDiet ? "Saved & ready to suggest in diet" : "Saved to your recipes",
      variant: "success",
    });
    safeGoBack(router, "/app/(tabs)/diet");
  };

  return (
    <ScreenMain edges={["bottom"]} style={styles.screen}>
      <ScreenMainScrollView hasStickyFooter safeAreaProps={{ edges: ["left", "right"], style: styles.content }}>
        <View style={styles.group}>
          {linkInfo?.canonicalUrl ? (
            <Text variant="caption" tone="textSecondary">
              {`Source: ${platformLabel(linkInfo.platform)}`}
            </Text>
          ) : null}
          <PromptField
            value={link}
            onChange={setLink}
            onSend={readLink}
            label="Recipe link"
            sendLabel="Read the link"
            placeholder="Paste a link"
            disabled={isLoading}
            isLink
          />
          {showsCaption ? (
            <>
              <TextInput
                multiline
                value={caption}
                onChangeText={setCaption}
                label="Caption or ingredients"
                placeholder="2 cups rajma, 1 onion, 2 tomatoes…"
                textAlignVertical="top"
                style={styles.caption}
              />
              <Button variant="secondary" disabled={isLoading || caption.trim() === ""} onPress={readCaption}>
                Read the caption
              </Button>
            </>
          ) : recipe ? null : (
            <Button
              variant="text"
              size="sm"
              onPress={() => {
                setWantsCaption(true);
              }}
            >
              Paste the caption instead
            </Button>
          )}
        </View>

        <RecipeMakerStatus
          state={state}
          onRetry={() => {
            if (caption.trim()) readCaption();
            else readLink();
          }}
        />

        {recipe ? (
          <>
            {state.status === "done" &&
            (state.sourceBasis === "youtube_video" ||
              state.sourceBasis === "instagram_video" ||
              state.sourceBasis === "instagram_carousel") ? (
              <View style={styles.basisRow}>
                <Text variant="caption" tone="textSecondary">
                  {state.sourceBasis === "youtube_video"
                    ? "Watched YouTube video"
                    : state.sourceBasis === "instagram_video"
                      ? "Watched Instagram Reel"
                      : "Read Instagram post"}
                </Text>
                {state.platform === "instagram" ? (
                  <Button
                    variant="text"
                    size="sm"
                    onPress={() => {
                      router.replace({
                        pathname: "/app/(workout)/import",
                        params: {
                          ...(state.canonicalUrl ? { url: state.canonicalUrl } : {}),
                          ...(caption.trim() ? { text: caption.trim() } : {}),
                        },
                      });
                    }}
                  >
                    Open as workout
                  </Button>
                ) : null}
              </View>
            ) : null}
            <Found recipe={recipe} />
            {audit ? (
              <FitCard
                verdict={audit.verdict}
                summary={audit.summary}
                flags={audit.flags}
                suggestions={audit.suggestions}
                customNote={customNote}
                onCustomNoteChange={setCustomNote}
                onCustomize={customize}
                busy={isLoading}
              />
            ) : null}
            <Surface style={styles.toggleRow}>
              <View style={styles.toggleText}>
                <Text weight="600">Suggest in my diet plan</Text>
                <Text variant="caption" tone="textSecondary">
                  Included in meal swaps and generated plans when it fits.
                </Text>
              </View>
              <Switch value={includeInDiet} onValueChange={setIncludeInDiet} />
            </Surface>
          </>
        ) : null}
      </ScreenMainScrollView>
      {recipe ? (
        <View style={styles.footer}>
          <Button
            size="lg"
            onPress={() => {
              save(recipe);
            }}
          >
            Save recipe
          </Button>
        </View>
      ) : null}
    </ScreenMain>
  );
}

function FitCard({
  verdict,
  summary,
  flags,
  suggestions,
  customNote,
  onCustomNoteChange,
  onCustomize,
  busy,
}: {
  verdict: "good_fit" | "customize" | "not_recommended";
  summary: string;
  flags: RecipeFitFlag[];
  suggestions: { preset: string; label: string; promptAddon: string }[];
  customNote: string;
  onCustomNoteChange: (val: string) => void;
  onCustomize: (addon: string) => void;
  busy: boolean;
}) {
  const { color } = useColors();
  const tone = verdict === "not_recommended" ? "danger" : verdict === "customize" ? "warning" : "success";
  return (
    <Surface style={styles.fitCard}>
      <View style={styles.foundLabel}>
        {verdict === "good_fit" ? (
          <CheckCircle2Icon size={18} color={color("success")} />
        ) : (
          <ShieldAlertIcon size={18} color={color(tone)} />
        )}
        <Text variant="headline" tone={tone}>
          {verdict === "good_fit"
            ? "Good fit for you"
            : verdict === "customize"
              ? "Worth customizing"
              : "Not a fit as written"}
        </Text>
      </View>
      <Text variant="subhead" tone="textSecondary">
        {summary}
      </Text>
      {flags.map((flag) => (
        <View key={flag.id} style={styles.flagItem}>
          <Text
            weight="700"
            variant="subhead"
            tone={flag.severity === "high" ? "danger" : flag.severity === "caution" ? "warning" : "textSecondary"}
          >
            {flag.title}
          </Text>
          <Text variant="caption" tone="textSecondary">
            {flag.detail}
          </Text>
        </View>
      ))}
      <Text variant="overline" tone="textSecondary">
        Customize to your needs
      </Text>
      <View style={styles.chips}>
        {suggestions.map((s) => (
          <Chip
            key={s.preset}
            label={s.label}
            accessibilityRole="button"
            onPress={() => {
              if (!busy) onCustomize(s.promptAddon);
            }}
          />
        ))}
      </View>
      <TextInput
        value={customNote}
        onChangeText={onCustomNoteChange}
        placeholder="e.g. Swap paneer for tofu"
        label="Custom tweak"
      />
      {customNote.trim() ? (
        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          onPress={() => {
            onCustomize(customNote.trim());
          }}
        >
          Apply my tweak
        </Button>
      ) : null}
    </Surface>
  );
}

function Found({ recipe }: { recipe: CatalogRecipe }) {
  const { color } = useColors();
  const { nutrition } = recipe;
  return (
    <>
      <View style={styles.found}>
        <View style={styles.foundLabel}>
          <CheckIcon size={14} strokeWidth={3} color={color("textSecondary")} />
          <Text variant="overline" tone="textSecondary">
            Found
          </Text>
        </View>
        <Text variant="title2" weight="800" accessibilityRole="header">
          {recipe.name}
        </Text>
        <Text variant="subhead" weight="500" tone="textSecondary">
          Check the amounts. Captions are often vague.
        </Text>
      </View>
      {nutrition ? (
        <Surface style={styles.serving}>
          <Text variant="subhead" weight="600" tone="textSecondary">
            Per serving
          </Text>
          <Text weight="800" numeric>
            {`${Math.round(nutrition.calories)} kcal · ${Math.round(nutrition.macros.protein)} g protein`}
          </Text>
        </Surface>
      ) : null}
      <CatalogRecipeBody recipe={recipe} />
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 0 },
  content: { paddingTop: space.sm, gap: space["2xl"] },
  group: { gap: space.md },
  caption: { minHeight: 72 },
  found: { gap: space.xs, paddingHorizontal: space.xs },
  foundLabel: { flexDirection: "row", alignItems: "center", gap: space.xs },
  serving: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  fitCard: { gap: space.sm },
  flagItem: { gap: 2 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  toggleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md },
  toggleText: { flex: 1, gap: 2 },
  basisRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  footer: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: space.md },
});
