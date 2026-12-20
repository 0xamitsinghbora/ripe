import type { Hono } from "hono";
import { LEGAL_DRAFT_NOTE, LEGAL_PAGES, LEGAL_TITLES, legalBlocks, type LegalPage } from "../../../shared/legal";
import type { Block, Span } from "../../../shared/legal/markdown";

const escape = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const inline = (spans: Span[]) =>
  spans
    .map(({ text, bold, href }) =>
      href ? `<a href="${escape(href)}">${escape(text)}</a>` : bold ? `<strong>${escape(text)}</strong>` : escape(text),
    )
    .join("");

function html(block: Block): string {
  switch (block.kind) {
    case "heading":
      return `<h${block.level} id="${block.id}">${escape(block.text)}</h${block.level}>`;
    case "paragraph":
      return `<p>${inline(block.spans)}</p>`;
    case "list": {
      const tag = block.ordered ? "ol" : "ul";
      return `<${tag}>${block.items.map((item) => `<li>${inline(item)}</li>`).join("")}</${tag}>`;
    }
    case "table": {
      const row = (cells: Span[][], tag: "th" | "td") =>
        `<tr>${cells.map((cell) => `<${tag}>${inline(cell)}</${tag}>`).join("")}</tr>`;
      return `<div class="wide"><table><thead>${row(block.head, "th")}</thead><tbody>${block.rows
        .map((cells) => row(cells, "td"))
        .join("")}</tbody></table></div>`;
    }
  }
}

/** The app's neutral colours, light and dark. */
const CSS = `:root{color-scheme:light dark;--bg:#f6f6f3;--text:#17171b;--soft:#5f6068;--line:#d6d7dc}
@media(prefers-color-scheme:dark){:root{--bg:#111113;--text:#f2f2f4;--soft:#a7a8b0;--line:#3b3c43}}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.6 system-ui,sans-serif}
main{max-width:42rem;margin:0 auto;padding:2rem 1.25rem 4rem}
h1{font-size:1.9rem;line-height:1.2}h2{font-size:1.25rem;margin-top:2.25rem}
a{color:inherit}nav{display:flex;flex-wrap:wrap;gap:1.25rem}.draft{color:var(--soft)}
.wide{overflow-x:auto}table{border-collapse:collapse;width:100%}
th,td{text-align:left;vertical-align:top;padding:.6rem .75rem .6rem 0;border-bottom:1px solid var(--line)}`;

export function legalHtml(page: LegalPage): string {
  const title = LEGAL_TITLES[page];
  const nav = LEGAL_PAGES.map(
    (other) => `<a href="/${other}"${other === page ? ' aria-current="page"' : ""}>${LEGAL_TITLES[other]}</a>`,
  ).join("");
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · Ripe</title><style>${CSS}</style></head>
<body><main><nav aria-label="Pages">${nav}</nav><h1>${title}</h1>
${LEGAL_DRAFT_NOTE ? `<p class="draft">${escape(LEGAL_DRAFT_NOTE)}</p>` : ""}
${legalBlocks(page).map(html).join("\n")}
</main></body></html>`;
}

/** Public pages for the store listings: /privacy, /terms, /help (account deletion is /help#delete-your-account). */
export function registerLegalRoutes(app: Hono): void {
  for (const page of LEGAL_PAGES) {
    app.get(`/${page}`, (c) => c.html(legalHtml(page), 200, { "Cache-Control": "public, max-age=3600" }));
  }
}
