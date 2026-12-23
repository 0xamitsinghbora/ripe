#!/usr/bin/env bash
# Unified verification gate for Ripe (bash / CI / Git Bash / WSL).
# Windows PowerShell users: run `npm run verify` (calls `npm run check`).
#
# Usage:
#   ./scripts/verify.sh                 # Full gate: typecheck, lint, app/shared tests, server tests
#   ./scripts/verify.sh --quick         # Fast gate: typecheck, lint, app/shared tests
#   ./scripts/verify.sh --with-security # Adds npm audit (high/critical) on root & server
#   ./scripts/verify.sh --with-evals    # Also runs live Gemini evals (requires GEMINI_API_KEY / running API)
set -euo pipefail

MODE="full"
WITH_SECURITY=0
WITH_EVALS=0

for arg in "$@"; do
  case "$arg" in
    --quick) MODE="quick" ;;
    --with-security) WITH_SECURITY=1 ;;
    --with-evals) WITH_EVALS=1 ;;
    *)
      echo "Unknown flag: $arg" >&2
      echo "Usage: ./scripts/verify.sh [--quick] [--with-security] [--with-evals]" >&2
      exit 2
      ;;
  esac
done

echo "==> [1/4] Typecheck (app + shared + server)"
npm run typecheck

echo "==> [2/4] Lint (ESLint strictTypeChecked + React Compiler + UI token guardrails)"
npm run lint

echo "==> [3/4] Unit tests (lib/, shared/, scripts/e2e/)"
npm test

if [ "$MODE" = "full" ]; then
  echo "==> [4/4] Server integration & golden tests"
  npm --prefix server test
else
  echo "==> [4/4] Skipped server tests (--quick)"
fi

if [ "$WITH_SECURITY" -eq 1 ]; then
  echo "==> [Security] Dependency audit (root + server)"
  npm audit --audit-level=high
  npm --prefix server audit --audit-level=high
fi

if [ "$WITH_EVALS" -eq 1 ]; then
  echo "==> [Evals] Live Gemini evals (requires GEMINI_API_KEY)"
  if [ -z "${GEMINI_API_KEY:-}" ]; then
    echo "ERROR: GEMINI_API_KEY is required for --with-evals (refusing mocked eval)." >&2
    exit 1
  fi
  npm run eval:llm -- --mode gemini
fi

echo "==> Verification PASSED ($MODE)"
