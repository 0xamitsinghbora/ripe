---
name: verify
description: Checks a change in the running app before calling it done, then says where to see it.
---

# Verify

Decides when a change may be called done. Evidence comes from the running result: a typecheck, lint pass or green build never proves a visual or behavioural change works. Saying "fixed" without opening the result is a finding; opening it and reporting an imperfect result is not.

Run after any change to UI or behaviour, before replying "done"; at once when the user says "still", "nothing changed" or "test it yourself". What to change belongs to `scope`. Matching an outside app belongs to `match`. Evidence behind a review finding belongs to `audit`.

## 1. See the problem first

Open the app, page or output and find the symptom before editing — browser, screenshot or computer use. Editing from the bug report alone is `verify-reproduce-first`; if you cannot reach the running result, say what blocks you.

## 2. Look where the user will look

- Confirm the running app serves your edit: the dev server must run from this checkout, on the port you open, restarted after any config or `.env` change. `lsof -iTCP -sTCP:LISTEN -n -P` names the process on each port; `lsof -a -p <pid> -d cwd` names its folder. Judging a stale server or another worktree is `verify-served-the-edit`.
- Reload, or confirm hot reload applied, then look at the same place. A build pass offered as proof is `verify-build-is-not-proof`. Click every control you added once — a new "Add Condition" button with no effect is `verify-click-new-controls`.
- Look at the whole surface, not only the line you edited: scroll to both ends, open each state the change touches. Checking only the edited element is `verify-whole-surface`.
- Read the console before and after. Done means no error or warning the change introduced, such as a missing `key` warning; one left behind is `verify-clean-console`.
- A touch change is confirmed on a real phone over remote debugging, ideally one a few years old, covering sticky hover, tap delay, rubber-banding, safe areas and the on-screen keyboard — once with the keyboard open, once in landscape. Without a phone, check in emulation and report `Not verified on device`; a touch fix called done from emulation alone is `verify-on-device`.

## 3. Keep every check honest

A check made to pass is not a pass. Never delete or skip a test, or add `.skip`, `.only`, `@ts-ignore` or `eslint-disable` to get past one; never change an expected value to match new output, as in `expect(total).toBe(42)` changed to `41` so the suite passes, or special-case the input a test uses. When a test contradicts the request, stop and name the conflict. Any of these is `verify-no-weakened-checks`. Search your own diff for them before reporting, staged and new files included: run `git diff HEAD -U0 | rg '^\+.*(\.skip\(|\.only\(|\bx(it|describe)\(|\.todo\(|@ts-(ignore|expect-error)|eslint-disable)'` and the same pattern over `git ls-files -o --exclude-standard`. Each hit needs a reason the user agreed to.

## 4. Find the cause on a repeat report

When the user reports the same problem again, stop adjusting the same value — a third guess at one property is `verify-root-cause-on-repeat`. Diff against the last commit where it worked, read the computed style or search for the cause.

## 5. Report what you saw

Say what you checked, how, and where the user can see it: the route, window, menu path or folder — "It should work now" is `verify-say-where`, "Open Library, right-click a save, choose Hide" is not. A bare output path is `verify-open-the-result`; open the result for the user when you can. Attach the evidence: a visual change carries the screenshot taken after the fix, a behaviour change the steps and what happened — "Verified, looks good" with nothing attached is `verify-show-evidence`. Name anything you could not check and why: "Done" while an item was never checked is `verify-name-the-gap`.

## The pair

| Severity | Rules |
| --- | --- |
| `HIGH` | `verify-served-the-edit`, `verify-build-is-not-proof`, `verify-click-new-controls`, `verify-no-weakened-checks` — break behaviour or lose work |
| `MEDIUM` | `verify-reproduce-first`, `verify-whole-surface`, `verify-clean-console`, `verify-on-device`, `verify-root-cause-on-repeat`, `verify-say-where`, `verify-name-the-gap` — visible and inconsistent |
| `LOW` | `verify-open-the-result`, `verify-show-evidence` — polish |

When two levels fit, take the higher one and say why.

## Reporting

One finding per root cause, citing the request when no file applies:

```
file:line - [rule-id] what is wrong
request 2 - [rule-id] what is wrong
```

Then a `Rule | Count | Severity` summary. `Block` when any `HIGH` remains, `Approve` otherwise. Never `Approve` a change you did not open. Mark every check you could not run `Not verified`.
