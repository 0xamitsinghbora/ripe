import { escapeHtml } from "./html";

export type OpenPageSection = "home" | "plan" | "log" | "upgrade";
export type OpenPageDevice = "ios" | "android" | "desktop";

const DEEP_LINK_BY_SECTION: Readonly<
  Record<OpenPageSection, { title: string; subtitle: string; deepLink: string; bullets: readonly string[] }>
> = {
  home: {
    title: "Open Ripe",
    subtitle: "Sign in with the same email you used in your assistant — your targets, plan, and logs sync automatically.",
    deepLink: "ripe://",
    bullets: [
      "Snap plate photos to log meals in 3 seconds",
      "Scan packaged barcodes with your camera",
      "Track offline with zero friction",
    ],
  },
  plan: {
    title: "Unlock your full 21-day plan",
    subtitle: "Your targets and preview are saved. Sign in with the same email on iOS or Android to open the full rotation.",
    deepLink: "ripe://plan",
    bullets: [
      "Days 4-21 rotating meals matched to your budget",
      "Automatic grocery list & 1-tap meal swaps",
      "3-second plate photo logging & offline sync",
    ],
  },
  log: {
    title: "Log faster in the Ripe app",
    subtitle: "Stop typing every meal. Use your phone camera and keep your assistant logs synced automatically.",
    deepLink: "ripe://log",
    bullets: [
      "3-second plate photo & barcode logging",
      "Offline logging that merges cleanly with chat",
      "Daily macro rings & streak reminders",
    ],
  },
  upgrade: {
    title: "Ripe Pro",
    subtitle: "Sign in with the same email on the Ripe mobile app to access your Pro subscription anywhere.",
    deepLink: "ripe://billing",
    bullets: [
      "Full 21-day rotating plans & unlimited swaps",
      "Adaptive TDEE recalibration from real logs",
      "Unlimited logging across assistant & phone",
    ],
  },
};

export function normalizeOpenSection(raw?: string): OpenPageSection {
  if (raw && raw in DEEP_LINK_BY_SECTION) return raw as OpenPageSection;
  return "home";
}

export function normalizeOpenSource(raw?: string): "chatgpt" | "gemini" | "claude" | "other" {
  const lower = (raw ?? "").trim().toLowerCase();
  if (lower === "chatgpt" || lower === "gemini" || lower === "claude") return lower;
  return "other";
}

export function getDeepLinkForSection(section: OpenPageSection): string {
  return DEEP_LINK_BY_SECTION[section].deepLink;
}

export function detectOpenPageDevice(userAgent?: string): OpenPageDevice {
  const ua = userAgent ?? "";
  if (/iphone|ipad|ipod/i.test(ua)) return "ios";
  if (/android/i.test(ua)) return "android";
  return "desktop";
}

function extractIosAppId(iosStoreUrl?: string): string | null {
  if (!iosStoreUrl) return null;
  const match = /\/id(\d+)/i.exec(iosStoreUrl);
  return match?.[1] ?? null;
}

function trackHref(target: "ios" | "android" | "deep_link", section: OpenPageSection, src: string): string {
  return `/open/go?target=${target}&section=${encodeURIComponent(section)}&src=${encodeURIComponent(src)}`;
}

export function renderOpenRipePage(params: {
  section?: string;
  sourceHost?: string;
  device?: OpenPageDevice;
  publicBaseUrl?: string;
  iosStoreUrl?: string;
  androidStoreUrl?: string;
}): string {
  const section = normalizeOpenSection(params.section);
  const src = normalizeOpenSource(params.sourceHost);
  const device = params.device ?? "desktop";
  const cfg = DEEP_LINK_BY_SECTION[section];
  const iosAppId = extractIosAppId(params.iosStoreUrl);
  const smartBannerMeta = iosAppId
    ? `<meta name="apple-itunes-app" content="app-id=${escapeHtml(iosAppId)}" />`
    : "";

  const iosHref = params.iosStoreUrl ? trackHref("ios", section, src) : "";
  const androidHref = params.androidStoreUrl ? trackHref("android", section, src) : "";
  const deepLinkHref = trackHref("deep_link", section, src);
  const shareUrl = params.publicBaseUrl
    ? `${params.publicBaseUrl}/open${section === "home" ? "" : `/${section}`}?src=${encodeURIComponent(src)}`
    : "";

  const bulletsHtml = cfg.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("");

  let actionsHtml: string;
  if (device === "ios" && iosHref) {
    actionsHtml = `
      <a class="btn primary" href="${escapeHtml(iosHref)}">Download on the App Store</a>
      <a class="btn secondary" href="${escapeHtml(deepLinkHref)}">Already installed? Open Ripe</a>`;
  } else if (device === "android" && androidHref) {
    actionsHtml = `
      <a class="btn primary" href="${escapeHtml(androidHref)}">Get it on Google Play</a>
      <a class="btn secondary" href="${escapeHtml(deepLinkHref)}">Already installed? Open Ripe</a>`;
  } else {
    const storeRow = [
      iosHref ? `<a class="btn secondary" href="${escapeHtml(iosHref)}">Download for iOS</a>` : "",
      androidHref ? `<a class="btn secondary" href="${escapeHtml(androidHref)}">Download for Android</a>` : "",
    ]
      .filter(Boolean)
      .join("");
    const copyBtn = shareUrl
      ? `<button id="copy-link" class="btn secondary" type="button" data-url="${escapeHtml(shareUrl)}">Copy link for your phone</button>`
      : "";
    actionsHtml = `
      <a class="btn primary" href="${escapeHtml(cfg.deepLink)}">Open Ripe app</a>
      ${copyBtn}
      ${storeRow ? `<div class="store-row">${storeRow}</div>` : `<p class="note">Install Ripe from the App Store or Google Play and sign in with the same email.</p>`}`;
  }

  const copyScript = shareUrl
    ? `<script>
        const btn = document.getElementById("copy-link");
        if (btn) {
          btn.addEventListener("click", async () => {
            const url = btn.getAttribute("data-url") || window.location.href;
            try { await navigator.clipboard.writeText(url); btn.textContent = "Copied — open on your phone!"; }
            catch { btn.textContent = url; }
          });
        }
      </script>`
    : "";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  ${smartBannerMeta}
  <title>${escapeHtml(cfg.title)} — Ripe</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #faf9f6; color: #18181b; margin: 0; padding: 32px 16px; display: flex; justify-content: center; }
    main { max-width: 420px; width: 100%; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; padding: 28px; box-shadow: 0 2px 10px rgba(0,0,0,0.04); text-align: center; }
    h1 { font-size: 22px; margin: 0 0 10px; }
    p { font-size: 14px; line-height: 1.5; color: #52525b; margin: 0 0 16px; }
    ul { text-align: left; font-size: 13px; color: #27272a; line-height: 1.55; margin: 0 0 20px; padding-left: 18px; }
    li { margin-bottom: 6px; }
    .btn { display: block; width: 100%; box-sizing: border-box; text-decoration: none; font-size: 15px; font-weight: 600; padding: 12px 16px; border-radius: 10px; border: 1px solid #18181b; margin-bottom: 10px; cursor: pointer; background: #ffffff; color: #18181b; }
    .primary { background: #18181b; color: #ffffff; }
    .secondary { background: #ffffff; color: #18181b; border-color: #d4d4d8; }
    .store-row { display: flex; flex-direction: column; gap: 6px; margin-top: 4px; }
    .note { font-size: 12px; color: #71717a; margin: 12px 0 0; }
  </style>
</head>
<body>
  <main>
    <h1>${escapeHtml(cfg.title)}</h1>
    <p>${escapeHtml(cfg.subtitle)}</p>
    <ul>${bulletsHtml}</ul>
    ${actionsHtml}
    <p class="note">Same email = instant sync. No duplicate account needed.</p>
  </main>
  ${copyScript}
</body>
</html>`;
}
