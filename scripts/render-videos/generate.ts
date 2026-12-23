/**
 * Renders clean, watermark-free, Ripe-branded beginner exercise guide videos
 * (.webm VP9, 1280x720) plus YouTube-ready titles, descriptions, tags,
 * custom thumbnails, and videos/MANIFEST.md.
 *
 * Uses Playwright's locally cached Chromium headless shell + ffmpeg-win64.exe
 * + Python Pillow (zero extra npm deps).
 *
 * Usage:
 *   npx tsx scripts/render-videos/generate.ts --ids ex-leg-press,ex-lat-pulldown
 *   npx tsx scripts/render-videos/generate.ts --group machines
 *   npx tsx scripts/render-videos/generate.ts --all
 *   npx tsx scripts/render-videos/generate.ts --metadata-only --all
 */

import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { BACK_MUSCLE_PATHS, BODY_BASE_PATH, BODY_VIEWBOX, FRONT_MUSCLE_PATHS } from "@/components/workout/session/musclePaths";
import { exerciseCues, feelItIn } from "@/lib/workout/exerciseGuide";
import { getMachineSpotGuide } from "@/lib/workout/exerciseMachineGuide";
import { getMuscleHighlight } from "@/lib/workout/muscleHighlight";
import { EXERCISE_LIBRARY, type LibraryExercise, type Muscle } from "@/shared/planning/exerciseLibrary";

const WIDTH = 1280;
const HEIGHT = 720;
const FPS = 15;
const FADE_SEC = 0.35;
const VIDEOS_DIR = resolve(process.cwd(), "videos");
const TMP_DIR = join(VIDEOS_DIR, "_tmp");

type SlideKey = "spot" | "setup" | "cue1" | "cue2" | "cue3" | "feel";

function findPlaywrightBinary(prefix: string, filename: string): string {
  const localAppData = process.env.LOCALAPPDATA ?? "";
  const root = join(localAppData, "ms-playwright");
  if (!existsSync(root)) throw new Error(`Playwright cache not found at ${root}`);
  const dirs = readdirSync(root).filter((d) => d.startsWith(prefix)).sort().reverse();
  for (const dir of dirs) {
    const stack = [join(root, dir)];
    while (stack.length > 0) {
      const cur = stack.pop();
      if (!cur) continue;
      for (const entry of readdirSync(cur, { withFileTypes: true })) {
        const full = join(cur, entry.name);
        if (entry.isDirectory()) stack.push(full);
        else if (entry.name.toLowerCase() === filename.toLowerCase()) return full;
      }
    }
  }
  throw new Error(`Could not find ${filename} under ${root}/${prefix}*`);
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function bodySvg(
  label: string,
  paths: Partial<Record<Muscle, readonly string[]>>,
  primary: readonly Muscle[],
  secondary: readonly Muscle[],
): string {
  const base = `<path d="${BODY_BASE_PATH}" fill="#E6E5E0" stroke="#D2D1CB" stroke-width="1.2"/>`;
  const sec = secondary
    .flatMap((m) => paths[m] ?? [])
    .map((d) => `<path d="${d}" fill="#A086D2" fill-opacity="0.42"/>`)
    .join("");
  const pri = primary
    .flatMap((m) => paths[m] ?? [])
    .map((d) => `<path d="${d}" fill="#A086D2" fill-opacity="1"/>`)
    .join("");
  return `
    <div class="figure">
      <svg width="118" height="212" viewBox="${BODY_VIEWBOX}" xmlns="http://www.w3.org/2000/svg">
        ${base}${sec}${pri}
      </svg>
      <div class="fig-label">${escapeHtml(label)}</div>
    </div>`;
}

function renderMusclePanel(ex: LibraryExercise): string {
  const h = getMuscleHighlight(ex.id);
  if (!h) {
    return `
      <div class="muscle-card empty">
        <div class="eyebrow">Full-body conditioning</div>
        <div class="feel-big">Steady pace</div>
        <div class="muted">Focus on smooth breathing and controlled movement.</div>
      </div>`;
  }
  const feel = feelItIn(ex.id);
  const front = bodySvg("Front", FRONT_MUSCLE_PATHS, h.primary, h.secondary);
  const back = bodySvg("Back", BACK_MUSCLE_PATHS, h.primary, h.secondary);
  return `
    <div class="muscle-card">
      <div class="eyebrow">Target muscles</div>
      <div class="figures">${front}${back}</div>
      <div class="feel-text">${escapeHtml(feel)}</div>
      <div class="legend">
        <span><i class="dot primary"></i>Primary</span>
        <span><i class="dot secondary"></i>Secondary</span>
      </div>
    </div>`;
}

function equipmentLabel(ex: LibraryExercise): string {
  return ex.equipment.map((e) => e.charAt(0).toUpperCase() + e.slice(1)).join(" · ");
}

function buildSlideHtml(ex: LibraryExercise, slide: SlideKey, progressPct: number): string {
  const guide = getMachineSpotGuide(ex.id);
  const cues = exerciseCues(ex.id);
  const feel = feelItIn(ex.id);
  const activeCueIdx = slide === "cue1" ? 0 : slide === "cue2" ? 1 : slide === "cue3" ? 2 : -1;

  const leftContent = (() => {
    if (slide === "spot") {
      return `
        <div class="badge">What to look for</div>
        <h1 class="title">${escapeHtml(ex.name)}</h1>
        <div class="card hero-card">
          <div class="label">Station / Machine</div>
          <div class="card-title">${escapeHtml(guide?.commonLabel ?? ex.name)}</div>
          <div class="card-body">${escapeHtml(guide?.howToSpot ?? ex.cue)}</div>
        </div>
        <div class="chips">
          <span class="chip">${escapeHtml(equipmentLabel(ex))}</span>
          <span class="chip">${escapeHtml(ex.minLevel.charAt(0).toUpperCase() + ex.minLevel.slice(1))}</span>
        </div>`;
    }
    if (slide === "setup") {
      return `
        <div class="badge">10-second setup</div>
        <h2 class="title-sm">${escapeHtml(ex.name)}</h2>
        <div class="card hero-card">
          <div class="label">${escapeHtml(guide?.commonLabel ?? "Before your first rep")}</div>
          <div class="card-body lg">${escapeHtml(guide?.quickSetup ?? ex.cue)}</div>
          ${guide?.stationNote ? `<div class="note">${escapeHtml(guide.stationNote)}</div>` : ""}
        </div>`;
    }
    if (slide === "feel") {
      return `
        <div class="badge">Quick recap</div>
        <h2 class="title-sm">${escapeHtml(ex.name)}</h2>
        <div class="card hero-card">
          <div class="label">You should feel it in</div>
          <div class="card-title">${escapeHtml(feel || "Whole body — steady effort")}</div>
          <div class="card-body">Start light on your first set. If this station is busy or feels uncomfortable, tap Easier version inside Ripe.</div>
        </div>`;
    }
    return `
      <div class="badge">Step ${activeCueIdx + 1} of 3</div>
      <h2 class="title-sm">${escapeHtml(ex.name)}</h2>
      <div class="cues">
        ${cues
          .map(
            (cue, i) => `
          <div class="cue-row ${i === activeCueIdx ? "active" : "dim"}">
            <div class="cue-num">${i + 1}</div>
            <div class="cue-text">${escapeHtml(cue)}</div>
          </div>`,
          )
          .join("")}
      </div>`;
  })();

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8"/>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: ${WIDTH}px;
    height: ${HEIGHT}px;
    overflow: hidden;
    background: #F6F6F3;
    color: #17171B;
    font-family: "Segoe UI", "Inter", system-ui, -apple-system, sans-serif;
    padding: 44px 56px 34px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 22px;
    font-weight: 800;
    letter-spacing: -0.02em;
  }
  .brand-dot {
    width: 14px;
    height: 14px;
    border-radius: 999px;
    background: #A086D2;
  }
  .top-right {
    font-size: 16px;
    font-weight: 600;
    color: #5F6068;
  }
  .main {
    display: grid;
    grid-template-columns: 1fr 370px;
    gap: 40px;
    align-items: center;
    flex: 1;
    padding: 18px 0;
  }
  .badge {
    display: inline-block;
    background: #EFE9F8;
    color: #5C448B;
    font-size: 17px;
    font-weight: 700;
    padding: 7px 16px;
    border-radius: 999px;
    margin-bottom: 16px;
  }
  .title {
    font-size: 52px;
    line-height: 1.08;
    font-weight: 800;
    letter-spacing: -0.03em;
    margin-bottom: 24px;
  }
  .title-sm {
    font-size: 42px;
    line-height: 1.1;
    font-weight: 800;
    letter-spacing: -0.03em;
    margin-bottom: 24px;
  }
  .card {
    background: #FFFFFF;
    border: 1.5px solid #ECEBE6;
    border-radius: 26px;
    padding: 28px 32px;
    box-shadow: 0 8px 28px rgba(23, 23, 27, 0.04);
  }
  .label {
    font-size: 15px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: #6F7078;
    margin-bottom: 8px;
  }
  .card-title {
    font-size: 32px;
    font-weight: 800;
    letter-spacing: -0.02em;
    margin-bottom: 10px;
  }
  .card-body {
    font-size: 24px;
    line-height: 1.4;
    font-weight: 500;
    color: #46474F;
  }
  .card-body.lg {
    font-size: 28px;
    color: #17171B;
    font-weight: 600;
  }
  .note {
    margin-top: 14px;
    font-size: 19px;
    font-weight: 600;
    color: #5C448B;
  }
  .chips {
    display: flex;
    gap: 10px;
    margin-top: 20px;
  }
  .chip {
    background: #FFFFFF;
    border: 1.5px solid #E8E7E1;
    padding: 8px 18px;
    border-radius: 999px;
    font-size: 17px;
    font-weight: 700;
    color: #46474F;
  }
  .cues {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .cue-row {
    display: flex;
    align-items: center;
    gap: 20px;
    background: #FFFFFF;
    border: 2px solid #ECEBE6;
    border-radius: 22px;
    padding: 20px 24px;
  }
  .cue-row.active {
    border-color: #17171B;
    box-shadow: 0 10px 28px rgba(23, 23, 27, 0.08);
  }
  .cue-row.dim {
    opacity: 0.42;
  }
  .cue-num {
    width: 44px;
    height: 44px;
    border-radius: 999px;
    background: #17171B;
    color: #FFFFFF;
    font-size: 22px;
    font-weight: 800;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .cue-text {
    font-size: 25px;
    line-height: 1.3;
    font-weight: 600;
  }
  .muscle-card {
    background: #FFFFFF;
    border: 1.5px solid #ECEBE6;
    border-radius: 28px;
    padding: 26px 24px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
    box-shadow: 0 8px 28px rgba(23, 23, 27, 0.04);
  }
  .muscle-card.empty {
    padding: 44px 28px;
    text-align: center;
  }
  .eyebrow {
    font-size: 14px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.07em;
    color: #6F7078;
  }
  .figures {
    display: flex;
    gap: 20px;
    align-items: flex-end;
    justify-content: center;
  }
  .figure {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
  }
  .fig-label {
    font-size: 15px;
    font-weight: 700;
    color: #6F7078;
  }
  .feel-text {
    font-size: 19px;
    font-weight: 700;
    text-align: center;
    color: #17171B;
    line-height: 1.3;
  }
  .feel-big {
    font-size: 32px;
    font-weight: 800;
  }
  .muted {
    font-size: 19px;
    color: #5F6068;
    line-height: 1.4;
  }
  .legend {
    display: flex;
    gap: 18px;
    font-size: 15px;
    font-weight: 600;
    color: #5F6068;
  }
  .legend span {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .dot {
    width: 11px;
    height: 11px;
    border-radius: 999px;
    display: inline-block;
  }
  .dot.primary { background: #A086D2; }
  .dot.secondary { background: rgba(160, 134, 210, 0.42); }
  .footer {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .progress-track {
    width: 100%;
    height: 6px;
    background: #E5E4DF;
    border-radius: 999px;
    overflow: hidden;
  }
  .progress-fill {
    width: ${progressPct}%;
    height: 100%;
    background: #17171B;
    border-radius: 999px;
  }
  .foot-row {
    display: flex;
    justify-content: space-between;
    font-size: 14px;
    font-weight: 600;
    color: #6F7078;
  }
</style>
</head>
<body>
  <div class="topbar">
    <div class="brand"><span class="brand-dot"></span>Ripe Exercise Guide</div>
    <div class="top-right">Beginner Quick Setup</div>
  </div>
  <div class="main">
    <div>${leftContent}</div>
    ${renderMusclePanel(ex)}
  </div>
  <div class="footer">
    <div class="progress-track"><div class="progress-fill"></div></div>
    <div class="foot-row">
      <span>${escapeHtml(guide?.commonLabel ?? ex.name)}</span>
      <span>Simple form guide · Start light</span>
    </div>
  </div>
</body>
</html>`;
}

function buildMetadata(ex: LibraryExercise) {
  const guide = getMachineSpotGuide(ex.id);
  const cues = exerciseCues(ex.id);
  const feel = feelItIn(ex.id);
  const eq = equipmentLabel(ex);
  const title = `${ex.name} — Quick Beginner Gym Guide (${guide?.commonLabel ?? eq})`.slice(0, 100);
  const cueLines = cues.map((c, i) => `${i + 1}. ${c}`).join("\n");
  const description = [
    `Quick, no-fluff beginner guide for ${ex.name} so you can spot the right station, set up in 10 seconds, and move safely.`,
    "",
    guide ? `What to look for: ${guide.commonLabel}\n${guide.howToSpot}` : "",
    guide ? `\nQuick setup:\n${guide.quickSetup}` : "",
    guide?.stationNote ? `\nNote: ${guide.stationNote}` : "",
    "",
    "3 simple cues:",
    cueLines,
    "",
    feel ? `You should feel it in: ${feel}.` : "",
    `Equipment: ${eq} · Level: ${ex.minLevel}`,
    "",
    "Start with a light warm-up set. Stop if you feel sharp joint pain.",
    "Created for the Ripe app (nutrition + training).",
    "",
    `#${ex.name.replace(/[^a-zA-Z0-9]/g, "")} #BeginnerGym #WorkoutGuide #GymMachines #RipeApp`,
  ]
    .filter((line, i, arr) => !(line === "" && arr[i - 1] === ""))
    .join("\n");

  const tags = [
    ex.name,
    guide?.commonLabel ?? "",
    `${ex.name} beginner`,
    `how to do ${ex.name}`,
    ...ex.equipment.map((e) => `${e} workout`),
    ...ex.primary.map((m) => `${m} exercise`),
    "beginner gym guide",
    "gym machine setup",
    "Ripe app",
  ].filter(Boolean);

  return {
    exerciseId: ex.id,
    videoFile: `${ex.id}.webm`,
    thumbnailFile: "thumbnail.png",
    title,
    description,
    tags,
    category: "Sports (17)",
    playlist: "Ripe Beginner Exercise Guides",
    youtubeSettings: {
      visibility: "Unlisted or Public",
      madeForKids: false,
      allowEmbedding: true,
      monetization: "Off",
    },
  };
}

function renderHtmlToPng(chromeExe: string, html: string, htmlPath: string, pngPath: string): void {
  writeFileSync(htmlPath, html, "utf8");
  const fileUrl = `file:///${htmlPath.replaceAll("\\", "/")}`;
  execFileSync(
    chromeExe,
    ["--disable-gpu", `--window-size=${WIDTH},${HEIGHT}`, `--screenshot=${pngPath}`, fileUrl],
    { stdio: "pipe" },
  );
}

function selectExercises(args: string[]): LibraryExercise[] {
  const idsArg = args.find((_, i) => args[i - 1] === "--ids");
  if (idsArg) {
    const wanted = new Set(idsArg.split(",").map((s) => s.trim()));
    return EXERCISE_LIBRARY.filter((e) => wanted.has(e.id));
  }
  const groupArg = args.find((_, i) => args[i - 1] === "--group");
  if (groupArg === "machines") {
    return EXERCISE_LIBRARY.filter((e) => e.equipment.includes("machine") || e.equipment.includes("cable"));
  }
  if (args.includes("--all")) return [...EXERCISE_LIBRARY];
  throw new Error("Pass --ids a,b or --group machines or --all");
}

function writeManifest(): void {
  const rows = EXERCISE_LIBRARY.map((ex) => {
    const dir = join(VIDEOS_DIR, ex.id);
    const hasVideo = existsSync(join(dir, `${ex.id}.webm`));
    const hasMeta = existsSync(join(dir, "meta.json"));
    const guide = getMachineSpotGuide(ex.id);
    const status = hasVideo ? "rendered" : hasMeta ? "metadata_only" : "pending";
    return `| \`${ex.id}\` | ${ex.name} | ${guide?.commonLabel ?? "-"} | ${status} | \`videos/${ex.id}/${ex.id}.webm\` | \`\` |`;
  });
  const content = [
    "# Ripe Exercise Guide Videos — Upload Manifest",
    "",
    "Each exercise folder contains:",
    "- `<id>.webm` — 1280×720 VP9 watermark-free beginner guide (~16 s, accepted directly by YouTube)",
    "- `thumbnail.png` — 1280×720 custom YouTube thumbnail",
    "- `youtube.txt` — copy-paste ready Title, Description, and Tags",
    "- `meta.json` — structured upload metadata",
    "",
    "**Recommended YouTube upload settings:**",
    "- Monetization: **Off**",
    "- Allow embedding: **On**",
    "- Audience: **No, it's not made for kids**",
    "- After uploading, paste each 11-character YouTube ID into `YOUTUBE_VIDEO_IDS` in `lib/workout/exerciseDemos.ts`.",
    "",
    "| ID | Exercise | Station / Label | Status | File | YouTube ID |",
    "| --- | --- | --- | --- | --- | --- |",
    ...rows,
    "",
  ].join("\n");
  writeFileSync(join(VIDEOS_DIR, "MANIFEST.md"), content, "utf8");
}

function main(): void {
  const args = process.argv.slice(2);
  const metadataOnly = args.includes("--metadata-only");
  const selected = selectExercises(args);
  if (selected.length === 0) throw new Error("No matching exercises found.");

  mkdirSync(VIDEOS_DIR, { recursive: true });
  mkdirSync(TMP_DIR, { recursive: true });

  const chromeExe = metadataOnly ? "" : findPlaywrightBinary("chromium_headless_shell", "chrome-headless-shell.exe");
  const ffmpegExe = metadataOnly ? "" : findPlaywrightBinary("ffmpeg", "ffmpeg-win64.exe");
  const encoderScript = resolve(process.cwd(), "scripts/render-videos/encode_webm.py");

  const slidePlan: { key: SlideKey; dur: number; pct: number }[] = [
    { key: "spot", dur: 3.2, pct: 20 },
    { key: "setup", dur: 3.2, pct: 40 },
    { key: "cue1", dur: 2.4, pct: 58 },
    { key: "cue2", dur: 2.4, pct: 74 },
    { key: "cue3", dur: 2.4, pct: 88 },
    { key: "feel", dur: 2.8, pct: 100 },
  ];

  const t0 = Date.now();
  for (const [idx, ex] of selected.entries()) {
    const outDir = join(VIDEOS_DIR, ex.id);
    mkdirSync(outDir, { recursive: true });

    const meta = buildMetadata(ex);
    writeFileSync(join(outDir, "meta.json"), JSON.stringify(meta, null, 2), "utf8");
    const ytTxt = [
      "=== TITLE ===",
      meta.title,
      "",
      "=== DESCRIPTION ===",
      meta.description,
      "",
      "=== TAGS ===",
      meta.tags.join(", "),
      "",
      "=== SETTINGS ===",
      "Monetization: Off | Embedding: On | Made for kids: No | Category: Sports",
      "",
    ].join("\n");
    writeFileSync(join(outDir, "youtube.txt"), ytTxt, "utf8");

    if (!metadataOnly) {
      const slideArgs: string[] = [];
      for (const step of slidePlan) {
        const htmlPath = join(TMP_DIR, `${ex.id}-${step.key}.html`);
        const pngPath = join(TMP_DIR, `${ex.id}-${step.key}.png`);
        renderHtmlToPng(chromeExe, buildSlideHtml(ex, step.key, step.pct), htmlPath, pngPath);
        slideArgs.push(`${pngPath}:${step.dur}`);
        if (step.key === "spot") {
          copyFileSync(pngPath, join(outDir, "thumbnail.png"));
        }
      }
      const outWebm = join(outDir, `${ex.id}.webm`);
      execFileSync(
        "python",
        [encoderScript, ffmpegExe, outWebm, String(FPS), String(FADE_SEC), ...slideArgs],
        { stdio: "pipe" },
      );
      for (const step of slidePlan) {
        rmSync(join(TMP_DIR, `${ex.id}-${step.key}.html`), { force: true });
        rmSync(join(TMP_DIR, `${ex.id}-${step.key}.png`), { force: true });
      }
    }

    const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(`[${idx + 1}/${selected.length}] ${ex.id} (${elapsed}s)`);
  }

  rmSync(TMP_DIR, { recursive: true, force: true });
  writeManifest();
  console.log(`Done! Rendered ${selected.length} exercise(s) into videos/.`);
}

main();
