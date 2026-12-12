# Indian food database build

Builds `data/food/india-foods.json`, the Indian food database that meal
logging resolves against before USDA FDC (see
`docs/adr/0002-food-tables-not-model-estimates.md`). Run from `server/`:

```
npm run india-foods:build
```

It reads the CSVs in `sources/` and the bundled FDC database (for USDA amino
acid stand-ins), so `npm run food-db:build` must have been run first.

## Sources

| File | Source | Contents |
|---|---|---|
| `sources/ifct2017_compositions.csv` | Longvah T. et al., *Indian Food Composition Tables 2017*, National Institute of Nutrition (ICMR), Hyderabad. Machine-readable copy from the npm package `@ifct2017/compositions`. | 542 raw foods, all nutrients in g per 100 g, including amino acids. |
| `sources/indb_indb.csv` | Vispute S. et al., *Indian Nutrient Databank (INDB)*, Curr Dev Nutr 2024. [github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-](https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-) (`INDB.xlsx`). | 1014 recipes per 100 g as eaten, plus a standard serving. No amino acids. |
| `sources/indb_recipes.csv` | Same repository (`recipes.xlsx`). | Each recipe's ingredients, amounts and food codes. |
| `sources/indb_uk_fct.csv`, `sources/indb_us_fct.csv` | Same repository. UK CoFID 2021 and USDA FDC values for ingredients IFCT lacks. | Used for ingredient protein and fat. |

**Terms.** IFCT 2017 is published by ICMR-NIN; the npm copy is MIT-licensed
code around NIN's data. The INDB paper is open access, but its repository
names no licence. Confirm both with their publishers before a commercial
launch.

## What the build does

1. **IFCT foods** are mapped to `FdcRawNutrients` names. Carbohydrate gets
   fibre added (IFCT gives available carbohydrate; FDC counts fibre), and
   vitamin A RAE is computed from retinol and carotenoids. Grains, pulses,
   meat and fish are analysed raw and are flagged `raw`: the matcher only
   offers them when a query says raw, dry or flour.
2. **INDB recipes** are mapped the same way (mg and µg to g).
3. **Amino acids for INDB recipes**: each ingredient's measured amino acids
   per gram of protein (IFCT, or the USDA SR Legacy stand-in in
   `srStandIns.ts` for UK/US ingredients) are weighted by the protein it
   brings and applied to the recipe's protein. Each amino acid is kept only
   where ingredients with measured values carry half the recipe's protein or
   more (`aminoCoverage`).
4. **Deep-frying oil**: INDB counts the whole pan of frying oil as eaten
   (its poori is 738 kcal and 78 g fat per 100 g). Where a recipe has 100 g
   or more of frying medium, only `ABSORBED_OIL_SHARE` (15%) of the food's
   own weight is kept as oil; the rest, with its fat, fatty acids, energy and
   vitamins E and K, is removed, and the recipe's weight (from INDB's own fat
   balance) shrinks by it. Recipes whose numbers don't add up are left as
   INDB has them and listed in the build output.

## Updating

1. Download the INDB spreadsheets (`INDB.xlsx`, `recipes.xlsx`,
   `UK_fct.xlsx`, `US_fct.xlsx`) and `@ifct2017/compositions` (`npm pack`,
   then take `package/index.csv`).
2. `python scripts/india-foods/extract.py <indb_dir> <ifct_index_csv>`
   (needs `openpyxl`).
3. `npm run india-foods:build`.
4. Run `npm test`: `test/indiaFoods.test.ts` pins what common names resolve
   to. Review `src/food/india/aliases.ts` if INDB codes changed.
5. Commit the sources and `data/food/india-foods.json` (`data/` is
   gitignored, so `git add -f` it).
