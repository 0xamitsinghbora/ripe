/**
 * Zero-dependency Node client for `vphoned`, the control daemon exposed by
 * `vphone-windows` over QEMU's virtio-vsock TCP relay (`127.0.0.1:4456`).
 *
 * Protocol: connect TCP -> send `CONNECT 1339\n` -> wait for `OK ...\n` ->
 * send HTTP/1.1 request with `Content-Length` (no half-close) -> read reply.
 */

import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import type { MaestroTreeNode } from "./layoutCheck";

export const DEFAULT_VPHONE_PORT = Number(process.env.VPHONE_VSOCK_PORT ?? "4456");
export const VPHONE_GUEST_PORT = 1339;
const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_HEADER_BYTES = 65_536;

export type VphoneConfig = {
  host?: string;
  port?: number;
  guestPort?: number;
  timeoutMs?: number;
};

export type VphoneElement = {
  label: string;
  identifier: string;
  role: string;
  value: string;
  frame: { x: number; y: number; width: number; height: number };
  clickable: boolean;
  enabled: boolean;
  visible: boolean;
  x: number;
  y: number;
  children?: VphoneElement[];
};

export type VphoneScreenInfo = {
  width: number;
  height: number;
  scale?: number;
  locked?: boolean;
  screen_off?: boolean;
};

type HttpReply = {
  status: number;
  body: Buffer;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asStr(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asNum(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asBool(value: unknown, fallback: boolean): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  return fallback;
}

function parseContentLength(headerText: string): number {
  const lines = headerText.split("\r\n");
  for (let i = 1; i < lines.length; i += 1) {
    const colon = lines[i].indexOf(":");
    if (colon === -1) continue;
    const key = lines[i].slice(0, colon).trim().toLowerCase();
    if (key === "content-length") {
      const raw = lines[i].slice(colon + 1).trim();
      const parsed = Number(raw);
      if (!Number.isInteger(parsed) || parsed < 0) {
        throw new Error(`Invalid Content-Length from vphoned: "${raw}"`);
      }
      return parsed;
    }
  }
  throw new Error("Missing Content-Length header from vphoned");
}

function sendVphoneHttp(
  method: "GET" | "POST",
  reqPath: string,
  body: string | undefined,
  cfg: VphoneConfig = {},
): Promise<HttpReply> {
  const host = cfg.host ?? "127.0.0.1";
  const port = cfg.port ?? DEFAULT_VPHONE_PORT;
  const guestPort = cfg.guestPort ?? VPHONE_GUEST_PORT;
  const timeoutMs = cfg.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    let settled = false;
    let stage: "bridge" | "headers" | "body" = "bridge";
    let buf: Buffer = Buffer.alloc(0);
    let status = 0;
    let contentLength: number | null = null;

    const finish = (err?: Error, reply?: HttpReply) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (err) reject(err);
      else if (reply) resolve(reply);
      else reject(new Error("vphoned connection closed unexpectedly"));
    };

    socket.setNoDelay(true);
    socket.setTimeout(timeoutMs, () => {
      finish(new Error(`vphoned request timed out after ${timeoutMs}ms (${method} ${reqPath})`));
    });
    socket.once("error", (err) => {
      finish(err);
    });
    socket.once("close", () => {
      if (!settled) finish(new Error(`vphoned closed connection before response (${method} ${reqPath})`));
    });

    socket.on("connect", () => {
      socket.write(`CONNECT ${guestPort}\n`);
    });

    socket.on("data", (chunk: Buffer) => {
      buf = buf.length === 0 ? chunk : Buffer.concat([buf, chunk]);

      if (stage === "bridge") {
        const nl = buf.indexOf(0x0a);
        if (nl === -1) {
          if (buf.length > MAX_HEADER_BYTES) finish(new Error("vphoned bridge reply too large"));
          return;
        }
        const line = buf.subarray(0, nl).toString("utf8").trim();
        if (!line.startsWith("OK")) {
          finish(new Error(`vphoned bridge refused connection: ${line}`));
          return;
        }
        buf = buf.subarray(nl + 1);
        stage = "headers";

        const bodyBuf = body !== undefined ? Buffer.from(body, "utf8") : undefined;
        let head = `${method} ${reqPath} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n`;
        if (bodyBuf !== undefined) {
          head += `Content-Type: application/json\r\nContent-Length: ${bodyBuf.length}\r\n`;
        }
        head += "\r\n";
        socket.write(head);
        if (bodyBuf !== undefined) socket.write(bodyBuf);
      }

      if (stage === "headers") {
        const sep = buf.indexOf("\r\n\r\n");
        if (sep === -1) {
          if (buf.length > MAX_HEADER_BYTES) finish(new Error("vphoned HTTP headers too large"));
          return;
        }
        const headerText = buf.subarray(0, sep).toString("utf8");
        const statusLine = headerText.split("\r\n")[0] ?? "";
        const statusMatch = /^HTTP\/\d+\.\d+\s+(\d+)/.exec(statusLine);
        if (!statusMatch) {
          finish(new Error(`Malformed HTTP status from vphoned: "${statusLine}"`));
          return;
        }
        status = Number(statusMatch[1]);
        try {
          contentLength = parseContentLength(headerText);
        } catch (err) {
          finish(err instanceof Error ? err : new Error(String(err)));
          return;
        }
        buf = buf.subarray(sep + 4);
        stage = "body";
      }

      if (contentLength !== null && buf.length >= contentLength) {
        finish(undefined, { status, body: buf.subarray(0, contentLength) });
      }
    });
  });
}

/** Invoke a `vphoned` JSON-RPC method and return its `result` payload. */
export async function vphoneRpc(
  method: string,
  params: Record<string, unknown> = {},
  cfg: VphoneConfig = {},
): Promise<unknown> {
  const payload = JSON.stringify({ method, params, id: 1 });
  const reply = await sendVphoneHttp("POST", "/v1/rpc", payload, cfg);
  const text = reply.body.toString("utf8");
  if (reply.status < 200 || reply.status >= 300) {
    throw new Error(`vphoned ${method} HTTP ${reply.status}: ${text}`);
  }
  const parsed: unknown = JSON.parse(text);
  if (!isRecord(parsed)) {
    throw new Error(`vphoned ${method} returned non-object payload`);
  }
  if ("error" in parsed && parsed.error !== undefined) {
    throw new Error(`vphoned ${method} error: ${JSON.stringify(parsed.error)}`);
  }
  return "result" in parsed ? parsed.result : parsed;
}

/** Fast probe checking whether `vphoned` is reachable on the local QEMU relay. */
export async function isVphoneReachable(cfg: VphoneConfig = {}): Promise<boolean> {
  try {
    const reply = await sendVphoneHttp("GET", "/v1/health", undefined, {
      ...cfg,
      timeoutMs: cfg.timeoutMs ?? 2500,
    });
    return reply.status >= 200 && reply.status < 300;
  } catch {
    return false;
  }
}

export async function getVphoneScreen(cfg: VphoneConfig = {}): Promise<VphoneScreenInfo> {
  const raw = await vphoneRpc("device.screen", {}, cfg);
  if (!isRecord(raw)) {
    throw new Error("vphoned device.screen returned invalid response");
  }
  return {
    width: asNum(raw.width, 430),
    height: asNum(raw.height, 932),
    scale: typeof raw.scale === "number" ? raw.scale : undefined,
    locked: typeof raw.locked === "boolean" ? raw.locked : undefined,
    screen_off: typeof raw.screen_off === "boolean" ? raw.screen_off : undefined,
  };
}

export async function ensureVphoneUnlocked(cfg: VphoneConfig = {}): Promise<void> {
  const screen = await getVphoneScreen(cfg);
  if (screen.locked || screen.screen_off) {
    await vphoneRpc("screen.unlock", {}, cfg);
  }
}

/** Capture a screenshot via `vphoned` (JPEG payload) and write it to `destPath`. */
export async function captureVphoneScreenshot(
  destPath: string,
  cfg: VphoneConfig = {},
): Promise<boolean> {
  try {
    const raw = await vphoneRpc("screen.screenshot", {}, cfg);
    if (!isRecord(raw) || typeof raw.data !== "string" || raw.data.length === 0) {
      return false;
    }
    const buf = Buffer.from(raw.data, "base64");
    if (buf.length === 0) return false;
    fs.writeFileSync(destPath, buf);
    return true;
  } catch {
    return false;
  }
}

function parseVphoneElement(raw: unknown): VphoneElement | null {
  if (!isRecord(raw)) return null;
  const frameRaw = isRecord(raw.frame) ? raw.frame : {};
  const frame = {
    x: asNum(frameRaw.x ?? frameRaw.X, 0),
    y: asNum(frameRaw.y ?? frameRaw.Y, 0),
    width: asNum(frameRaw.width ?? frameRaw.Width, 0),
    height: asNum(frameRaw.height ?? frameRaw.Height, 0),
  };
  const childrenRaw = Array.isArray(raw.children) ? raw.children : undefined;
  const children = childrenRaw
    ?.map((c) => parseVphoneElement(c))
    .filter((c): c is VphoneElement => c !== null);

  return {
    label: asStr(raw.label),
    identifier: asStr(raw.identifier),
    role: asStr(raw.role),
    value: asStr(raw.value),
    frame,
    clickable: asBool(raw.clickable, false),
    enabled: asBool(raw.enabled, true),
    visible: asBool(raw.visible, true),
    x: asNum(raw.x, frame.x + frame.width / 2),
    y: asNum(raw.y, frame.y + frame.height / 2),
    ...(children ? { children } : {}),
  };
}

/** Collect flattened elements from a `vphoned` `ui.tree` payload (flat or nested). */
export function extractVphoneElements(raw: unknown): VphoneElement[] {
  if (!isRecord(raw)) return [];
  if (Array.isArray(raw.elements)) {
    return raw.elements
      .map((item) => parseVphoneElement(item))
      .filter((el): el is VphoneElement => el !== null);
  }
  const out: VphoneElement[] = [];
  const walk = (node: unknown) => {
    const parsed = parseVphoneElement(node);
    if (!parsed) return;
    out.push(parsed);
    for (const child of parsed.children ?? []) {
      walk(child);
    }
  };
  if (Array.isArray(raw.roots)) {
    for (const root of raw.roots) walk(root);
  }
  return out;
}

function toMaestroBounds(frame: VphoneElement["frame"]): string {
  const x1 = Math.trunc(frame.x);
  const y1 = Math.trunc(frame.y);
  const x2 = Math.trunc(frame.x + frame.width);
  const y2 = Math.trunc(frame.y + frame.height);
  return `[${x1},${y1}][${x2},${y2}]`;
}

function elementToMaestroNode(el: VphoneElement): MaestroTreeNode {
  const children = (el.children ?? []).map((child) => elementToMaestroNode(child));
  const scrollable = /scroll|table|collection/i.test(el.role);
  return {
    attributes: {
      accessibilityText: el.label,
      text: el.label || el.value,
      value: el.value,
      "resource-id": el.identifier,
      class: el.role,
      bounds: toMaestroBounds(el.frame),
      clickable: String(el.clickable),
      scrollable: String(scrollable),
      visible: String(el.visible),
      enabled: String(el.enabled),
      focused: "false",
      selected: "false",
      checked: "false",
    },
    children,
    enabled: el.enabled,
    focused: false,
    selected: false,
    checked: false,
  };
}

/**
 * Convert a `vphoned` `ui.tree` response into the `MaestroTreeNode` JSON schema
 * consumed by `layoutCheck.ts` (bounds in iOS points, pixelRatio = 1).
 */
export function convertVphoneTreeToMaestroTree(
  raw: unknown,
  screen: { width: number; height: number } = { width: 430, height: 932 },
): MaestroTreeNode | null {
  if (!isRecord(raw)) return null;
  let children: MaestroTreeNode[] = [];
  if (Array.isArray(raw.roots) && raw.roots.length > 0) {
    children = raw.roots
      .map((r) => parseVphoneElement(r))
      .filter((el): el is VphoneElement => el !== null)
      .map((el) => elementToMaestroNode(el));
  } else {
    const flat = extractVphoneElements(raw);
    if (flat.length === 0) return null;
    children = flat.map((el) => elementToMaestroNode(el));
  }

  return {
    attributes: {
      bounds: `[0,0][${Math.trunc(screen.width)},${Math.trunc(screen.height)}]`,
      visible: "true",
      enabled: "true",
      clickable: "false",
      scrollable: "false",
    },
    children,
    enabled: true,
    focused: false,
    selected: false,
    checked: false,
  };
}

export async function fetchVphoneUiTree(
  nested = false,
  cfg: VphoneConfig = {},
): Promise<unknown> {
  return vphoneRpc("ui.tree", { nested, timeout_ms: 8000 }, cfg);
}

/** Fetch recent crash reports matching `appName` from `vphoned` for RedBox checks. */
export async function captureVphoneIosLogs(
  logsDir: string,
  appName = "Ripe",
  cfg: VphoneConfig = {},
): Promise<{ iosLogs: string }> {
  const sections: string[] = [];
  try {
    const raw = await vphoneRpc("logs.crashes", {}, cfg);
    if (isRecord(raw) && Array.isArray(raw.crashes)) {
      const cutoffSec = Date.now() / 1000 - 20 * 60;
      const needle = appName.toLowerCase();
      for (const entry of raw.crashes) {
        if (!isRecord(entry)) continue;
        const name = asStr(entry.name);
        const proc = asStr(entry.process);
        const mtime = asNum(entry.mtime, 0);
        const crashPath = asStr(entry.path);
        if (!crashPath || mtime < cutoffSec) continue;
        if (!name.toLowerCase().includes(needle) && !proc.toLowerCase().includes(needle)) continue;
        const detail = await vphoneRpc("logs.crash", { path: crashPath }, cfg);
        if (isRecord(detail) && typeof detail.content === "string") {
          sections.push(`--- ${name} ---\n${detail.content}`);
        }
      }
    }
  } catch (err) {
    sections.push(`[vphone] Unable to fetch crash logs: ${(err as Error).message}`);
  }
  const combined = sections.join("\n\n").trim();
  fs.writeFileSync(path.join(logsDir, "ios-log.txt"), combined, "utf8");
  return { iosLogs: combined };
}

/** Best-effort clear of app container data directories (`Documents`, `Library`, `tmp`). */
export async function clearVphoneAppData(
  bundleId: string,
  cfg: VphoneConfig = {},
): Promise<void> {
  await vphoneRpc("apps.terminate", { bundle_id: bundleId }, cfg).catch(() => undefined);
  const info = await vphoneRpc("apps.data_dir", { bundle_id: bundleId }, cfg);
  if (!isRecord(info) || typeof info.data_path !== "string" || !info.data_path) return;
  const dataPath = info.data_path;
  for (const sub of ["Documents", "Library", "tmp"]) {
    const dir = `${dataPath}/${sub}`;
    const listed = await vphoneRpc("files.list", { path: dir, limit: 200 }, cfg).catch(() => null);
    if (!isRecord(listed) || !Array.isArray(listed.entries)) continue;
    for (const entry of listed.entries) {
      if (!isRecord(entry) || typeof entry.path !== "string") continue;
      if (sub === "Library" && entry.name === "Caches") continue;
      await vphoneRpc("files.remove", { path: entry.path, recursive: true }, cfg).catch(
        () => undefined,
      );
    }
  }
}
