import getCatalogEmbeddings from "./catalogEmbeddings";
import { getImageEncoder } from "./clipModels";
import { FOOD_CATALOG, type CatalogEntry } from "./foodCatalog";
import { dotRow, normalize } from "./vectors";

/**
 * On-device food identification from a photo.
 *
 * Encodes the image with CLIP and ranks it against the food catalog's text
 * embeddings. Entirely local: no LLM, no upload, no API call. The nutrient
 * lookup happens afterwards from the bundled FDC database.
 */

export type FoodMatch = {
  entry: CatalogEntry;
  /** Cosine similarity, roughly 0.15 (unrelated) to 0.4 (strong match). */
  score: number;
};

export type FoodIdentification = {
  /** Best-first matches above `MIN_SIMILARITY`; empty when nothing qualifies. */
  matches: FoodMatch[];
  /** Gap between the best and second-best score. */
  margin: number;
  /**
   * Whether the best match is more than a near-tie ahead of the runner-up.
   *
   * Read this narrowly: it does **not** predict correctness. Device testing
   * across 17 photos found no usable separation — correct answers had margins
   * from 0.003 to 0.048, and one confidently wrong answer scored 0.034. Neither
   * absolute similarity nor margin distinguishes right from wrong for this
   * model.
   *
   * It is still worth exposing, because a near-tie means the runner-up is a
   * genuine contender and the UI should put the alternatives in front of the
   * user rather than burying them.
   */
  isConfident: boolean;
};

/**
 * Similarity floor for a usable match. Tuned to reject photos with no food in
 * them, not to separate close foods — ranking handles that.
 */
export const MIN_SIMILARITY = 0.22;

/**
 * Lead over the runner-up below which the two are treated as a near-tie.
 *
 * Deliberately low. At 0.03 it flagged 13 of 17 test photos, including most of
 * the correct ones, which makes the signal noise.
 */
export const MIN_MARGIN = 0.02;

/** How many alternatives to return alongside the best match. */
const TOP_K = 4;

/**
 * Similarity multiplier applied to raw-ingredient entries.
 *
 * Raw and cooked forms of dry staples look nearly identical to CLIP — a bowl of
 * cooked white rice and a pile of dry rice are both white grainy masses — but
 * their nutrition per gram is very different, and the raw entry carries a
 * dry-weight portion that badly overstates calories (a cooked rice bowl scored
 * as 90 g of dry rice, 323 kcal instead of ~205). Raw entries only win when
 * clearly ahead, so a genuinely raw photo (pink chicken, egg in shell) still
 * matches while ambiguous cooked photos default to the prepared entry.
 */
const RAW_INGREDIENT_BIAS = 0.92;

/**
 * Identifies the food in a photo.
 *
 * @param imageUri Local file URI of the photo.
 * @returns The ranked matches plus a confidence signal. The first match is the
 *   app's answer; the rest are one-tap alternatives.
 */
export default async function identifyFood(
  imageUri: string
): Promise<FoodIdentification> {
  const [encoder, catalog] = await Promise.all([
    getImageEncoder(),
    getCatalogEmbeddings(),
  ]);

  const raw = await encoder.forward(imageUri);
  const query = normalize(new Float32Array(raw));

  const scored: FoodMatch[] = FOOD_CATALOG.map((entry, row) => {
    const raw = dotRow(catalog.matrix, row, catalog.dim, query);
    const score = entry.kind === "ingredient" ? raw * RAW_INGREDIENT_BIAS : raw;
    return { entry, score };
  });

  const ranked = scored.sort((a, b) => b.score - a.score);
  const matches = ranked
    .slice(0, TOP_K)
    .filter((match) => match.score >= MIN_SIMILARITY);

  const margin =
    ranked.length > 1 ? ranked[0].score - ranked[1].score : ranked[0]?.score ?? 0;

  return {
    matches,
    margin,
    isConfident: matches.length > 0 && margin >= MIN_MARGIN,
  };
}

/**
 * Warms up the recognizer.
 *
 * Call this when the camera opens so the model load and asset read happen
 * while the user is framing the shot, not after they press the shutter.
 */
export async function prepareFoodRecognition(
  onProgress?: (progress: number) => void
): Promise<void> {
  await Promise.all([getImageEncoder(onProgress), getCatalogEmbeddings()]);
}
