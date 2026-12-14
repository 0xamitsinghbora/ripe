# Feature workflow

Every change goes through a short-lived branch, in small commits, and lands on `main` as one merge.

## 1. Start

```bash
git switch main
git pull            # once a remote exists
git switch -c feat/<short-name>
```

Branch prefixes: `feat/`, `fix/`, `refactor/`, `chore/`, `docs/`, `test/`.

## 2. Build it in steps

Each step is one commit that typechecks and carries its own tests. Usual order:

| Step | Layer | Example commit |
|---|---|---|
| 1 | Contract / types in `shared/` | `feat(shared): add FastingWindow type and api shape` |
| 2 | Server route + tests | `feat(server): POST /v1/fasting` |
| 3 | App logic, repository, hooks in `lib/` + tests | `feat(fasting): fasting store and timer hook` |
| 4 | UI in `components/` and screen in `app/` | `feat(fasting): fasting screen` |
| 5 | Polish / fixes found in review | `fix(fasting): handle midnight rollover` |

Skip layers the feature doesn't touch. Between steps:

```bash
npm run check:quick   # typecheck + lint + app tests
git add -p            # stage deliberately, review your own diff
git commit -m "feat(scope): what changed"
```

## 3. Commit messages

[Conventional Commits](https://www.conventionalcommits.org), checked by `.githooks/commit-msg`:

```
<type>(<scope>): <summary in imperative, ≤ 72 chars>

optional body: why, not what
```

Types: `feat fix refactor perf test docs chore build ci style revert`. Scope = feature folder
(`meal`, `mealPlan`, `workout`, `server`, `shared`, …).

## 4. Finish

```bash
npm run check                       # full suite incl. server
git switch main
git merge --no-ff feat/<short-name> # keeps the feature as one unit in history
git branch -d feat/<short-name>
```

With a GitHub remote, push the branch and open a PR instead of merging locally.

## Hooks

`npm install` runs `prepare`, which sets `git config core.hooksPath .githooks`.

- `commit-msg` — rejects messages that aren't Conventional Commits.
- `pre-commit` — blocks committing `.env`, keystores, and files over 5 MB.
- `pre-push` — runs `npm run check:quick`. Skip once with `SKIP_CHECKS=1 git push`.
