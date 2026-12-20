import { company } from "./company";
import { help } from "./help";
import { parseMarkdown, type Block } from "./markdown";
import { privacy } from "./privacy";
import { terms } from "./terms";

/** The app shows these, and the server serves them at /privacy, /terms and /help. One text for both. */
export const LEGAL_PAGES = ["privacy", "terms", "help"] as const;
export type LegalPage = (typeof LEGAL_PAGES)[number];

export const LEGAL_TITLES: Record<LegalPage, string> = {
  privacy: "Privacy Policy",
  terms: "Terms of Use",
  help: "Help",
};

const SOURCES: Record<LegalPage, string> = { privacy, terms, help };

export const LEGAL_DRAFT_NOTE = company.isExample
  ? "Draft. Company details and contacts are examples, and a lawyer hasn't reviewed it yet."
  : null;

/** The page without its title, which each place shows in its own way. */
export function legalBlocks(page: LegalPage): Block[] {
  return parseMarkdown(SOURCES[page]).filter((block) => block.kind !== "heading" || block.level !== 1);
}

/** The page a link in the text points at, or null for an outside link. */
export function legalPageOf(href: string): LegalPage | null {
  return LEGAL_PAGES.find((page) => href === `/${page}`) ?? null;
}
