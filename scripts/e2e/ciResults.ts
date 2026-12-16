import type { DeviceAuditReport, ScreenAuditEntry } from "./reportMarkdown";

/**
 * Turns a device audit report into formats CI tools read: JUnit XML (one
 * test case per flow) and GitHub workflow annotations, which show failures
 * on the PR's checks page without opening artifacts.
 */

/** XML 1.0 can't carry control characters other than tab, newline and carriage return. */
function dropControlChars(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code >= 0x20 || code === 0x09 || code === 0x0a || code === 0x0d) out += text[i];
  }
  return out;
}

function xmlEscape(text: string): string {
  return dropControlChars(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** Everything wrong with one flow on one device, or [] when it passed. */
export function screenFailures(screen: ScreenAuditEntry): string[] {
  const failures: string[] = [];
  if (!screen.maestroPassed) failures.push(`Maestro failed: ${screen.maestroError ?? "unknown error"}`);
  for (const issue of screen.layout?.issues ?? []) {
    if (issue.severity === "error") failures.push(`Layout (${issue.kind}): ${issue.message}`);
  }
  return failures;
}

export function toJUnitXml(report: DeviceAuditReport): string {
  const cases = report.screens.map((screen) => {
    const failures = screenFailures(screen);
    const name = xmlEscape(screen.screen);
    const suite = xmlEscape(report.device);
    if (failures.length === 0) {
      const flaky = screen.flaky ? `<system-out>Flaky: passed on retry.</system-out>` : "";
      return `    <testcase classname="${suite}" name="${name}">${flaky}</testcase>`;
    }
    const message = xmlEscape(failures[0].split("\n")[0].slice(0, 200));
    return `    <testcase classname="${suite}" name="${name}"><failure message="${message}">${xmlEscape(failures.join("\n\n"))}</failure></testcase>`;
  });
  if (!report.redbox.passed) {
    const details = report.redbox.errors.map((e) => `${e.rule}: ${e.excerpt}`).join("\n");
    cases.push(
      `    <testcase classname="${xmlEscape(report.device)}" name="crash-log-scan"><failure message="Crash or RedBox in device logs">${xmlEscape(details)}</failure></testcase>`,
    );
  }
  const failed = cases.filter((c) => c.includes("<failure")).length;
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<testsuites>`,
    `  <testsuite name="${xmlEscape(report.device)}" tests="${cases.length}" failures="${failed}">`,
    ...cases,
    `  </testsuite>`,
    `</testsuites>`,
    "",
  ].join("\n");
}

/** Annotation values can't hold raw newlines, % or the separators. */
function annotationEscape(text: string): string {
  return text.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
}

function propertyEscape(text: string): string {
  return annotationEscape(text).replaceAll(":", "%3A").replaceAll(",", "%2C");
}

/** `::error` / `::warning` lines for every failing and flaky flow, pointing at its YAML. */
export function githubAnnotations(report: DeviceAuditReport, flowsDir = ".maestro/audit"): string[] {
  const lines: string[] = [];
  for (const screen of report.screens) {
    const file = `${flowsDir}/${screen.screen}.yaml`;
    const failures = screenFailures(screen);
    if (failures.length > 0) {
      const title = propertyEscape(`E2E ${screen.screen} on ${report.device}`);
      lines.push(`::error file=${propertyEscape(file)},title=${title}::${annotationEscape(failures.join("\n").slice(0, 1500))}`);
    } else if (screen.flaky) {
      const title = propertyEscape(`Flaky e2e ${screen.screen} on ${report.device}`);
      lines.push(`::warning file=${propertyEscape(file)},title=${title}::${annotationEscape("Failed once, passed on retry.")}`);
    }
  }
  for (const err of report.redbox.errors) {
    lines.push(`::error title=${propertyEscape(`Crash on ${report.device}`)}::${annotationEscape(`${err.rule}: ${err.excerpt}`)}`);
  }
  return lines;
}
