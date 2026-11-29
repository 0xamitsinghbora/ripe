/**
 * Pinned FDC dataset releases used to build the bundled database.
 *
 * Pinned rather than "latest" on purpose: the asset is committed to the repo, so
 * a rebuild must produce the same bytes from the same checkout. Bumping a release
 * is a deliberate edit here, reviewed with the resulting pin diff.
 *
 * URLs follow FDC's published download pattern. Verify against
 * https://fdc.nal.usda.gov/download-datasets when bumping.
 */

import type { FoodIdentity } from "../../../shared/domain";

type FdcDataType = Extract<FoodIdentity, { source: "fdc" }>["dataType"];

export type DatasetSource = {
  /** Key used in the manifest and on the command line. */
  key: "foundation" | "srLegacy" | "survey";
  /** Human label, matching FDC's naming. */
  label: string;
  /** Release identifier recorded in the built index. */
  release: string;
  url: string;
  /** `data_type` value as it appears in the archive's `food.csv`. */
  csvDataType: string;
  /** The app's internal data type for these rows. */
  dataType: FdcDataType;
  /**
   * Which `nutrient.csv` key this archive's `food_nutrient.csv` joins on.
   *
   * Foundation and SR Legacy use FDC's own `id` (protein is 1003). The FNDDS
   * archive still uses the legacy Standard Reference `nutrient_nbr` (protein is
   * 203), so joining it on `id` silently matches nothing — every FNDDS food
   * arrives with no nutrients and gets dropped. Stated per dataset rather than
   * guessed, and `readDataset` refuses to return an empty result.
   */
  nutrientKeyColumn: "id" | "nutrient_nbr";
  /** Whether this dataset is built by default. */
  default: boolean;
};

export const DATASET_SOURCES: DatasetSource[] = [
  {
    key: "foundation",
    label: "Foundation Foods",
    release: "2026-04-30",
    url: "https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_foundation_food_csv_2026-04-30.zip",
    csvDataType: "foundation_food",
    dataType: "Foundation",
    nutrientKeyColumn: "id",
    default: true,
  },
  {
    key: "srLegacy",
    label: "SR Legacy",
    // Final release of Standard Reference; USDA will not update it further.
    release: "2018-04",
    url: "https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip",
    csvDataType: "sr_legacy_food",
    dataType: "Legacy",
    nutrientKeyColumn: "id",
    default: true,
  },
  {
    key: "survey",
    label: "FNDDS (Survey)",
    release: "2024-10-31",
    url: "https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_survey_food_csv_2024-10-31.zip",
    csvDataType: "survey_fndds_food",
    dataType: "Survey",
    nutrientKeyColumn: "nutrient_nbr",
    // Included despite being modelled rather than analysed data (already
    // discounted to 0.88 in `DATA_TYPE_WEIGHT`). Foundation and SR Legacy cover
    // raw ingredients completely but have no row at all for prepared dishes like
    // sushi, risotto, paella or guacamole. FNDDS does, and the CSV archive is
    // only ~3 MB — the download page's size column reads as though it were far
    // larger, which is misleading.
    default: true,
  },
];

/**
 * Archive supplying the shared supporting tables (`nutrient.csv`,
 * `food_category.csv`).
 *
 * Every archive from April 2023 onward bundles the supporting data, but the
 * SR Legacy archive predates that and ships without it. Taking the supporting
 * tables from one recent archive gives every dataset the same nutrient units and
 * category names.
 */
export const SUPPORTING_DATA_KEY = "foundation";

/** CSV members read out of each dataset archive. */
export const FOOD_CSV = "food.csv";
export const FOOD_NUTRIENT_CSV = "food_nutrient.csv";
export const NUTRIENT_CSV = "nutrient.csv";
export const FOOD_CATEGORY_CSV = "food_category.csv";
