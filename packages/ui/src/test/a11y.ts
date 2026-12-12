import type { JSX } from "@solidjs/web";
import { render } from "@solidjs/web";
import axe from "axe-core";
import { flush } from "solid-js";

/**
 * WCAG 2.0, 2.1, and 2.2 success criteria at level A and AA. Level AAA is out
 * of scope: it is not expected of an application UI.
 *
 * axe skips a rule that has none of these tags, which keeps component checks
 * focused on the conformance target.
 */
const wcagTags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] as const;

export type A11yOptions = {
  /** Replace the WCAG tag filter, for example to add `best-practice`. */
  tags?: readonly string[];
  /** Per-rule axe configuration, for a documented exception. */
  rules?: axe.RuleObject;
  /**
   * Runs after the component mounts and before axe scans it. Use it to drive
   * the UI into a state that needs interaction, or to wait for async content.
   */
  ready?: () => void | Promise<void>;
};

/**
 * Mounts a Solid component into the document, runs axe-core against it, and
 * removes it again.
 *
 * The tests run in Vitest's browser mode, so axe sees the same DOM and styles
 * as a user's browser, including layout and color contrast.
 */
export async function checkA11y(
  markup: () => JSX.Element,
  options: A11yOptions = {},
): Promise<axe.AxeResults> {
  const container = document.createElement("div");
  container.dataset.a11yMount = "";
  // `appendChild` rather than `append`: `worker-configuration.d.ts` merges the
  // HTMLRewriter `Element.append(content, options)` signature into DOM's
  // `Element`, which makes `append(node)` fail to type-check in the app.
  // oxlint-disable-next-line unicorn/prefer-dom-node-append -- HTMLRewriter merges an incompatible append() signature.
  document.body.appendChild(container);

  const dispose = render(markup, container);

  try {
    flush();
    await options.ready?.();
    flush();
    await nextFrame();
    await nextFrame();

    return await axe.run(container, {
      runOnly: { type: "tag", values: [...(options.tags ?? wcagTags)] },
      ...(options.rules ? { rules: options.rules } : {}),
    });
  } finally {
    dispose();
    container.remove();
  }
}

/**
 * Fails the test with a readable report when axe finds a WCAG violation.
 * Returns the full results so a test can assert on passes or incompletes too.
 */
export async function expectNoA11yViolations(
  markup: () => JSX.Element,
  options: A11yOptions = {},
): Promise<axe.AxeResults> {
  const results = await checkA11y(markup, options);

  if (results.violations.length > 0) {
    throw new Error(formatA11yReport(results));
  }

  return results;
}

/** Formats axe results as the failure message a developer sees in the terminal. */
export function formatA11yReport(results: axe.AxeResults): string {
  const sections = [
    `Accessibility check failed with ${results.violations.length} WCAG violation${
      results.violations.length === 1 ? "" : "s"
    }.`,
  ];

  for (const [index, violation] of results.violations.entries()) {
    sections.push(formatViolation(violation, index));
  }

  if (results.incomplete.length > 0) {
    sections.push(
      `Manual review required for ${results.incomplete
        .map((incomplete) => incomplete.id)
        .join(", ")}.`,
    );
  }

  return sections.join("\n\n");
}

function formatViolation(violation: axe.Result, index: number): string {
  const nodes = violation.nodes.map((node) => {
    const target = formatTarget(node.target);
    const html = truncate(node.html.replaceAll(/\s+/gu, " "), 240);

    return [
      `  Target: ${target}`,
      `  Markup: ${html}`,
      indent(node.failureSummary ?? "  No failure summary provided.", "  "),
    ].join("\n");
  });

  return [
    `${index + 1}. ${violation.id} (${violation.impact ?? "unknown impact"})`,
    `   ${violation.help}`,
    `   ${formatWcagTags(violation.tags)}`,
    `   Rule: ${violation.helpUrl}`,
    ...nodes,
  ].join("\n");
}

/** Turns axe's `wcag412`/`wcag21aa` tags into `WCAG 4.1.2 (Level A)`. */
function formatWcagTags(tags: string[]): string {
  const criteria = unique(
    tags.map((tag) => successCriterion(tag)).filter((value) => isString(value)),
  );
  const levels = unique(
    tags.map((tag) => conformanceLevel(tag)).filter((value) => isString(value)),
  );
  const parts = [criteria.length > 0 ? `WCAG ${criteria.join(", ")}` : "", ...levels];

  return parts.filter((part) => part.length > 0).join(" · ");
}

const successCriterionTag = /^wcag(?<major>\d)(?<minor>\d)(?<criterion>\d+)$/u;
const conformanceLevelTag = /^wcag(?<version>2|21|22)(?<level>a{1,3})$/u;
const majorMinorDigits = /(?<major>\d)(?<minor>\d)/u;

function successCriterion(tag: string): string | null {
  const match = successCriterionTag.exec(tag);

  if (!match) {
    return null;
  }

  const { major = "", minor = "", criterion = "" } = match.groups ?? {};
  return `${major}.${minor}.${Number(criterion)}`;
}

function conformanceLevel(tag: string): string | null {
  const match = conformanceLevelTag.exec(tag);

  if (!match) {
    return null;
  }

  const { version = "", level = "" } = match.groups ?? {};
  return `Level ${level.toUpperCase()} (WCAG ${
    version === "2" ? "2.0" : version.replace(majorMinorDigits, "$<major>.$<minor>")
  })`;
}

function formatTarget(target: axe.UnlabelledFrameSelector): string {
  return target
    .map((selector) => (Array.isArray(selector) ? `>>> ${selector.join(" >>> ")}` : selector))
    .join(" ");
}

function truncate(value: string, maxLength: number): string {
  return value.length <= maxLength ? value : `${value.slice(0, maxLength - 1)}…`;
}

function indent(value: string, prefix: string): string {
  return value
    .split("\n")
    .map((line) => `${prefix}${line}`)
    .join("\n");
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

function isString(value: string | null): value is string {
  return value !== null;
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}
