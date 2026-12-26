/**
 * Lightweight Maestro YAML runner executing against `vphoned` on Windows.
 *
 * Covers the commands used across `.maestro/audit/*.yaml` so existing flows run
 * directly on `vphone-windows` without macOS, `xcrun`, or Maestro XCUITest.
 */

import fs from "node:fs";
import path from "node:path";
import { parseAllDocuments } from "yaml";
import {
  captureVphoneScreenshot,
  clearVphoneAppData,
  ensureVphoneUnlocked,
  extractVphoneElements,
  fetchVphoneUiTree,
  getVphoneScreen,
  vphoneRpc,
  type VphoneConfig,
  type VphoneElement,
} from "./vphoneClient";

export type FlowSelector = {
  text?: string;
  id?: string;
  index?: number;
  point?: string;
  optional?: boolean;
};

type FlowEnv = Record<string, string>;

const DEFAULT_APP_ID = "com.ripe.app";
const POLL_INTERVAL_MS = 600;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Replace `${VAR}` placeholders using the active flow env map. */
export function substituteFlowEnv(input: string, env: FlowEnv): string {
  return input.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (match, name: string) =>
    Object.hasOwn(env, name) ? env[name] : match,
  );
}

function buildTextRegex(pattern: string): RegExp {
  try {
    return new RegExp(pattern, "i");
  } catch {
    const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(escaped, "i");
  }
}

/** Match a flattened `vphoned` element against a Maestro `id`/`text` selector. */
export function matchVphoneElement(
  elements: VphoneElement[],
  selector: FlowSelector,
): VphoneElement | null {
  const candidates = elements.filter((el) => {
    if (!el.visible) return false;
    if (selector.id !== undefined) {
      if (el.identifier === selector.id) return true;
      const idRegex = buildTextRegex(selector.id);
      if (idRegex.test(el.identifier)) return true;
      return false;
    }
    if (selector.text !== undefined) {
      const rx = buildTextRegex(selector.text);
      return rx.test(el.label) || rx.test(el.value);
    }
    return false;
  });
  if (candidates.length === 0) return null;
  const idx = selector.index ?? 0;
  return candidates.at(idx) ?? candidates.at(0) ?? null;
}

function normalizeSelector(raw: unknown, env: FlowEnv): FlowSelector {
  if (typeof raw === "string") {
    return { text: substituteFlowEnv(raw, env) };
  }
  if (!isRecord(raw)) return {};
  return {
    ...(typeof raw.text === "string" ? { text: substituteFlowEnv(raw.text, env) } : {}),
    ...(typeof raw.id === "string" ? { id: substituteFlowEnv(raw.id, env) } : {}),
    ...(typeof raw.index === "number" ? { index: raw.index } : {}),
    ...(typeof raw.point === "string" ? { point: substituteFlowEnv(raw.point, env) } : {}),
    ...(raw.optional === true ? { optional: true } : {}),
  };
}

function describeSelector(sel: FlowSelector): string {
  if (sel.id) return `id="${sel.id}"`;
  if (sel.text) return `text="${sel.text}"`;
  if (sel.point) return `point="${sel.point}"`;
  return "<empty selector>";
}

function parseFlowFile(filePath: string): { appId: string; commands: unknown[] } {
  const text = fs.readFileSync(filePath, "utf8");
  const docs = parseAllDocuments(text).map((doc) => doc.toJS() as unknown);
  let appId = DEFAULT_APP_ID;
  let commands: unknown[] = [];

  if (docs.length >= 2) {
    const header = docs[0];
    if (isRecord(header) && typeof header.appId === "string") {
      appId = header.appId;
    }
    if (Array.isArray(docs[1])) {
      commands = docs[1];
    }
  } else if (docs.length === 1 && Array.isArray(docs[0])) {
    commands = docs[0];
  }

  return { appId, commands };
}

function conditionMatchesPlatform(when: unknown): boolean {
  if (!isRecord(when)) return true;
  if (typeof when.platform === "string") {
    return when.platform.toLowerCase() === "ios";
  }
  return true;
}

function parseSwipeCoords(
  direction: string,
  screen: { width: number; height: number },
): { from: { x: number; y: number }; to: { x: number; y: number } } {
  const cx = Math.round(screen.width / 2);
  const cy = Math.round(screen.height / 2);
  switch (direction.toUpperCase()) {
    case "UP":
      // Scrolling down in Maestro terms = dragging finger upward.
      return {
        from: { x: cx, y: Math.round(screen.height * 0.78) },
        to: { x: cx, y: Math.round(screen.height * 0.25) },
      };
    case "DOWN":
      return {
        from: { x: cx, y: Math.round(screen.height * 0.25) },
        to: { x: cx, y: Math.round(screen.height * 0.78) },
      };
    case "LEFT":
      return {
        from: { x: Math.round(screen.width * 0.85), y: cy },
        to: { x: Math.round(screen.width * 0.15), y: cy },
      };
    case "RIGHT":
      return {
        from: { x: Math.round(screen.width * 0.15), y: cy },
        to: { x: Math.round(screen.width * 0.85), y: cy },
      };
    default:
      return {
        from: { x: cx, y: Math.round(screen.height * 0.75) },
        to: { x: cx, y: Math.round(screen.height * 0.3) },
      };
  }
}

function parsePoint(pointStr: string, screen: { width: number; height: number }): { x: number; y: number } | null {
  const parts = pointStr.split(",").map((p) => p.trim());
  if (parts.length !== 2) return null;
  const parseAxis = (token: string, max: number): number | null => {
    if (token.endsWith("%")) {
      const pct = Number(token.slice(0, -1));
      return Number.isFinite(pct) ? Math.round((pct / 100) * max) : null;
    }
    const val = Number(token);
    return Number.isFinite(val) ? Math.round(val) : null;
  };
  const x = parseAxis(parts[0], screen.width);
  const y = parseAxis(parts[1], screen.height);
  if (x === null || y === null) return null;
  return { x, y };
}

type RunnerContext = {
  appId: string;
  cfg: VphoneConfig;
  screenshotsDir?: string;
  screen: { width: number; height: number };
};

async function readElements(ctx: RunnerContext): Promise<VphoneElement[]> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      // nested: true exposes container RCTViewComponentView nodes carrying RN testIDs.
      const raw = await fetchVphoneUiTree(true, ctx.cfg);
      return extractVphoneElements(raw);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (attempt === 0 && /foreground application|locked|screen/i.test(msg)) {
        await ensureVphoneUnlocked(ctx.cfg).catch(() => undefined);
        continue;
      }
      return [];
    }
  }
  return [];
}

async function waitForSelector(
  ctx: RunnerContext,
  sel: FlowSelector,
  expectVisible: boolean,
  timeoutMs: number,
): Promise<VphoneElement | null> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() <= deadline) {
    const elements = await readElements(ctx);
    const match = matchVphoneElement(elements, sel);
    if (expectVisible && match) return match;
    if (!expectVisible && !match) return null;
    await sleep(POLL_INTERVAL_MS);
  }
  throw new Error(
    expectVisible
      ? `Timed out after ${timeoutMs}ms waiting for visible ${describeSelector(sel)}`
      : `Timed out after ${timeoutMs}ms waiting for notVisible ${describeSelector(sel)}`,
  );
}

async function tapElementOrPoint(ctx: RunnerContext, sel: FlowSelector): Promise<boolean> {
  if (sel.point) {
    const coords = parsePoint(sel.point, ctx.screen);
    if (!coords) throw new Error(`Invalid tap point: "${sel.point}"`);
    await vphoneRpc("input.tap", coords, ctx.cfg);
    return true;
  }
  const elements = await readElements(ctx);
  const match = matchVphoneElement(elements, sel);
  if (!match) {
    if (sel.optional) return false;
    throw new Error(`Element not found for tapOn ${describeSelector(sel)}`);
  }
  await vphoneRpc("input.tap", { x: Math.round(match.x), y: Math.round(match.y) }, ctx.cfg);
  return true;
}

async function evalCondition(ctx: RunnerContext, when: unknown, env: FlowEnv): Promise<boolean> {
  if (!isRecord(when)) return true;
  if (!conditionMatchesPlatform(when)) return false;
  if ("visible" in when) {
    const sel = normalizeSelector(when.visible, env);
    return matchVphoneElement(await readElements(ctx), sel) !== null;
  }
  if ("notVisible" in when) {
    const sel = normalizeSelector(when.notVisible, env);
    return matchVphoneElement(await readElements(ctx), sel) === null;
  }
  return true;
}

async function executeCommand(
  cmd: unknown,
  currentFile: string,
  env: FlowEnv,
  ctx: RunnerContext,
): Promise<void> {
  if (typeof cmd === "string") {
    if (cmd === "hideKeyboard") {
      await tapElementOrPoint(ctx, { text: "^(Done|Return)$", optional: true });
      return;
    }
    if (cmd === "waitForAnimationToEnd") {
      await sleep(500);
      return;
    }
    throw new Error(`Unsupported bare Maestro command on vphone: "${cmd}"`);
  }
  if (!isRecord(cmd)) return;

  if ("launchApp" in cmd) {
    const arg = isRecord(cmd.launchApp) ? cmd.launchApp : {};
    const bundleId = typeof arg.appId === "string" ? substituteFlowEnv(arg.appId, env) : ctx.appId;
    if (arg.clearState === true) {
      await clearVphoneAppData(bundleId, ctx.cfg);
    } else if (arg.stopApp !== false) {
      await vphoneRpc("apps.terminate", { bundle_id: bundleId }, ctx.cfg).catch(() => undefined);
    }
    await ensureVphoneUnlocked(ctx.cfg);
    await vphoneRpc("apps.launch", { bundle_id: bundleId }, ctx.cfg);
    await sleep(1500);
    return;
  }

  if ("openLink" in cmd) {
    const url = typeof cmd.openLink === "string" ? substituteFlowEnv(cmd.openLink, env) : "";
    if (!url) throw new Error("openLink requires a URL string");
    await vphoneRpc("apps.open_url", { url, bundle_id: ctx.appId, approve: true }, ctx.cfg);
    await sleep(800);
    return;
  }

  if ("runFlow" in cmd) {
    const raw = cmd.runFlow;
    if (typeof raw === "string") {
      const subPath = path.resolve(path.dirname(currentFile), substituteFlowEnv(raw, env));
      await runFlowCommands(subPath, env, ctx);
      return;
    }
    if (!isRecord(raw)) return;
    if (raw.when !== undefined && !(await evalCondition(ctx, raw.when, env))) return;
    const childEnv: FlowEnv = { ...env };
    if (isRecord(raw.env)) {
      for (const [k, v] of Object.entries(raw.env)) {
        if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
          childEnv[k] = substituteFlowEnv(String(v), env);
        }
      }
    }
    if (typeof raw.file === "string") {
      const subPath = path.resolve(path.dirname(currentFile), substituteFlowEnv(raw.file, childEnv));
      await runFlowCommands(subPath, childEnv, ctx);
    } else if (Array.isArray(raw.commands)) {
      for (const sub of raw.commands) {
        await executeCommand(sub, currentFile, childEnv, ctx);
      }
    }
    return;
  }

  if ("extendedWaitUntil" in cmd && isRecord(cmd.extendedWaitUntil)) {
    const spec = cmd.extendedWaitUntil;
    const timeoutMs = typeof spec.timeout === "number" ? spec.timeout : 15_000;
    if ("visible" in spec) {
      await waitForSelector(ctx, normalizeSelector(spec.visible, env), true, timeoutMs);
    } else if ("notVisible" in spec) {
      await waitForSelector(ctx, normalizeSelector(spec.notVisible, env), false, timeoutMs);
    }
    return;
  }

  if ("assertVisible" in cmd) {
    const sel = normalizeSelector(cmd.assertVisible, env);
    await waitForSelector(ctx, sel, true, 5_000);
    return;
  }

  if ("assertNotVisible" in cmd) {
    const sel = normalizeSelector(cmd.assertNotVisible, env);
    await waitForSelector(ctx, sel, false, 5_000);
    return;
  }

  if ("tapOn" in cmd) {
    const sel = normalizeSelector(cmd.tapOn, env);
    const ok = await tapElementOrPoint(ctx, sel);
    if (ok) await sleep(350);
    return;
  }

  if ("scrollUntilVisible" in cmd && isRecord(cmd.scrollUntilVisible)) {
    const spec = cmd.scrollUntilVisible;
    const sel = normalizeSelector(spec.element, env);
    const direction = typeof spec.direction === "string" ? spec.direction : "DOWN";
    const timeoutMs = typeof spec.timeout === "number" ? spec.timeout : 20_000;
    const deadline = Date.now() + timeoutMs;
    const swipeDir = direction.toUpperCase() === "DOWN" ? "UP" : direction.toUpperCase() === "UP" ? "DOWN" : direction;
    while (Date.now() <= deadline) {
      if (matchVphoneElement(await readElements(ctx), sel)) return;
      const coords = parseSwipeCoords(swipeDir, ctx.screen);
      await vphoneRpc("input.swipe", { from: coords.from, to: coords.to, seconds: 0.45, steps: 12 }, ctx.cfg);
      await sleep(500);
    }
    throw new Error(`scrollUntilVisible timed out for ${describeSelector(sel)}`);
  }

  if ("swipe" in cmd && isRecord(cmd.swipe)) {
    const spec = cmd.swipe;
    const coords =
      typeof spec.start === "string" && typeof spec.end === "string"
        ? {
            from: parsePoint(spec.start, ctx.screen) ?? { x: 200, y: 600 },
            to: parsePoint(spec.end, ctx.screen) ?? { x: 200, y: 200 },
          }
        : parseSwipeCoords(typeof spec.direction === "string" ? spec.direction : "UP", ctx.screen);
    await vphoneRpc("input.swipe", { from: coords.from, to: coords.to, seconds: 0.4, steps: 12 }, ctx.cfg);
    await sleep(400);
    return;
  }

  if ("inputText" in cmd) {
    const text = typeof cmd.inputText === "string" ? substituteFlowEnv(cmd.inputText, env) : "";
    await vphoneRpc("input.type", { text, delay_ms: 25 }, ctx.cfg);
    await sleep(250);
    return;
  }

  if ("eraseText" in cmd) {
    const count = typeof cmd.eraseText === "number" ? cmd.eraseText : 20;
    for (let i = 0; i < count; i += 1) {
      await vphoneRpc("input.key", { name: "backspace" }, ctx.cfg);
    }
    return;
  }

  if ("hideKeyboard" in cmd) {
    await tapElementOrPoint(ctx, { text: "^(Done|Return)$", optional: true });
    return;
  }

  if ("pressKey" in cmd && typeof cmd.pressKey === "string") {
    const key = cmd.pressKey.toLowerCase();
    if (key === "home") await vphoneRpc("input.button", { name: "home" }, ctx.cfg);
    else if (key === "back") await tapElementOrPoint(ctx, { text: "^Back$", optional: true });
    else await vphoneRpc("input.key", { name: key }, ctx.cfg);
    return;
  }

  if ("waitForAnimationToEnd" in cmd) {
    const spec = isRecord(cmd.waitForAnimationToEnd) ? cmd.waitForAnimationToEnd : {};
    await sleep(Math.min(typeof spec.timeout === "number" ? spec.timeout : 500, 1500));
    return;
  }

  if ("repeat" in cmd && isRecord(cmd.repeat)) {
    const times = typeof cmd.repeat.times === "number" ? cmd.repeat.times : 1;
    const cmds = Array.isArray(cmd.repeat.commands) ? cmd.repeat.commands : [];
    for (let i = 0; i < times; i += 1) {
      if (cmd.repeat.while !== undefined && !(await evalCondition(ctx, cmd.repeat.while, env))) break;
      for (const sub of cmds) {
        await executeCommand(sub, currentFile, env, ctx);
      }
    }
    return;
  }

  if ("takeScreenshot" in cmd && typeof cmd.takeScreenshot === "string" && ctx.screenshotsDir) {
    const name = substituteFlowEnv(cmd.takeScreenshot, env);
    await captureVphoneScreenshot(path.join(ctx.screenshotsDir, `${name}.jpg`), ctx.cfg);
  }
}

async function runFlowCommands(
  flowPath: string,
  env: FlowEnv,
  ctx: RunnerContext,
): Promise<void> {
  const { appId, commands } = parseFlowFile(flowPath);
  ctx.appId = appId || ctx.appId;
  for (const cmd of commands) {
    await executeCommand(cmd, flowPath, env, ctx);
  }
}

export async function runVphoneFlow(
  flowPath: string,
  options: { cfg?: VphoneConfig; screenshotsDir?: string; env?: FlowEnv } = {},
): Promise<{ ok: boolean; error?: string }> {
  const cfg = options.cfg ?? {};
  try {
    await ensureVphoneUnlocked(cfg);
    const screen = await getVphoneScreen(cfg);
    const ctx: RunnerContext = {
      appId: DEFAULT_APP_ID,
      cfg,
      screenshotsDir: options.screenshotsDir,
      screen: { width: screen.width, height: screen.height },
    };
    await runFlowCommands(path.resolve(flowPath), { ...(options.env ?? {}) }, ctx);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
