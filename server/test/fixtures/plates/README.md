# Weighed Indian plates (ISS-052)

Ground truth for the photo portion eval, `npm run eval:photos` (script in
`scripts/eval-photos/`). Each plate is one folder:

```
plates/
  dal-chawal-01/
    ground-truth.json
    top.jpg        top-down
    angle45.jpg    about 45°
```

## Making a plate

1. Weigh every food on its own on a kitchen scale (tare the katori or plate
   first), in grams. Weigh oil or ghee added on top separately if you can.
2. Serve as you normally would: steel thali, katoris, home or canteen light.
3. Take one photo from straight above and one at about 45°, the whole plate
   in frame. JPEG, PNG or WebP.
4. Write `ground-truth.json`:

```json
{
  "id": "dal-chawal-01",
  "cuisine": "north",
  "light": "home",
  "photos": ["top.jpg", "angle45.jpg"],
  "foods": [
    { "name": "Dal tadka", "grams": 180, "container": "katori" },
    { "name": "Steamed rice", "aliases": ["chawal", "plain rice"], "grams": 200, "container": "plate" },
    { "name": "Roti", "grams": 80, "kcal": 238 }
  ]
}
```

- `id`: the folder name.
- `cuisine`: `north`, `south`, `east`, `west`, `gujarati`, `bengali`… The target is 30+ plates over at least 4 cuisines.
- `aliases`: other names the app may use for the food. A reported food pairs with the weighed one it shares the most words with.
- `kcal` (optional): only from a label or a lab value. Left out, true kcal is worked out from the app's own kcal per gram, so the kcal error then measures the portion only, not the food's identity.

## Reading the results

Per photo, the script prints grams and kcal error for the plate, missed foods
(weighed but not reported) and extras (reported but not weighed). The summary
gives mean and median error per plate and per food, the share of missed foods,
latency, and tokens per photo. Add `--input-price` and `--output-price` (USD
per million tokens, from the provider's price page) to get cost per photo.

Each run is saved to `scripts/eval-photos/results/<date>-<model>.json`. Run it
before and after a prompt, model or `PHOTO_SCALE_PORTIONS` change.
