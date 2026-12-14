/**
 * Scans Android `adb logcat` and iOS simulator / `.ips` crash logs for
 * React Native RedBox errors, unhandled JS exceptions, and native crashes.
 */

export type RedboxFinding = {
  severity: "error" | "warn";
  source: "android-logcat" | "ios-log" | "ui-tree";
  rule: string;
  excerpt: string;
};

export type RedboxCheckResult = {
  passed: boolean;
  errors: RedboxFinding[];
  warnings: RedboxFinding[];
};

type LogRule = {
  name: string;
  severity: "error" | "warn";
  pattern: RegExp;
};

const ANDROID_LOGCAT_RULES: LogRule[] = [
  {
    name: "Android FATAL EXCEPTION",
    severity: "error",
    pattern: /FATAL EXCEPTION:|AndroidRuntime:\s+Process:\s+com\.ripe\.app/i,
  },
  {
    name: "React Native JS Fatal / RedBox",
    severity: "error",
    pattern:
      /(?:ReactNativeJS|ReactNative|ExceptionsManager|unknown:ReactNative)[^\n]*(?:Unhandled JS Exception|Render Error|Invariant Violation|TypeError:|ReferenceError:|SyntaxError:|RangeError:|Unable to load script|Unable to resolve module|TurboModuleRegistry|Application .* has not been registered)/i,
  },
  {
    name: "Hermes / Native Abort",
    severity: "error",
    pattern: /libc\s*:\s*Fatal signal \d+|com\.ripe\.app[^\n]*(?:SIGSEGV|SIGABRT|JNI DETECTED ERROR)/i,
  },
  {
    name: "React Native LogBox Warning",
    severity: "warn",
    pattern: /ReactNativeJS[^\n]*(?:\bWARN\b|\bPossible Unhandled Promise Rejection\b)/i,
  },
];

const IOS_LOG_RULES: LogRule[] = [
  {
    name: "iOS Native Crash",
    severity: "error",
    pattern: /Exception Type:\s*EXC_|Termination Reason:\s*Namespace SIGNAL|Terminating app due to uncaught exception/i,
  },
  {
    name: "React Native JS Fatal / RedBox",
    severity: "error",
    pattern:
      /(?:Unhandled JS Exception|RCTFatal|RCTLogError|Invariant Violation|TypeError:|ReferenceError:|SyntaxError:|Unable to load script|TurboModuleRegistry)/i,
  },
  {
    name: "React Native Warning",
    severity: "warn",
    pattern: /Possible Unhandled Promise Rejection|RCTLogWarn/i,
  },
];

const MAX_EXCERPT_LEN = 220;

function scanLines(
  text: string,
  source: RedboxFinding["source"],
  rules: LogRule[],
): RedboxFinding[] {
  if (!text.trim()) return [];
  const findings: RedboxFinding[] = [];
  const seen = new Set<string>();

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    for (const rule of rules) {
      if (!rule.pattern.test(line)) continue;
      const excerpt = line.length > MAX_EXCERPT_LEN ? `${line.slice(0, MAX_EXCERPT_LEN)}…` : line;
      const dedupeKey = `${rule.name}:${excerpt}`;
      if (seen.has(dedupeKey)) break;
      seen.add(dedupeKey);
      findings.push({
        severity: rule.severity,
        source,
        rule: rule.name,
        excerpt,
      });
      break;
    }
  }

  return findings;
}

/** Analyze Android logcat and/or iOS simulator logs for RedBox and crash signatures. */
export function checkRedboxLogs(input: {
  androidLogcat?: string;
  iosLogs?: string;
}): RedboxCheckResult {
  const findings: RedboxFinding[] = [
    ...(input.androidLogcat ? scanLines(input.androidLogcat, "android-logcat", ANDROID_LOGCAT_RULES) : []),
    ...(input.iosLogs ? scanLines(input.iosLogs, "ios-log", IOS_LOG_RULES) : []),
  ];

  const errors = findings.filter((f) => f.severity === "error");
  const warnings = findings.filter((f) => f.severity === "warn");

  return {
    passed: errors.length === 0,
    errors,
    warnings,
  };
}
