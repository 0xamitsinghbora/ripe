import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isOtaChannel, isValidRuntimeVersion, OTA_CHANNELS } from "../../shared/ota";

/**
 * Local Android release build runner (replaces paid EAS Build for Android).
 * Produces a signed APK (default) or Play Store AAB (`--aab`) into `dist-builds/`
 * alongside a `*-metadata.json` manifest capturing version, channel, git commit,
 * and fingerprint `runtimeVersion`.
 *
 * Usage:
 *   npm run android:build
 *   npm run android:build:clean -- --channel preview --install
 *   npm run android:build -- --aab --channel production --clean
 */

function getArg(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  if (idx === -1) return undefined;
  return process.argv[idx + 1];
}

function runCmd(cmd: string, args: string[], cwd?: string): void {
  const needsShell =
    process.platform === "win32" &&
    (cmd === "npx" || cmd === "npm" || /\.(bat|cmd)$/i.test(cmd));
  if (needsShell) {
    execFileSync("cmd.exe", ["/d", "/s", "/c", cmd, ...args], {
      cwd,
      stdio: "inherit",
      env: process.env,
    });
    return;
  }
  execFileSync(cmd, args, { cwd, stdio: "inherit", env: process.env });
}

function runCapture(cmd: string, args: string[]): string {
  if (process.platform === "win32" && cmd === "npx") {
    return execFileSync("cmd.exe", ["/d", "/s", "/c", "npx", ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: process.env,
    });
  }
  return execFileSync(cmd, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: process.env,
  });
}

function readDotEnvKey(filePath: string, key: string): string | undefined {
  if (!existsSync(filePath)) return undefined;
  const lines = readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    if (trimmed.startsWith(`${key}=`)) {
      return trimmed.slice(key.length + 1).trim();
    }
  }
  return undefined;
}

function hydrateUpdatesEnv(channelOverride?: string): void {
  const keys = [
    "EXPO_UPDATES_URL",
    "EXPO_UPDATES_CHANNEL",
    "EXPO_UPDATES_CERT_PATH",
    "EXPO_UPDATES_KEY_ID",
  ];
  for (const key of keys) {
    if (!process.env[key]) {
      const value = readDotEnvKey(path.resolve(".env"), key);
      if (value) process.env[key] = value;
    }
  }
  if (channelOverride) {
    if (!isOtaChannel(channelOverride)) {
      throw new Error(`--channel must be one of: ${OTA_CHANNELS.join(", ")}`);
    }
    process.env.EXPO_UPDATES_CHANNEL = channelOverride;
  }
}

function resolveGitCommit(): string {
  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
}

function resolveAppVersion(): string {
  try {
    const out = runCapture("npx", ["expo", "config", "--type", "public", "--json"]);
    const parsed = JSON.parse(out) as { version?: unknown };
    return typeof parsed.version === "string" ? parsed.version : "0.0.0";
  } catch {
    return "0.0.0";
  }
}

function resolveRuntimeVersion(): string {
  try {
    const out = runCapture("npx", [
      "expo-updates",
      "runtimeversion:resolve",
      "--platform",
      "android",
    ]).trim();
    const lines = out.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const jsonStart = lines.findIndex((l) => l.startsWith("{"));
    if (jsonStart !== -1) {
      const parsed = JSON.parse(lines.slice(jsonStart).join("\n")) as { runtimeVersion?: unknown };
      if (typeof parsed.runtimeVersion === "string" && isValidRuntimeVersion(parsed.runtimeVersion)) {
        return parsed.runtimeVersion;
      }
    }
  } catch {
    // Non-fatal; recorded as unknown below.
  }
  return "unknown";
}

function main(): void {
  const clean = process.argv.includes("--clean");
  const isAab = process.argv.includes("--aab");
  const install = process.argv.includes("--install");
  const channelArg = getArg("--channel");
  const skipPrebuild = process.argv.includes("--skip-prebuild");

  if (isAab && install) {
    throw new Error("--install only works with APK builds (omit --aab)");
  }

  hydrateUpdatesEnv(channelArg);
  const channel = process.env.EXPO_UPDATES_CHANNEL || "default";
  const updatesUrl = process.env.EXPO_UPDATES_URL || "https://u.expo.dev/<eas-default>";

  console.log("=== Local Android Release Build ===");
  console.log(`  Format:      ${isAab ? "AAB (Play Store)" : "APK"}`);
  console.log(`  Channel:     ${channel}`);
  console.log(`  Updates URL: ${updatesUrl}`);
  console.log(`  Code sign:   ${process.env.EXPO_UPDATES_CERT_PATH || "(none)"}`);

  if (!skipPrebuild) {
    const prebuildArgs = ["expo", "prebuild", "--platform", "android", "--no-install"];
    if (clean) prebuildArgs.push("--clean");
    console.log(`\nRunning npx ${prebuildArgs.join(" ")}...`);
    runCmd("npx", prebuildArgs);
  }

  const androidDir = path.resolve("android");
  const gradleCmd = process.platform === "win32" ? path.join(androidDir, "gradlew.bat") : "./gradlew";
  const gradleTask = isAab ? "bundleRelease" : "assembleRelease";
  console.log(`\nRunning Gradle ${gradleTask}...`);
  runCmd(gradleCmd, [gradleTask], androidDir);

  const builtArtifact = isAab
    ? path.join(androidDir, "app", "build", "outputs", "bundle", "release", "app-release.aab")
    : path.join(androidDir, "app", "build", "outputs", "apk", "release", "app-release.apk");

  if (!existsSync(builtArtifact)) {
    throw new Error(`Expected build artifact not found at ${builtArtifact}`);
  }

  const version = resolveAppVersion();
  const runtimeVersion = resolveRuntimeVersion();
  const gitCommit = resolveGitCommit();
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const ext = isAab ? "aab" : "apk";
  const outDir = path.resolve("dist-builds");
  mkdirSync(outDir, { recursive: true });

  const baseName = `ripe-${version}-${channel}-${gitCommit}-${stamp}`;
  const outArtifact = path.join(outDir, `${baseName}.${ext}`);
  const outMeta = path.join(outDir, `${baseName}.json`);

  copyFileSync(builtArtifact, outArtifact);
  writeFileSync(
    outMeta,
    JSON.stringify(
      {
        version,
        channel,
        platform: "android",
        format: ext,
        runtimeVersion,
        gitCommit,
        updatesUrl,
        artifact: path.basename(outArtifact),
        builtAt: new Date().toISOString(),
      },
      null,
      2,
    ),
    "utf8",
  );

  console.log(`\nBuild complete:`);
  console.log(`  Artifact:       ${outArtifact}`);
  console.log(`  Metadata:       ${outMeta}`);
  console.log(`  runtimeVersion: ${runtimeVersion}`);

  if (install) {
    console.log("\nInstalling APK via adb install -r...");
    runCmd("adb", ["install", "-r", outArtifact]);
  }
}

main();
