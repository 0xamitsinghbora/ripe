---
name: product-shot
description: Turns real product screens into launch stills and clips, laid back in 3D and cropped hard, with a sharp band through the feature, raised menus, grain and light falloff.
---

# Product shot

This skill makes the images and clips that announce a feature. It lays the product's real interface on a plane in 3D and photographs it, so one feature is sharp and the rest becomes context.

## A photograph of one feature, not a screenshot

A screenshot shows a screen. A product shot shows one feature: the camera picks it, the lens softens everything else and the finish reads as photographed.

The numbers in [look.md](look.md) are the default. A brand with its own launch style keeps it, and the scene file holds every value.

Use it when the user wants to announce, launch or show off a feature. It also fits a request for launch shots, a post, a hero image or a tilted product shot. Recording an interaction as it happens belongs to `package-my-work`, whose clips this skill can stage. Writing the post's words belongs to `prose`.

## What the scripts need

[shot.mjs](shot.mjs) needs `playwright-core`, resolved from the current project or this skill's folder (`npm i playwright-core` in either). It drives installed Chrome, or Playwright's Chromium when Chrome is missing.

Video and clip layers need `ffmpeg` on the path. Clips are re-encoded to WebM, so any Chromium plays them. Rendering uses the GPU where there is one and falls back to software by itself.

Never add either to the user's project without asking.

## 1. Write the post before the pictures

Finish the sentence "this post announces that ___". Then list the set: one hero showing the feature in context, then one to three details. Pictures made before the sentence are `product-shot-post-first`.

Each shot has one subject. A detail holding the filter menu and the side panel is two shots, `product-shot-one-subject`.

## 2. Put the product in its best state

Find where the feature runs and read its source for selectors. Use dark mode unless the brand is light.

Fill it with data that reads as real: "Relay Systems, Pro, Nov 14". "Test User 1" and rows of "$0.00" are `product-shot-real-data`.

Capture live from the running page whenever it can be served to a browser. Live layers stay sharp at any zoom and a menu captured open lands over its trigger. A 1x screenshot pushed to 2x zoom is `product-shot-live-capture`. A native app takes Retina screenshots cropped to the window, or a `package-my-work` clip.

## 3. Write one scene per shot

[scene.md](scene.md) has the format. Start from the closest scene in `examples/`, which all run against [examples/fixture.html](examples/fixture.html):

| Shot | Scene | What it shows |
| --- | --- | --- |
| Hero | [examples/hero.json](examples/hero.json) | The surface laid back and cropped, focus on the feature's region |
| Detail | [examples/detail-menu.json](examples/detail-menu.json) | A menu captured open, raised above the plane, the camera pushed in |
| Motion | [examples/menu-rises.json](examples/menu-rises.json) | The detail as a 6-second drift with the menu rising out of the plane |
| Card | [examples/card-on-folds.json](examples/card-on-folds.json) | A card face-on over soft monochrome light |
| Clip | [examples/clip-on-plane.json](examples/clip-on-plane.json) | A recorded interaction playing on the plane while the camera drifts |

The clip scene needs its recording first. From `examples/`, run `node <package-my-work>/record.mjs sort-menu.plan.json`.

Zoom until the plane runs off two or three edges of the frame. A whole window floating in black with air on four sides is `product-shot-bleed`.

Aim `focus` at the thing being announced, so the sharp band passes through its words. A sharp band across empty rows while the feature sits in the blur is `product-shot-focus-subject`.

Raise only what is new: one layer at `z` 20 to 60. Three raised layers is `product-shot-lift-one`, since everything floating means nothing is.

Keep the frame monochrome. Colour appears only where the product uses it as a signal, such as a failed payment in red. A colourful interface at full saturation on black is `product-shot-monochrome`; lower `saturation` to 0.6 to 0.8.

Keep one camera family across the set: one preset family, one ground, one grain. A hero on black beside a detail on folds is `product-shot-one-family`.

## 4. Draft, look and fix

```bash
node <skill>/shot.mjs scene.json --draft          # half size, seconds
node <skill>/shot.mjs scene.json --draft --at 3   # a still from a video scene
```

Read every draft still against Review in [look.md](look.md) before the final render. A final render nobody looked at as a draft is `product-shot-draft-and-look`.

For video, read a contact sheet from [sheet.mjs](sheet.mjs): `node <skill>/sheet.mjs out/clip.mp4 1`. Give a video one camera move and at most two entrances. A spin, a pan and a zoom in one clip is `product-shot-one-camera-move`.

## 5. Render and deliver

Render without `--draft`. Stills take seconds. Video takes about 15 seconds per second of 1080p60 on a laptop GPU, so run it in the background.

Deliver stills for X as JPEG at 2560 x 1440. Grain makes PNGs large and X recompresses anything over 5MB. A 9MB PNG upload is `product-shot-jpeg-for-x`.

A post with two to four images crops each one in the grid. Keep the subject in the middle third. A subject at the frame's edge, cut by the grid, is `product-shot-middle-third`.

Name files for what they show, in posting order, with their scenes beside them. Then draft the post: the feature's name, one sentence on what changed and a list of what it now does. "We're excited to announce" with hashtags is `product-shot-post-shape`.

## The pair

Every check is a pair. The broken line sits beside the line that replaces it.

| Rule | Broken | Replacement | Severity |
| --- | --- | --- | --- |
| `product-shot-post-first` | Five shots rendered, then "what should the post say?" | "This post announces that subscriptions have a timeline", then a hero and two details | `MEDIUM` |
| `product-shot-one-subject` | One detail with the filter menu and the side panel | One detail for the filter menu, one for the side panel | `MEDIUM` |
| `product-shot-real-data` | Rows of "Test User 1" and "$0.00" | "Relay Systems, Pro, Nov 14" and amounts that add up | `HIGH` |
| `product-shot-live-capture` | A 1x screenshot as the layer of a 2x zoom | `"src": "http://localhost:3000/subscriptions"` captured live | `MEDIUM` |
| `product-shot-bleed` | The whole window centred in black with air on four sides | `"zoom": 1.5` with the plane off three edges | `HIGH` |
| `product-shot-focus-subject` | The sharp band across empty rows, the new menu blurred | `"focus": { "layer": "menu" }` | `HIGH` |
| `product-shot-lift-one` | The menu, the toast and the sidebar all at `z` 40 | The menu alone at `z` 36 | `MEDIUM` |
| `product-shot-monochrome` | A photo grid at full saturation on black | `"saturation": 0.7` with red kept for the failed payment | `MEDIUM` |
| `product-shot-one-family` | The hero on `black` with `hero`, the detail on `folds` with `flat` | Every shot on `black` with `hero` or `detail` | `LOW` |
| `product-shot-draft-and-look` | A final render sent without a draft still read | `--draft`, the still read against Review, then the final | `HIGH` |
| `product-shot-one-camera-move` | A spin, a pan and a zoom in one 6-second clip | `"to": { "zoom": 1.7, "yaw": -26 }` over 6 seconds | `MEDIUM` |
| `product-shot-jpeg-for-x` | `hero.png` at 9MB | `hero.jpg` at 2560 x 1440 | `LOW` |
| `product-shot-middle-third` | The subject at the frame's right edge, cut in the grid | The subject inside the middle third | `LOW` |
| `product-shot-post-shape` | "We're excited to announce our new feature! #launch" | "Introducing the Subscriptions Timeline", one sentence, then what it tracks | `LOW` |

## Reporting

**Severity.** Each rule's level is in its pair row. `HIGH` breaks behaviour or loses work, `MEDIUM` is visible and inconsistent and `LOW` is polish. When two levels fit, take the higher one and say why.

**Format.** One finding per root cause, citing the scene or the shot when no line applies:

```
scene.json:4 - [rule-id] what is wrong
shot 2 - [rule-id] what is wrong
```

Then the files in posting order, each with its size and what it shows. Mark every shot whose still you did not read as `Not verified`.
