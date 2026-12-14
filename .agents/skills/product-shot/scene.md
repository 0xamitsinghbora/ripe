# Scene reference

One JSON file is one shot. `shot.mjs` reads it; relative paths resolve from the scene's folder.

```bash
node shot.mjs scene.json [--draft] [--at <seconds>] [--reuse]
```

- `--draft`: half size, 30fps. Use it for every look-and-fix round.
- `--at 3`: a still at 3 seconds. For a video scene it writes `name@3s.png` beside the video.
- `--reuse`: skip recapturing live layers whose PNG is already in `<output>.layers/`. Use it while you only change the camera.

## Top level

| Field | Default | Meaning |
|---|---|---|
| `output` | `out/shot.png` | `.png` or `.jpg` renders a still (at the end of `motion`, or `--at`); `.mp4` renders the motion. |
| `width` | 2560 still, 1920 video | Output width in pixels. |
| `aspect` | `"16:9"` | `"4:5"`, `"1:1"`, `"9:16"`… The design space is 1280 wide at any output size, so blur, grain and perspective look the same at every size. |
| `ground` | `"black"` | `"black"`, `"spot"` (lit centre), `"folds"` (soft abstract light), `"paper"` (light grey) or `{ "kind": "image", "src": "bg.jpg", "blur": 20, "dim": 0.3 }`. Any of them takes `"color"`. |
| `tone` | from ground | `"dark"` or `"light"`; sets grain blend, light falloff and the colour scheme live layers are captured in. |
| `camera` | `"hero"` | A preset name, or `{ "preset": "detail", …overrides }`. See Camera. |
| `perspective` | from preset | Design px. Lower converges harder. |
| `depth` | on | `false`, or `{ "blur": 5, "band": 0.2, "falloff": 0.22, "near": …, "far": … }`. `band`, `falloff`, `near` and `far` are fractions of the frame height; `near` and `far` set the in-focus half-band on each side separately. |
| `light` | on | `false`, or `{ "far": 0.55, "near": 0.3 }`: darkening towards the far and near edges. |
| `grain` | 0.09 dark, 0.07 light | Opacity of the grain layer. |
| `vignette` | 0.55 | Strength of the edge darkening. |
| `saturation` | 0.85 | 0 is monochrome. |
| `seed` | 7 | Changes the `folds` pattern and the grain sequence. |
| `layers` | required | What sits on the plane, bottom first. |
| `motion` | none | Camera move and timing, for video. |

## Camera

| Preset | tilt | yaw | roll | zoom | For |
|---|---|---|---|---|---|
| `hero` | 48 | -34 | -4 | 0.9 | The feature's surface, wide |
| `detail` | 44 | -30 | -4 | 1.9 | One control or panel |
| `low` | 60 | -38 | -2 | 1.6 | Grazing angle, strong depth |
| `mirror` | 48 | 34 | 4 | 0.9 | `hero` turned the other way, for a subject on the left |
| `top` | 18 | -24 | 0 | 1.1 | Nearly overhead; paper and objects |
| `flat` | 0 | 0 | 0 | 0.72 | Face-on card on a ground |

Override any of `tilt`, `yaw`, `roll`, `zoom`, `perspective`, plus:

- `focus`: where the camera aims and the sharp band passes through. A layer id (`"menu"`), `{ "layer": "app", "x": 0.3, "y": 0.6 }` (fractions of that layer) or `[x, y]` in plane px. Default: the plane's centre.
- `x`, `y`: shift the focus point off the frame centre, in percent of the frame (`"x": -10` puts it left of centre). The band follows it.

`zoom` is plane px to design px: 1 shows a 1280-wide capture roughly frame-wide, before perspective.

## Layers

```json
{ "id": "app", "src": "http://localhost:3000/subscriptions", "select": "main", "radius": 12 }
```

| Field | Meaning |
|---|---|
| `id` | Name for `focus` and for the captured file. |
| `src` | A URL or `.html` file (captured live), an image (`.png`, `.jpg`, `.webp`), or a clip (`.mp4`, `.mov`, `.webm`). |
| `select` | Live capture: the element to capture. Without it, the whole viewport (or `clip`). |
| `clip` | Live capture: `{ "x", "y", "width", "height" }` in page px, instead of `select`. |
| `viewport` | Live capture: `{ "width": 1440, "height": 900 }` by default. This sets the layout, not the sharpness. |
| `scale` | Live capture: device pixel ratio, auto-sized to the closest zoom (2 to 6). Image or clip: its pixel density, 2 by default (a Retina screenshot). |
| `theme` | Live capture: `"dark"` or `"light"`; defaults to the scene's tone. |
| `setup` | Live capture: steps before the shot, `{ "do": "click" | "hover" | "type" | "press" | "wait" | "eval", … }` with `to`, `text`, `key`, `ms`, `js`. |
| `css` | Live capture: a stylesheet to add (hide a banner, force a state). |
| `hide` | Live capture: selectors to hide. |
| `settle` | Live capture: ms to wait before the shot (400). Animations are finished first. |
| `x`, `y` | Position on the plane in plane px. Live layers default to where they sat on the page relative to the first layer, so a menu captured open lands over its trigger. Others default to 0. |
| `width`, `height` | CSS size on the plane; defaults to the capture's size. Give `width` alone to keep the ratio. |
| `z` | Height above the plane. 20 to 60 for a raised menu or panel. |
| `radius` | Corner radius in plane px, to match the window or popover. |
| `shadow` | `false` to drop the cast shadow of a raised layer. |
| `opacity` | 1 by default. |
| `enter` | Video: `{ "at": 1.2, "ms": 700, "from": { "z": 0, "opacity": 0, "x": 0, "y": 12 } }`. The layer arrives from `from` to its resting state. |
| `start`, `rate`, `loop` | Clips: when the clip starts on the scene's clock, its speed, and whether it loops (default) or holds its last frame. |

The plane is the union of all layers. Capture the whole surface as the first layer; it is what bleeds off the frame.

## Motion

```json
"motion": { "seconds": 6, "fps": 60, "ease": "drift", "to": { "zoom": 1.3, "yaw": -28, "focus": "menu" } }
```

The camera moves from `camera` to `to` over `seconds`. `to` takes any camera field, including `focus` and `preset`. Eases: `drift` (long settle, default), `inOut`, `out` and `linear`. A still of a motion scene is taken at the end unless `--at` says otherwise.

## Errors

- **no element matches**: the selector is wrong, or the element appears only after a `setup` step.
- **Could not load … (no H.264)**: clip layers need Google Chrome installed; Playwright's bundled Chromium can't decode H.264.
- **Can't read the size**: use PNG, JPEG or WebP, or give `width` and `height`.
- **Text soft inside the sharp band**: the layer has fewer pixels than the zoom asks for. Raise `scale`, or for screenshots, take them on a Retina display.
