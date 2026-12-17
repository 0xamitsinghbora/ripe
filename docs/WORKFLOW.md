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

## E2E tests

CI checks and Maestro flows in `.maestro/audit/`
(`.github/workflows/e2e-ui-matrix.yml`) only run when triggered manually via
`workflow_dispatch` (optionally pass comma-separated flow IDs in `flows`, or
leave it blank for the full suite across Android emulators and iOS simulators).
You can still preview which flows a change affects locally with `npm run e2e:plan`.

What CI checks for each flow: the Maestro steps pass, the screen's layout tree
has no clipped or overlapping elements (touch targets are measured in dp), and
the device logs have no crash or RedBox. A flow that fails once and then passes
is reported as flaky. Failures show as annotations on the PR; the run's
artifacts include screenshots, view hierarchies, logs, `junit.xml`, and a
video of each failed attempt.

### Run flows locally

```bash
npm run e2e:server                 # API with a scripted model, on :8000 (no secrets)
adb reverse tcp:8000 tcp:8000      # let the emulator reach it
RIPE_E2E=1 npm run android         # dev build with the test-only seed route
npm run e2e:flow -- 17-meal-detail # run one or more flows by id
npm run e2e:audit:android -- --flows 17-meal-detail   # same, plus screenshots and checks
```

A build without `RIPE_E2E=1` ignores the seed link, so flows after onboarding
won't get past their first step.

### Add a flow

1. Name it `.maestro/audit/NN-<feature>-<screen>.yaml`.
2. Start it from a clean install. After onboarding, use the seed subflow, which
   writes fixtures (`onboarded`, `meal`, `meal-plan`, `workout-plan`, see
   `lib/e2e/seedFixtures.ts`) and opens the screen:

   ```yaml
   - runFlow:
       file: ../subflows/seed.yaml
       env:
         FIXTURES: "meal"
         TO: "/app/(home)/calories"
         SCREEN: "screen-home-calories"
   ```

   For onboarding, start with `../subflows/onboarding/welcome.yaml`. A test
   fails if a flow depends on the one before it.
3. Wait for screens by id, not by title. Every screen has the testID
   `screen-<group>-<route>` (`lib/ui/screenTestId.ts`), e.g. `screen-mealPlan-shopping`.
4. Check what the action did (the saved value or the server's reply), not
   just that a screen opened.
5. Add it to `scripts/e2e/flowManifest.ts` with the routes it covers. Every
   route in `app/` must be covered by a flow or listed, with a reason, in
   `ROUTES_WITHOUT_FLOWS` (`scripts/e2e/selectFlows.test.ts`).

When a flow needs the server, the e2e API (`server/src/e2e/`) answers with
fixed data: the barcode `8901234500017`, the scripted coach answer and product
swaps. Add a scripted reply there when a new flow needs one.

### Screenshot baselines

The report job compares screenshots with `.maestro/baselines/<device>/`. Only
devices that have a baseline folder are compared. For now this is report-only;
add `--fail-on-diff` in the workflow once the baselines are stable. To accept an
intended UI change, download the run's `e2e-artifacts-*` artifacts, then:

```bash
npm run e2e:baselines -- --artifacts-dir <downloaded folder>   # Pixel 7 by default
```

Review the copied images before committing them.
