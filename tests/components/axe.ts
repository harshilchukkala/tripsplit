import axe from "axe-core";
import { expect } from "vitest";

/**
 * Runs axe-core against rendered markup and fails with a readable list of violations.
 * Colour contrast is checked against the real stylesheet in the browser audit instead (jsdom has no
 * layout or computed colours), and `region` is off because components are rendered outside a page.
 */
export async function expectNoAxeViolations(root: Element = document.body) {
  const result = await axe.run(root, {
    rules: { "color-contrast": { enabled: false }, region: { enabled: false } },
    resultTypes: ["violations"],
  });
  const summary = result.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect(summary).toEqual([]);
}
