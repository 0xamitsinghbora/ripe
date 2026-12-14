# The look, in numbers

The grammar of the best feature announcements: a dark product laid back on a table, one feature sharp, the rest soft, finished like film. These are the defaults `shot.mjs` starts from.

## Three modes

| Mode | Ground | Camera | Use for |
|---|---|---|---|
| **Tilted plane** (default) | `black`, or `spot` for a lit centre | `hero`, `detail`, `low` | Feature announcements: a table, a timeline, a list, a canvas, a menu |
| **Card on folds** | `folds` (soft monochrome light, like out-of-focus fabric) | `flat`, zoom so the card fills about 60% of the width | A dashboard card, a terminal, an invoice, a compact panel |
| **Paper** | `paper` (light grey with grain) | `flat` or `top` | Several small objects (chips, cards, a receipt) around a headline; brand moments |

A set stays in one mode.

## Tilted plane

- **Camera.** Tilt 40 to 60 degrees, yaw 25 to 40 degrees (negative: rows rise to the right, which reads as forward), roll within 6 degrees. Perspective 1300 to 1600 design px: enough convergence to feel like a lens, not a fisheye. The presets hold these.
- **Crop.** The plane runs off at least two edges, usually three. The window's own corner may show once, as the near or far corner, to say "this is an app". The hero shows a region, never the whole window with air around it.
- **Focus.** A sharp band about 20% of the frame deep through the subject (`depth.band` 0.15 to 0.25), falling off over another 20% (`falloff`) to a blur of 4 to 7 design px. The band crosses the frame; the subject's words are inside it. Near blur (bottom of the frame) can be stronger than far blur, as on a real lens close up.
- **Raised layers.** One per shot, 20 to 60px above the plane. It casts a shadow on the UI below, offset away from the light. It keeps its real position over its trigger.
- **Light.** Falls off towards the far edge (`light.far` 0.4 to 0.6 on dark) and a little at the near edge. The subject sits in the brightest part.
- **Grain and vignette.** Grain 0.07 to 0.11 on dark grounds: visible at 100%, invisible at feed size, changing every frame in video. Vignette 0.4 to 0.6.

## Colour and content

- The product in dark mode on a near-black ground (`#070707` to `#0b0b0b`). White and three greys carry everything.
- Colour is a signal the product already uses: one or two hues (a red failed bar, an amber trial), at most. If the UI is colourful by nature (a grid of photos), lower `saturation` to 0.6 to 0.8 so the chrome still leads; 0 for a strict monochrome set.
- Real words, realistic density: company names, plans, dates, amounts that add up. Fake data that looks fake ("Lorem", "Test 1", "$0.00" everywhere) breaks the photograph faster than any lighting.
- A light UI on a black ground glows. Use the product's dark mode, the `paper` ground or `spot` with a lower `light.far`.

## Video

- 5 to 8 seconds, 60fps, no sound needed.
- One camera move: a slow drift with a long settle (the default `drift` ease), changing zoom by 10 to 20% and yaw or tilt by 4 to 8 degrees. Never a spin, never two moves.
- At most two things happen: a menu rises out of the plane, a panel slides in, a clip plays on the plane. Each enters with `enter` at a readable moment (after the first second) and holds.
- The last frame is a poster: everything settled, the subject sharp.

## The set

- One hero and one to three details, same mode, same ground, same preset family, same grain.
- 16:9 at 2560 × 1440 for images (X shows a single 16:9 uncropped and serves 2048 wide); video 1920 × 1080.
- In a two-to-four image post X crops each one in the grid. Keep the subject inside the middle third so the crop still says what it is.

## Review

Look at the still at full size and at feed size (about 600px wide). In order:

1. **Subject.** Is the announced thing in the sharp band, and are its words readable at feed size? If not: move `focus`, widen `band` or zoom in.
2. **Crop.** Does the plane bleed off two or more edges? A whole window floating in black is a screenshot on a tablecloth.
3. **Dead space.** Black is fine where the light falls off; a quarter of the frame of nothing next to the subject is not. Shift with `x`/`y` (percent of the frame) or change yaw.
4. **Lift.** One raised layer, over its trigger, its shadow on the UI and not floating off into the ground.
5. **Sharpness.** Text in the band crisp at 100%. Soft means the capture was too small for the zoom: raise the layer's `scale` (live capture) or use a bigger screenshot.
6. **Colour.** Count the hues. More than two that aren't product signals: lower `saturation`.
7. **Finish.** Grain visible at 100%, not at feed size. No banding in the vignette (grain hides it; if it shows, raise grain a little).
8. **Set.** Line the images up side by side: same family, different subjects, nothing repeated.
