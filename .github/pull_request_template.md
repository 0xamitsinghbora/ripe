## Summary
<!-- What changed and why? Reference issue(s), e.g. Fixes ISSUE-XXXX -->

## Linked Specs (7-Step Loop)
- **Requirements (human-validated):** `docs/specs/<feature>/requirements.md` *(or N/A for trivial fix/chore)*
- **HLD:** `docs/specs/<feature>/hld.md`
- **LLD:** `docs/specs/<feature>/lld.md`
- **Issue(s):** `ISSUE-XXXX`

## Layer & Scope Checklist
- [ ] Bottom-up order respected (`shared/` → `server/` → `lib/` → `components/` & `app/`)
- [ ] No unrelated refactors, silent fallbacks, or weakened assertions
- [ ] No new npm dependency added without documented justification & approval
- [ ] `docs/context/PROJECT_STATE.md` / `docs/context/*.md` updated if architecture or contracts changed

## Verification Output
- [ ] `npm run verify` / `npm run check` passed (paste concise summary below)
- [ ] **UI changes:** Checked locally via ADB screenshot on device/emulator (no cloud simulators) — dark mode, contrast, safe areas
- [ ] **DB changes:** Migration generated (`server/drizzle/`) and confirmed non-destructive (or explicitly approved)
- [ ] **AI/Prompt changes:** Live Gemini eval run completed (`evals/run.ts` and/or `eval:photos`) — paste delta vs. baseline

```text
Paste verification command output summary here
```

## Security & Environment Review
- [ ] Auth / `userId` scoping / entitlement gates checked (`AUTH_REQUIRED=true`, `EVERYONE_PRO=false` assumptions)
- [ ] No secrets, `.env`, `keys.env`, tokens, or large fixtures committed
- [ ] Rate limits / AI quotas / Zod bounds / SSRF checks verified for any new or modified endpoint
- [ ] **Prompt injection:** Checked if untrusted text, URLs, or images reach Gemini

## Human Approval
- [ ] Reviewed and approved by a human before merging to `main`
