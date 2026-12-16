# Manual flows

Flows here need something CI can't provide, so the e2e workflow never runs them.
Run them by hand against a device:

```bash
maestro test .maestro/manual/photo-meal.yaml
```

| Flow | Needs |
|---|---|
| `photo-meal.yaml` | A food photo in the device gallery and a server with a real `GEMINI_API_KEY` |

They use the same seed subflow as the audit flows, so the app must be built
with `RIPE_E2E=1` (see docs/WORKFLOW.md).
