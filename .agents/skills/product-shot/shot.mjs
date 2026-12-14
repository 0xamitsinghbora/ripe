#!/usr/bin/env node
// Render a product shot: real UI captured sharp, laid on a plane in 3D, then
// finished like a photograph (depth of field, light falloff, grain, vignette).
//
//   node shot.mjs scene.json [--draft] [--at <seconds>] [--reuse]
//
// The output's extension decides what you get: .png or .jpg is a still (at the
// end of the motion, or at --at), .mp4 is the motion rendered frame by frame.
// --draft renders at half size (and 30fps). --reuse skips recapturing layers
// whose PNG already exists. See scene.md for the scene format.

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, openSync, readFileSync, readSync, closeSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, extname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

// Dependencies come from the project being shot, or from next to this script.
function need(name, hint) {
  for (const base of [process.cwd(), here]) {
    try {
      return createRequire(resolve(base, "package.json"))(name);
    } catch {}
  }
  console.error(`Missing "${name}". ${hint}`);
  process.exit(1);
}

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const scenePath = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--at");
if (!scenePath) {
  console.error("Usage: node shot.mjs scene.json [--draft] [--at <seconds>] [--reuse]");
  process.exit(1);
}
const sceneDir = dirname(resolve(scenePath));
const scene = JSON.parse(readFileSync(scenePath, "utf8"));
const draft = flag("--draft");
const reuse = flag("--reuse");

const { chromium } = need("playwright-core", "Run: npm i -D playwright-core");

// --- defaults and presets ----------------------------------------------------------

// Camera angles that hold up. tilt lays the plane back (degrees), yaw turns it on
// the table, roll turns the whole picture, zoom is plane px → design px.
const PRESETS = {
  hero: { tilt: 48, yaw: -34, roll: -4, zoom: 0.9, perspective: 1500 },
  detail: { tilt: 44, yaw: -30, roll: -4, zoom: 1.9, perspective: 1500 },
  low: { tilt: 60, yaw: -38, roll: -2, zoom: 1.6, perspective: 1300 },
  mirror: { tilt: 48, yaw: 34, roll: 4, zoom: 0.9, perspective: 1500 },
  top: { tilt: 18, yaw: -24, roll: 0, zoom: 1.1, perspective: 2200 },
  flat: { tilt: 0, yaw: 0, roll: 0, zoom: 0.72, perspective: 2400 },
};
const CAMERA_BASE = { tilt: 0, yaw: 0, roll: 0, zoom: 1, x: 0, y: 0 };

// --at always renders a still, next to the video when the scene's output is one.
let output = resolve(sceneDir, scene.output ?? "out/shot.png");
if (option("--at") != null && extname(output).toLowerCase() === ".mp4")
  output = output.replace(/\.mp4$/i, `@${option("--at")}s.png`);
const ext = extname(output).toLowerCase();
const isVideo = ext === ".mp4";
if (isVideo && !scene.motion?.seconds) {
  console.error('A .mp4 output needs "motion": { "seconds": … }.');
  process.exit(1);
}

const DESIGN_W = 1280;
const [aw, ah] = (scene.aspect ?? "16:9").split(":").map(Number);
const DESIGN_H = Math.round((DESIGN_W * ah) / aw);
const even = (n) => Math.round(n / 2) * 2;
const outW = even((scene.width ?? (isVideo ? 1920 : 2560)) / (draft ? 2 : 1));
const dpr = outW / DESIGN_W;
const fps = draft ? 30 : scene.motion?.fps ?? 60;

const groundIn = typeof scene.ground === "string" ? { kind: scene.ground } : scene.ground ?? { kind: "black" };
const tone = scene.tone ?? (groundIn.kind === "paper" ? "light" : "dark");

function resolveCamera(cam) {
  const c = typeof cam === "string" ? { preset: cam } : { ...(cam ?? {}) };
  const preset = PRESETS[c.preset ?? "hero"];
  if (!preset) throw new Error(`Unknown camera preset "${c.preset}". Use one of: ${Object.keys(PRESETS).join(", ")}`);
  return { ...CAMERA_BASE, ...preset, ...c };
}
const camera = resolveCamera(scene.camera);
const motionTo = scene.motion?.to ? { ...scene.motion.to } : null;
if (motionTo?.preset) Object.assign(motionTo, { ...PRESETS[motionTo.preset], ...scene.motion.to });

// Textures carry about one texel per device pixel at the closest zoom (a little more
// for perspective and raised layers). Captures are taken at least that dense; the
// stage scales them down with proper filtering, since the compositor can't.
const maxZoom = Math.max(camera.zoom, motionTo?.zoom ?? 0);
const density = dpr * maxZoom * 1.15;
const captureScale = Math.min(6, Math.max(2, Math.ceil(density * (draft ? 2 : 1))));

// --- capture layers --------------------------------------------------------------

const layersDir = join(dirname(output), basename(output, ext) + ".layers");
mkdirSync(layersDir, { recursive: true });

function imageSize(file) {
  const fd = openSync(file, "r");
  const buf = Buffer.alloc(64 * 1024);
  const n = readSync(fd, buf, 0, buf.length, 0);
  closeSync(fd);
  if (buf.readUInt32BE(0) === 0x89504e47) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    for (let i = 2; i < n - 9; ) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      const len = buf.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
        return { width: buf.readUInt16BE(i + 7), height: buf.readUInt16BE(i + 5) };
      i += 2 + len;
    }
  }
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 12, 16) === "VP8X")
    return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
  throw new Error(`Can't read the size of ${file}; use PNG, JPEG or WebP (VP8X), or give "width" and "height".`);
}

const isClip = (s) => /\.(mp4|mov|webm|m4v)$/i.test(s);
function ffmpegBin() {
  if (spawnSync("ffmpeg", ["-version"]).status === 0) return "ffmpeg";
  return need("ffmpeg-static", "Install ffmpeg (brew install ffmpeg) or: npm i -D ffmpeg-static");
}
function clipSize(file) {
  const probe = spawnSync(ffmpegBin(), ["-i", file], { encoding: "utf8" }).stderr ?? "";
  const m = probe.match(/Video:.*?(\d{2,5})x(\d{2,5})/);
  if (!m) throw new Error(`Can't read the size of ${file}`);
  return { width: Number(m[1]), height: Number(m[2]) };
}

const isUrl = (s) => /^(https?|file):\/\//.test(s) || /\.html?$/i.test(s);
const toUrl = (s) => (/^(https?|file):\/\//.test(s) ? s : pathToFileURL(resolve(sceneDir, s)).href);

async function launch() {
  // The GPU renders video several times faster than software; Chrome falls back
  // to software by itself where there is none. SHOT_CHROME_ARGS adds or overrides flags.
  const gpu = ["--enable-gpu", "--ignore-gpu-blocklist", ...(process.platform === "darwin" ? ["--use-angle=metal"] : [])];
  const extra = (process.env.SHOT_CHROME_ARGS ?? "").split(" ").filter(Boolean);
  const options = { headless: true, args: ["--hide-scrollbars", "--force-color-profile=srgb", ...gpu, ...extra] };
  try {
    return await chromium.launch({ ...options, channel: "chrome" });
  } catch {
    return chromium.launch(options);
  }
}

const browser = await launch();

async function capture(layer, i) {
  const file = join(layersDir, `${layer.id ?? i}.png`);
  const metaFile = file.replace(/\.png$/, ".json");
  if (reuse && existsSync(file) && existsSync(metaFile)) return { file, ...JSON.parse(readFileSync(metaFile, "utf8")) };
  const viewport = layer.viewport ?? { width: 1440, height: 900 };
  const scale = layer.scale ?? captureScale;
  const context = await browser.newContext({ viewport, deviceScaleFactor: scale, colorScheme: layer.theme ?? tone });
  const page = await context.newPage();
  await page.goto(toUrl(layer.src), { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  for (const step of layer.setup ?? []) {
    if (step.do === "click") await page.locator(step.to).first().click();
    else if (step.do === "hover") await page.locator(step.to).first().hover();
    else if (step.do === "type") await page.locator(step.to).first().fill(step.text);
    else if (step.do === "press") await page.keyboard.press(step.key);
    else if (step.do === "wait") await page.waitForTimeout(step.ms ?? 500);
    else if (step.do === "eval") await page.evaluate(step.js);
    else throw new Error(`Unknown setup step "${step.do}" in layer ${layer.id ?? i}`);
  }
  if (layer.css) await page.addStyleTag({ content: layer.css });
  if (layer.hide?.length) await page.addStyleTag({ content: `${layer.hide.join(",")}{visibility:hidden!important}` });
  await page.waitForTimeout(layer.settle ?? 400);
  let rect;
  if (layer.select) {
    const target = page.locator(layer.select).first();
    if (!(await target.count())) throw new Error(`Layer ${layer.id ?? i}: no element matches ${layer.select}`);
    await target.scrollIntoViewIfNeeded();
    rect = await target.boundingBox();
    // Page coordinates, so layers captured from the same page line up on the plane.
    const scroll = await page.evaluate(() => ({ x: scrollX, y: scrollY }));
    rect = { x: rect.x + scroll.x, y: rect.y + scroll.y, width: rect.width, height: rect.height };
    await target.screenshot({ path: file, omitBackground: true, animations: "disabled" });
  } else {
    rect = layer.clip ?? { x: 0, y: 0, ...viewport };
    await page.screenshot({ path: file, clip: rect, omitBackground: true, animations: "disabled" });
  }
  await context.close();
  const meta = { rect, scale };
  writeFileSync(metaFile, JSON.stringify(meta));
  return { file, ...meta };
}

const layers = [];
for (let [i, layer] of (scene.layers ?? []).entries()) {
  let file;
  let rect = null;
  let width;
  let height;
  if (isUrl(layer.src)) {
    const shot = await capture(layer, i);
    file = shot.file;
    rect = shot.rect;
    width = rect.width;
    height = rect.height;
  } else {
    file = isAbsolute(layer.src) ? layer.src : resolve(sceneDir, layer.src);
    if (!existsSync(file)) throw new Error(`Layer ${layer.id ?? i}: ${file} does not exist`);
    if (isClip(file)) layer = { ...layer, video: true };
    const size = layer.video ? clipSize(file) : imageSize(file);
    // An image's pixels are scale× its CSS size; a 2× screenshot is the common case.
    const scale = layer.scale ?? 2;
    width = size.width / scale;
    height = size.height / scale;
  }
  if (layer.width && !layer.height) { height = (height * layer.width) / width; width = layer.width; }
  else if (layer.width && layer.height) { width = layer.width; height = layer.height; }
  // Clips are re-encoded to VP9 WebM: Playwright's Chromium has no H.264, and a short
  // keyframe interval keeps the per-frame seeks quick. Sized to the density the camera needs.
  if (layer.video) {
    const webm = join(layersDir, `${layer.id ?? i}.webm`);
    if (!(reuse && existsSync(webm))) {
      const target = Math.min(clipSize(file).width, even(Math.ceil(width * density)));
      const r = spawnSync(ffmpegBin(), ["-y", "-loglevel", "error", "-i", file, "-an", "-vf", `scale=${target}:-2:flags=lanczos`,
        "-c:v", "libvpx-vp9", "-crf", "16", "-b:v", "0", "-g", "10", "-deadline", "good", "-cpu-used", "4", "-row-mt", "1", webm],
        { stdio: "inherit" });
      if (r.status !== 0) throw new Error(`Layer ${layer.id ?? i}: could not re-encode ${file} to WebM`);
    }
    file = webm;
  }
  layers.push({ ...layer, id: layer.id ?? String(i), file: pathToFileURL(file).href, rect, width, height });
}
if (!layers.length) throw new Error('The scene has no "layers".');

// Layers captured from a page sit where they sat on that page, relative to the first one.
const base = layers[0];
for (const layer of layers) {
  if (layer.x == null) layer.x = layer.rect && base.rect ? layer.rect.x - base.rect.x : 0;
  if (layer.y == null) layer.y = layer.rect && base.rect ? layer.rect.y - base.rect.y : 0;
}
const plane = {
  width: Math.max(...layers.map((l) => l.x + l.width)),
  height: Math.max(...layers.map((l) => l.y + l.height)),
};

function focusPoint(focus) {
  if (focus == null) return [plane.width / 2, plane.height / 2];
  if (Array.isArray(focus)) return focus;
  const ref = typeof focus === "string" ? { layer: focus } : focus;
  const layer = layers.find((l) => l.id === ref.layer);
  if (!layer) throw new Error(`focus: no layer with id "${ref.layer}"`);
  return [layer.x + layer.width * (ref.x ?? 0.5), layer.y + layer.height * (ref.y ?? 0.5)];
}
[camera.fx, camera.fy] = focusPoint(camera.focus);
if (motionTo && motionTo.focus != null) [motionTo.fx, motionTo.fy] = focusPoint(motionTo.focus);

const depthIn = scene.depth === false ? null : { blur: 5, band: 0.2, falloff: 0.22, ...(scene.depth ?? {}) };
// Blur is in design px; keep the look the same at any output size.
const stageScene = {
  design: { width: DESIGN_W, height: DESIGN_H },
  density,
  tone,
  seed: scene.seed,
  ground: groundIn.kind === "image" ? { ...groundIn, src: toUrl(groundIn.src) } : groundIn,
  plane,
  layers: layers.map(({ id, file, x, y, z, width, height, radius, shadow, opacity, enter, video, start, rate, loop }) => ({
    id, file, x, y, z, width, height, radius, shadow, opacity, enter, video, start, rate, loop,
  })),
  perspective: scene.perspective ?? camera.perspective,
  camera,
  motion: scene.motion ? { ...scene.motion, to: motionTo } : null,
  depth: depthIn,
  grain: scene.grain ?? (tone === "dark" ? 0.09 : 0.07),
  vignette: scene.vignette ?? 0.55,
  light: scene.light === false ? null : { far: tone === "dark" ? 0.55 : 0.12, near: tone === "dark" ? 0.3 : 0.06, ...(scene.light ?? {}) },
  saturation: scene.saturation ?? 0.85,
};

const template = readFileSync(join(here, "stage.html"), "utf8");
const stageFile = join(layersDir, "stage.html");
writeFileSync(
  stageFile,
  template.replace("<body>", `<body>\n<script>window.SCENE = ${JSON.stringify(stageScene)};</script>`),
);

// --- render ------------------------------------------------------------------------

const context = await browser.newContext({ viewport: { width: DESIGN_W, height: DESIGN_H }, deviceScaleFactor: dpr });
const page = await context.newPage();
page.on("pageerror", (e) => console.error("stage:", e.message));
await page.goto(pathToFileURL(stageFile).href);
await page.evaluate(() => window.stage.ready);

async function shoot(t, type = "png") {
  await page.evaluate((t) => window.stage.at(t), t);
  // Two frames so masks and filters are painted before the capture.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return page.screenshot({ type, quality: type === "jpeg" ? 92 : undefined, clip: { x: 0, y: 0, width: DESIGN_W, height: DESIGN_H } });
}

mkdirSync(dirname(output), { recursive: true });
const outH = even((outW * ah) / aw);

try {
  if (!isVideo) {
    const t = option("--at") != null ? Number(option("--at")) : scene.motion?.seconds ?? 0;
    const data = await shoot(t, ext === ".jpg" || ext === ".jpeg" ? "jpeg" : "png");
    writeFileSync(output, data);
    console.log(`${output}  ${outW}×${outH}  t=${t}s  layers captured at ${captureScale}x`);
  } else {
    const ff = spawn(
      ffmpegBin(),
      ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(fps), "-i", "-",
        "-vf", `scale=${outW}:${outH}:flags=lanczos`, "-c:v", "libx264", "-preset", "slow",
        "-crf", draft ? "22" : "15", "-pix_fmt", "yuv420p", "-movflags", "+faststart", output],
      { stdio: ["pipe", "inherit", "inherit"] },
    );
    const done = new Promise((ok, fail) => ff.on("close", (code) => (code === 0 ? ok() : fail(new Error(`ffmpeg exited with ${code}`)))));
    const frames = Math.round(scene.motion.seconds * fps);
    const started = Date.now();
    for (let i = 0; i <= frames; i++) {
      const data = await shoot(i / fps);
      if (!ff.stdin.write(data)) await new Promise((r) => ff.stdin.once("drain", r));
      if (i % fps === 0) process.stdout.write(`\r${(i / fps).toFixed(0)}s / ${scene.motion.seconds}s`);
    }
    ff.stdin.end();
    await done;
    console.log(`\r${output}  ${outW}×${outH}  ${fps}fps  ${scene.motion.seconds}s  rendered in ${((Date.now() - started) / 1000).toFixed(0)}s`);
  }
} finally {
  await browser.close();
}
