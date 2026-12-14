# FDC Food Database Build Pipeline

Builds the FDC (USDA FoodData Central) food database the server loads at
startup. It backs every nutrient lookup: recognized photos, typed
descriptions, corrections and catalog dishes. Run these from `server/`.

## Refresh workflow

FDC publishes new releases roughly twice a year. To update:

1. **Bump the source URLs** in `scripts/food-db/sources.ts`. Check
   https://fdc.nal.usda.gov/download-datasets for the latest release of each
   dataset (Foundation, SR Legacy, FNDDS).

2. **Build the database:**
   ```
   npm run food-db:build
   ```
   Downloads the CSVs (cached in `.food-db-cache/`), joins/filters/projects them,
   and writes `data/food/fdc-nutrients.bin`, `data/food/fdc-index.bin`, and
   `data/food/fdc-manifest.json`.

3. **Regenerate pins:**
   ```
   npm run food-db:pins -- --write
   ```
   Resolves every food catalog query against the new database and writes
   `src/food/fdc/queryPins.ts`. Review the diff — a changed pin means a food now
   resolves to different nutrients.

4. **Verify against the live API** (optional, requires a free FDC API key):
   ```
   FDC_API_KEY=your_key npm run food-db:verify
   ```
   Compares local resolutions against the live FDC API and reports divergences.
   Row divergences where local ranking picks a better row are expected and become
   manual pins in `pinCatalog.ts`.

5. **Review and commit.** Check the manifest for expected row counts, inspect any
   pin changes, and commit the updated assets.

## Scripts

| Script | Command | Purpose |
|--------|---------|---------|
| `build.ts` | `npm run food-db:build` | Build the binary database assets from FDC CSVs |
| `pinCatalog.ts` | `npm run food-db:pins` | Resolve catalog queries to FDC rows (report or `--write`) |
| `verify.ts` | `npm run food-db:verify` | Compare local lookups against the live FDC API |
| `inspect.ts` | `npm run food-db:inspect -- "query"` | Look up a food or fdcId in the built database |
| `archive.ts` | (used by build) | Download and cache FDC release ZIPs |
| `sources.ts` | (config) | Pinned dataset release URLs and metadata |
| `csv.ts` | (used by build) | CSV streaming parser |
| `zip.ts` | (used by build) | ZIP extraction |
| `loadBuilt.ts` | (shared) | Loads built assets for scripts |
| `peek.ts` | (debugging) | Raw binary inspection |
| `listEntries.ts` | (debugging) | List all catalog entries and their pins |

## Assets produced

| File | Contents |
|------|----------|
| `data/food/fdc-nutrients.bin` | Binary nutrient block — Float32 array, 68 nutrients per row |
| `data/food/fdc-index.bin` | JSON text index — names, tokens, categories, fdcIds |
| `data/food/fdc-manifest.json` | Metadata — format version, release dates, row count |

## Data sources

- **Foundation Foods** — Lab-analysed whole foods (fruits, vegetables, meats, etc.)
- **SR Legacy** — The final release of USDA's Standard Reference database
- **Survey (FNDDS)** — Prepared/mixed foods from dietary surveys

All data is published by USDA into the public domain under CC0 1.0.
