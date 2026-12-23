# ISSUE-0134 — `scripts/build/android-release.ts` fails with `EINVAL` on Windows (`gradlew.bat`)

- **Severity:** High
- **Persona & Day:** Dev / QA – Phase 1 Build Setup (Windows Node 26)
- **Branch:** `fix/issue-0134`

## Steps to Reproduce
1. On Windows with Node.js 22+ (tested on v26.15.0), run `npm run android:build`.
2. Let `expo prebuild` finish.
3. Observe `runCmd()` invoking `D:\ripe\android\gradlew.bat assembleRelease`.

## Expected vs. Actual Behavior
- **Expected:** Gradle builds `app-release.apk` and copies it + metadata into `dist-builds/`.
- **Actual:** `Error: spawnSync D:\ripe\android\gradlew.bat EINVAL` crashes before Gradle starts.

## Evidence
```
Error: spawnSync D:\ripe\android\gradlew.bat EINVAL
    at runCmd (D:\ripe\scripts\build\android-release.ts:33:3)
```

## Suspected Root Cause
`runCmd()` in `scripts/build/android-release.ts` wraps `npx` and `npm` with `cmd.exe /d /s /c` on `win32`, but omits `.bat`/`.cmd` executables (`gradlew.bat`). Node's Windows shell-safety fix rejects spawning batch files directly via `execFileSync`.
