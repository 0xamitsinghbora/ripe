import { Asset } from "expo-asset";
import { File } from "expo-file-system";

import { FOOD_CATALOG } from "./foodCatalog";

/**
 * Pre-computed CLIP text embeddings for the food catalog.
 *
 * Built at compile time by `npm run vision:build` and shipped as an APK asset.
 * No text encoder runs on device — the ~65 MB model download that used to happen
 * on first launch is gone entirely.
 */

// Static require so Metro bundles the .f32 file as an asset.
/* eslint-disable @typescript-eslint/no-require-imports */
const EMBEDDINGS_ASSET = require("../../assets/vision/catalog-embeddings.f32") as number;
/* eslint-enable @typescript-eslint/no-require-imports */

export type CatalogEmbeddings = {
  matrix: Float32Array;
  dim: number;
  count: number;
};

async function load(): Promise<CatalogEmbeddings> {
  const asset = Asset.fromModule(EMBEDDINGS_ASSET);
  if (!asset.localUri) await asset.downloadAsync();
  const uri = asset.localUri ?? asset.uri;
  if (!uri) throw new Error("Catalog embeddings asset has no local URI");

  const bytes = await new File(uri).bytes();
  const aligned = new Uint8Array(bytes).buffer;
  const matrix = new Float32Array(aligned);

  const count = FOOD_CATALOG.length;
  if (matrix.length === 0 || matrix.length % count !== 0) {
    throw new Error(
      `Catalog embeddings size mismatch: ${String(matrix.length)} floats for ${String(count)} entries. Rebuild with "npm run vision:build".`
    );
  }

  return { matrix, dim: matrix.length / count, count };
}

let pending: Promise<CatalogEmbeddings> | null = null;

export default function getCatalogEmbeddings(): Promise<CatalogEmbeddings> {
  pending ??= load().catch((error: unknown) => {
    pending = null;
    throw error;
  });
  return pending;
}
