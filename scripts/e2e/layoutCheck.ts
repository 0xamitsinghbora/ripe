/**
 * Deterministic UI-tree layout checker for Maestro JSON (`maestro hierarchy`)
 * and Android `uiautomator dump` XML.
 *
 * Catches clipped views, collapsed zero-size elements, sibling overlaps,
 * truncated text, tiny touch targets, and error-boundary / RedBox overlays
 * without requiring baseline images or AI.
 */

export type Bounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type UiNode = {
  text: string;
  accessibilityText: string;
  resourceId: string;
  className: string;
  bounds: Bounds | null;
  clickable: boolean;
  scrollable: boolean;
  visible: boolean;
  enabled: boolean;
  children: UiNode[];
};

export type LayoutIssueSeverity = "error" | "warn";

export type LayoutIssueKind =
  | "error-ui-text"
  | "zero-size"
  | "offscreen-horizontal"
  | "offscreen-vertical"
  | "overlap"
  | "small-touch-target"
  | "truncated-text";

export type LayoutIssue = {
  kind: LayoutIssueKind;
  severity: LayoutIssueSeverity;
  message: string;
  label: string;
  bounds: Bounds | null;
};

export type LayoutCheckOptions = {
  screenWidth?: number;
  screenHeight?: number;
  /** Minimum clickable target size in dp/pt (default: 48, Android's guideline). */
  minTouchSize?: number;
  /**
   * Device pixels per dp/pt (default: 1). Android hierarchies report physical
   * pixels, so pass `density / 160` there; iOS reports points, so leave it at 1.
   */
  pixelRatio?: number;
  /** Report ellipsized text (`...` / `…`) as warnings (default: true). */
  checkTruncation?: boolean;
  /** Ignore OS status/navigation bar chrome outside the app package (default: true). */
  ignoreSystemBars?: boolean;
};

export type LayoutCheckResult = {
  passed: boolean;
  screenWidth: number;
  screenHeight: number;
  nodeCount: number;
  issues: LayoutIssue[];
};

const ERROR_UI_PATTERNS: RegExp[] = [
  /something went wrong/i,
  /this screen hit an error/i,
  /unhandled js exception/i,
  /render error/i,
  /unable to resolve module/i,
  /application .* has not been registered/i,
  /invariant violation/i,
  /\b(?:typeerror|referenceerror|syntaxerror):/i,
  /unable to load script/i,
];

const LOADING_ELLIPSIS_ALLOWLIST = [
  /^loading(?:\.{3}|…)$/i,
  /^creating(?:\.{3}|…)$/i,
  /^generating(?:\.{3}|…)$/i,
  /^calculating(?:\.{3}|…)$/i,
  /^thinking(?:\.{3}|…)$/i,
];

const SYSTEM_UI_PREFIXES = [
  "com.android.systemui:",
  "android:id/statusBarBackground",
  "android:id/navigationBarBackground",
];

const EDGE_TOLERANCE_PX = 2;
const OVERLAP_TOLERANCE_PX = 6;

/** Parse `[x1,y1][x2,y2]` or `{ x, y, width, height }` into normalized `Bounds`. */
export function parseBounds(raw: unknown): Bounds | null {
  if (typeof raw === "string") {
    const match = /^\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]$/.exec(raw.trim());
    if (!match) return null;
    const x1 = Number(match[1]);
    const y1 = Number(match[2]);
    const x2 = Number(match[3]);
    const y2 = Number(match[4]);
    return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
  }
  if (typeof raw === "object" && raw !== null) {
    const record = raw as Record<string, unknown>;
    const x = asFiniteNumber(record.x);
    const y = asFiniteNumber(record.y);
    const width = asFiniteNumber(record.width);
    const height = asFiniteNumber(record.height);
    if (x !== null && y !== null && width !== null && height !== null) {
      return { x, y, width, height };
    }
  }
  return null;
}

function asFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asBool(value: unknown, fallback: boolean): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    if (value === "true") return true;
    if (value === "false") return false;
  }
  return fallback;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export type MaestroTreeNode = {
  attributes: Record<string, string>;
  children: MaestroTreeNode[];
  enabled: boolean;
  focused: boolean;
  selected: boolean;
  checked: boolean;
};

const IOS_CHECKABLE_ELEMENT_TYPES = new Set([12, 40, 41]);
const IOS_SCROLLABLE_ELEMENT_TYPES = new Set([26, 32, 46]);

function mapIosAxElement(raw: unknown): MaestroTreeNode | null {
  if (typeof raw !== "object" || raw === null) return null;
  const el = raw as Record<string, unknown>;
  const frame = (typeof el.frame === "object" && el.frame !== null
    ? el.frame
    : {}) as Record<string, unknown>;

  const x = asFiniteNumber(frame.X) ?? asFiniteNumber(frame.x) ?? 0;
  const y = asFiniteNumber(frame.Y) ?? asFiniteNumber(frame.y) ?? 0;
  const width = asFiniteNumber(frame.Width) ?? asFiniteNumber(frame.width) ?? 0;
  const height = asFiniteNumber(frame.Height) ?? asFiniteNumber(frame.height) ?? 0;
  const bounds = `[${Math.trunc(x)},${Math.trunc(y)}][${Math.trunc(x + width)},${Math.trunc(y + height)}]`;

  const title = typeof el.title === "string" ? el.title : null;
  const value = typeof el.value === "string" ? el.value : null;
  const text = title && title.length > 0 ? title : title === "" ? (value ?? "") : "";
  const elementType = asFiniteNumber(el.elementType) ?? 0;
  const enabled = Boolean(el.enabled);
  const focused = Boolean(el.hasFocus);
  const selected = Boolean(el.selected);
  const checked = IOS_CHECKABLE_ELEMENT_TYPES.has(elementType) && value === "1";
  const scrollable = IOS_SCROLLABLE_ELEMENT_TYPES.has(elementType);

  const rawChildren = Array.isArray(el.children) ? el.children : [];
  const children = rawChildren
    .map((child) => mapIosAxElement(child))
    .filter((child): child is MaestroTreeNode => child !== null);

  return {
    attributes: {
      accessibilityText: asString(el.label),
      title: title ?? "",
      value: value ?? "",
      text,
      hintText: asString(el.placeholderValue),
      "resource-id": asString(el.identifier),
      bounds,
      enabled: String(enabled),
      focused: String(focused),
      selected: String(selected),
      checked: String(checked),
      scrollable: String(scrollable),
    },
    children,
    enabled,
    focused,
    selected,
    checked,
  };
}

/**
 * Convert a raw Maestro iOS XCUITest runner `/viewHierarchy` payload (`{ axElement, depth }`)
 * into the `maestro hierarchy` `TreeNode` JSON schema used by `layoutCheck`.
 */
export function convertIosViewHierarchyToMaestroTree(raw: unknown): MaestroTreeNode | null {
  if (typeof raw !== "object" || raw === null) return null;
  const record = raw as Record<string, unknown>;
  const rootAx = "axElement" in record ? record.axElement : record;
  return mapIosAxElement(rootAx);
}

/** Convert a raw `maestro hierarchy` JSON node into a normalized `UiNode`. */
export function parseMaestroTree(raw: unknown): UiNode | null {
  if (typeof raw !== "object" || raw === null) return null;
  const obj = raw as Record<string, unknown>;
  if ("axElement" in obj) {
    const converted = convertIosViewHierarchyToMaestroTree(obj);
    return converted ? parseMaestroTree(converted) : null;
  }
  const attrs =
    typeof obj.attributes === "object" && obj.attributes !== null
      ? (obj.attributes as Record<string, unknown>)
      : obj;

  const rawChildren = Array.isArray(obj.children) ? obj.children : [];
  const children = rawChildren
    .map((child) => parseMaestroTree(child))
    .filter((child): child is UiNode => child !== null);

  return {
    text: asString(attrs.text),
    accessibilityText: asString(attrs.accessibilityText) || asString(attrs["content-desc"]),
    resourceId: asString(attrs["resource-id"]) || asString(attrs.resourceId) || asString(attrs.id),
    className: asString(attrs.class) || asString(attrs.className),
    bounds: parseBounds(attrs.bounds),
    clickable: asBool(attrs.clickable, false),
    scrollable: asBool(attrs.scrollable, false),
    visible: asBool(attrs.visible, true) && asBool(attrs["visible-to-user"], true),
    enabled: asBool(attrs.enabled, true),
    children,
  };
}

/** Convert an Android `uiautomator dump` XML string into a normalized `UiNode` tree. */
export function parseUiAutomatorXml(xml: string): UiNode | null {
  const stack: UiNode[] = [];
  let root: UiNode | null = null;
  const tagPattern = /<(\/?)node\b([^>]*?)(\/?)>/g;

  for (const match of xml.matchAll(tagPattern)) {
    const isClosing = match[1] === "/";
    const attrText = match[2];
    const isSelfClosing = match[3] === "/";

    if (isClosing) {
      stack.pop();
      continue;
    }

    const attrs = parseXmlAttributes(attrText);
    const node: UiNode = {
      text: attrs.text || "",
      accessibilityText: attrs["content-desc"] || "",
      resourceId: attrs["resource-id"] || "",
      className: attrs.class || "",
      bounds: parseBounds(attrs.bounds),
      clickable: attrs.clickable === "true",
      scrollable: attrs.scrollable === "true",
      visible: attrs["visible-to-user"] !== "false",
      enabled: attrs.enabled !== "false",
      children: [],
    };

    const parent = stack.at(-1);
    if (parent !== undefined) {
      parent.children.push(node);
    } else {
      root = node;
    }

    if (!isSelfClosing) {
      stack.push(node);
    }
  }

  return root;
}

function parseXmlAttributes(input: string): Record<string, string> {
  const out: Record<string, string> = {};
  const attrPattern = /([A-Za-z0-9_:-]+)="([^"]*)"/g;
  for (const match of input.matchAll(attrPattern)) {
    const key = match[1];
    const value = match[2];
    out[key] = decodeXmlEntities(value);
  }
  return out;
}

function decodeXmlEntities(text: string): string {
  return text
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

/** Parse either Maestro JSON or Android `uiautomator` XML string. */
export function parseHierarchyInput(rawText: string): UiNode | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("<")) {
    return parseUiAutomatorXml(trimmed);
  }
  // Maestro CLI can occasionally emit multiple JSON roots or leading text before `{`.
  const jsonStart = trimmed.indexOf("{");
  if (jsonStart === -1) return null;
  const parsed: unknown = JSON.parse(trimmed.slice(jsonStart));
  return parseMaestroTree(parsed);
}

function inferScreenSize(root: UiNode): { width: number; height: number } {
  let maxX = root.bounds ? root.bounds.x + root.bounds.width : 0;
  let maxY = root.bounds ? root.bounds.y + root.bounds.height : 0;

  const walk = (node: UiNode) => {
    if (node.bounds && node.bounds.width > 0 && node.bounds.height > 0) {
      maxX = Math.max(maxX, node.bounds.x + node.bounds.width);
      maxY = Math.max(maxY, node.bounds.y + node.bounds.height);
    }
    for (const child of node.children) walk(child);
  };
  walk(root);

  return {
    width: root.bounds && root.bounds.width > 0 ? root.bounds.width : maxX,
    height: root.bounds && root.bounds.height > 0 ? root.bounds.height : maxY,
  };
}

function nodeLabel(node: UiNode): string {
  return (
    node.text.trim() ||
    node.accessibilityText.trim() ||
    node.resourceId.trim() ||
    node.className.split(".").pop() ||
    "element"
  );
}

// The iOS keyboard is in the app's accessibility tree; its views
// (e.g. "Padding-Left", 0x0) are not ours to check.
const IOS_KEYBOARD_PREFIX = "UIKeyboard";

function isSystemChrome(node: UiNode): boolean {
  return (
    SYSTEM_UI_PREFIXES.some((prefix) => node.resourceId.startsWith(prefix)) ||
    node.accessibilityText.startsWith(IOS_KEYBOARD_PREFIX)
  );
}

function isScrollContainer(node: UiNode): boolean {
  if (node.scrollable) return true;
  return /ScrollView|RecyclerView|ListView|UIScrollView|UITableView|UICollectionView/i.test(node.className);
}

function isHorizontalScrollContainer(node: UiNode, screenWidth: number): boolean {
  if (!isScrollContainer(node) || !node.bounds) return false;
  if (/HorizontalScrollView/i.test(node.className)) return true;
  // Vertical ScrollView on Android is never horizontal; only infer horizontal
  // scrolling when multiple sibling items are laid out side-by-side past screenWidth.
  if (/android\.widget\.ScrollView$/i.test(node.className)) return false;

  const positioned = node.children
    .map((c) => c.bounds)
    .filter((b): b is Bounds => b !== null && b.width > 0 && b.height > 0)
    .sort((a, b) => a.x - b.x);
  if (positioned.length < 2) return false;

  const first = positioned[0];
  const last = positioned[positioned.length - 1];
  const spansSideBySide = positioned.some((b, idx) => idx > 0 && b.x >= first.x + first.width - EDGE_TOLERANCE_PX);
  return spansSideBySide && last.x + last.width - first.x > Math.max(node.bounds.width, screenWidth) + EDGE_TOLERANCE_PX;
}

function hasTextOrInteractiveLeafContent(node: UiNode): boolean {
  return node.text.trim().length > 0 || node.accessibilityText.trim().length > 0 || node.clickable;
}

function isLeafRenderable(node: UiNode): boolean {
  const hasVisibleDescendantContent = node.children.some(
    (c) => c.visible && (hasTextOrInteractiveLeafContent(c) || !isLeafRenderable(c) || c.children.length > 0),
  );
  return (node.text.trim().length > 0 && !hasVisibleDescendantContent) || (node.clickable && node.children.length === 0);
}

function intersectionArea(a: Bounds, b: Bounds): { width: number; height: number } {
  const xOverlap = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const yOverlap = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return {
    width: Math.max(0, xOverlap),
    height: Math.max(0, yOverlap),
  };
}

/** Run deterministic geometry, overlap, truncation, and error-text checks on a UI tree. */
export function checkLayoutTree(root: UiNode, options: LayoutCheckOptions = {}): LayoutCheckResult {
  const inferred = inferScreenSize(root);
  const screenWidth = options.screenWidth ?? inferred.width;
  const screenHeight = options.screenHeight ?? inferred.height;
  const pixelRatio = options.pixelRatio && options.pixelRatio > 0 ? options.pixelRatio : 1;
  const minTouchDp = options.minTouchSize ?? 48;
  // Tree bounds are in device pixels; compare against the dp minimum scaled up.
  const minTouchSize = minTouchDp * pixelRatio;
  const edgeTolerance = EDGE_TOLERANCE_PX * pixelRatio;
  const overlapTolerance = OVERLAP_TOLERANCE_PX * pixelRatio;
  const checkTruncation = options.checkTruncation ?? true;
  const ignoreSystemBars = options.ignoreSystemBars ?? true;

  const issues: LayoutIssue[] = [];
  let nodeCount = 0;

  const visit = (
    node: UiNode,
    inVerticalScroll: boolean,
    inHorizontalScroll: boolean,
    parentHasLargeTouchArea: boolean,
  ) => {
    if (ignoreSystemBars && isSystemChrome(node)) return;
    nodeCount += 1;

    if (!node.visible) return;

    const label = nodeLabel(node);
    const displayText = node.text.trim() || node.accessibilityText.trim();

    if (displayText && ERROR_UI_PATTERNS.some((pattern) => pattern.test(displayText))) {
      issues.push({
        kind: "error-ui-text",
        severity: "error",
        message: `Error or crash UI visible: "${displayText.slice(0, 120)}"`,
        label,
        bounds: node.bounds,
      });
    }

    if (node.bounds) {
      const { x, y, width, height } = node.bounds;

      if (hasTextOrInteractiveLeafContent(node) && (width <= 0 || height <= 0)) {
        issues.push({
          kind: "zero-size",
          severity: "error",
          message: `Visible element "${label}" collapsed to zero size (${width}x${height})`,
          label,
          bounds: node.bounds,
        });
      }

      if (width > 0 && height > 0 && hasTextOrInteractiveLeafContent(node)) {
        if (!inHorizontalScroll && screenWidth > 0 && (x < -edgeTolerance || x + width > screenWidth + edgeTolerance)) {
          issues.push({
            kind: "offscreen-horizontal",
            severity: "error",
            message: `Element "${label}" overflows horizontal screen bounds [${x}..${x + width}] vs [0..${screenWidth}]`,
            label,
            bounds: node.bounds,
          });
        }

        if (!inVerticalScroll && screenHeight > 0 && (y < -edgeTolerance || y + height > screenHeight + edgeTolerance)) {
          issues.push({
            kind: "offscreen-vertical",
            severity: "error",
            message: `Fixed element "${label}" overflows vertical screen bounds [${y}..${y + height}] vs [0..${screenHeight}]`,
            label,
            bounds: node.bounds,
          });
        }

        if (
          minTouchSize > 0 &&
          node.clickable &&
          !parentHasLargeTouchArea &&
          (width < minTouchSize || height < minTouchSize)
        ) {
          issues.push({
            kind: "small-touch-target",
            severity: "warn",
            message: `Clickable target "${label}" is ${Math.round(width / pixelRatio)}x${Math.round(height / pixelRatio)}dp (< ${minTouchDp}dp recommended minimum)`,
            label,
            bounds: node.bounds,
          });
        }
      }
    }

    const trimmedText = node.text.trim();
    if (
      checkTruncation &&
      trimmedText.length > 3 &&
      (trimmedText.endsWith("...") || trimmedText.endsWith("…")) &&
      !LOADING_ELLIPSIS_ALLOWLIST.some((pattern) => pattern.test(trimmedText))
    ) {
      issues.push({
        kind: "truncated-text",
        severity: "warn",
        message: `Text appears truncated: "${trimmedText}"`,
        label,
        bounds: node.bounds,
      });
    }

    // Check immediate leaf text siblings under the same container for overlaps.
    const leafSiblings = node.children.filter(
      (child) =>
        child.visible &&
        (!ignoreSystemBars || !isSystemChrome(child)) &&
        child.bounds !== null &&
        child.bounds.width > 0 &&
        child.bounds.height > 0 &&
        isLeafRenderable(child) &&
        child.text.trim().length > 0,
    );

    for (let i = 0; i < leafSiblings.length; i += 1) {
      for (let j = i + 1; j < leafSiblings.length; j += 1) {
        const a = leafSiblings[i];
        const b = leafSiblings[j];
        if (a.bounds === null || b.bounds === null) continue;
        const overlap = intersectionArea(a.bounds, b.bounds);
        if (overlap.width >= overlapTolerance && overlap.height >= overlapTolerance) {
          issues.push({
            kind: "overlap",
            severity: "error",
            message: `Sibling elements "${nodeLabel(a)}" and "${nodeLabel(b)}" overlap by ${overlap.width}x${overlap.height}px`,
            label: `${nodeLabel(a)} / ${nodeLabel(b)}`,
            bounds: a.bounds,
          });
        }
      }
    }

    const horizontal = isHorizontalScrollContainer(node, screenWidth);
    const vertical = isScrollContainer(node) && !horizontal;
    const nodeCoversTouch =
      node.clickable && node.bounds !== null && node.bounds.width >= minTouchSize && node.bounds.height >= minTouchSize;

    for (const child of node.children) {
      visit(child, inVerticalScroll || vertical, inHorizontalScroll || horizontal, parentHasLargeTouchArea || nodeCoversTouch);
    }
  };

  visit(root, false, false, false);

  return {
    passed: issues.every((issue) => issue.severity !== "error"),
    screenWidth,
    screenHeight,
    nodeCount,
    issues,
  };
}
