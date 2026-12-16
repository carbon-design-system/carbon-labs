/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The accessibility checks: what a component's stories give assistive
// technology (roles, names, attributes, the Tab order) and what axe-core finds
// in them. They run in the load tier, with the stories of the components a
// change touches, each on its story in the built Storybook.

import { createRequire } from 'node:module';

// The WCAG 2.0 and 2.1 A and AA rules; axe-core's best practices are left out.
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
// Rules left off, each with its reason (none today).
const OFF_RULES = [];

/**
 * Every check, per component and story:
 *
 *   id         <component>/<what>
 *   component  the component's folder
 *   story      the story's id after `--` (`platform-mac`)
 *   themes     the themes it runs in (default: the Storybook's own)
 *   checks     [kind, options], in order (`CHECKS` below)
 */
export const A11Y = [
  {
    id: 'keyboard-shortcut/default',
    component: 'KeyboardShortcut',
    story: 'default',
    checks: [
      ['noViolations'],
      // Display only: nothing in it takes focus.
      ['tabSkips', { selector: 'kbd.cds--keyboard-shortcut' }],
    ],
  },
  {
    id: 'keyboard-shortcut/plain',
    component: 'KeyboardShortcut',
    story: 'plain',
    checks: [['noViolations']],
  },
  {
    id: 'keyboard-shortcut/platform-mac',
    component: 'KeyboardShortcut',
    story: 'platform-mac',
    checks: [
      // Only the words reach the accessibility tree; the glyphs are hidden.
      [
        'ariaSnapshot',
        { selector: '#storybook-root', snapshot: '- text: Shift Command P' },
      ],
      ['noViolations'],
    ],
  },
  {
    id: 'keyboard-shortcut/platform-other',
    component: 'KeyboardShortcut',
    story: 'platform-other',
    checks: [
      [
        'ariaSnapshot',
        { selector: '#storybook-root', snapshot: '- text: Control Shift P' },
      ],
      ['noViolations'],
    ],
  },
  {
    id: 'keyboard-shortcut/inside-menu',
    component: 'KeyboardShortcut',
    story: 'inside-menu',
    checks: [
      [
        'ariaSnapshot',
        {
          role: 'menu',
          name: 'KeyboardShortcut',
          snapshot: `
- menu "KeyboardShortcut":
  - menuitem "Cut Command X"
  - menuitem "Copy Command C"
  - menuitem "Paste Command V"
  - menuitem "Rename Command R" [disabled]
  - separator
  - menuitem "Delete Delete"
`,
        },
      ],
      ['noViolations'],
    ],
  },
];

/**
 * A role and a name as a locator.
 *
 * @param {import('@playwright/test').Page} page The page.
 * @param {{ role?: string, name?: string | RegExp, selector?: string }} o
 *   A role, with its accessible name, or a selector.
 * @returns {import('@playwright/test').Locator} The locator.
 */
function locate(page, { role, name, selector }) {
  if (selector) {
    return page.locator(selector);
  }
  return page.getByRole(role, name === undefined ? {} : { name });
}

/**
 * What axe-core finds on the page: each violation's rule, impact and the
 * elements it names, and the text whose contrast it could not decide (the
 * color-contrast rule's incomplete results), with why.
 *
 * @param {import('@playwright/test').Page} page The page, with its story open.
 * @returns {Promise<{ violations: { id: string, impact: string, nodes: string[] }[], contrastUndecided: { target: string, why: string }[] }>} The findings.
 */
export async function axeFindings(page) {
  const axe = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
  await page.addScriptTag({ path: axe });
  return page.evaluate(
    async ([tags, off]) => {
      const result = await window.axe.run(document, {
        runOnly: { type: 'tag', values: tags },
        rules: Object.fromEntries(off.map((id) => [id, { enabled: false }])),
      });
      return {
        violations: result.violations.map((v) => ({
          id: v.id,
          impact: v.impact,
          nodes: v.nodes.map((n) => n.target.join(' ')),
        })),
        contrastUndecided: result.incomplete
          .filter((v) => v.id === 'color-contrast')
          .flatMap((v) => v.nodes)
          .map((n) => ({
            target: n.target.join(' '),
            why: n.any[0]?.data?.messageKey ?? 'unknown',
          })),
      };
    },
    [AXE_TAGS, OFF_RULES]
  );
}

/**
 * A one-line account of the text whose contrast axe-core could not decide:
 * how many, by why, and a few of them.
 *
 * @param {{ target: string, why: string }[]} nodes The undecided text.
 * @returns {string} The account.
 */
export function undecidedSummary(nodes) {
  const by = new Map();
  for (const n of nodes) {
    by.set(n.why, (by.get(n.why) ?? 0) + 1);
  }
  const reasons = [...by].map(([why, k]) => `${why} ${k}`).join(', ');
  const some = nodes
    .slice(0, 3)
    .map((n) => n.target)
    .join('; ');
  return `${nodes.length} node(s) undecided (${reasons}), such as ${some}`;
}

/** Each kind of check, run on a page with its story open. */
export const CHECKS = {
  /**
   * axe-core finds no WCAG A or AA violation on the page. Text whose contrast
   * it can't decide (pseudo-element content, glyphs) is listed in the output
   * and as an annotation, and does not fail: contrast is not covered by axe
   * for that text, which is KeyboardShortcut's glyph keys.
   */
  async noViolations(page, expect, o, info) {
    const { violations, contrastUndecided } = await axeFindings(page);
    if (contrastUndecided.length) {
      const description = undecidedSummary(contrastUndecided);
      console.log(`${info?.title ?? 'axe'}: color-contrast ${description}`);
      info?.annotations.push({
        type: 'axe color-contrast incomplete',
        description,
      });
    }
    expect(violations, 'axe-core violations').toEqual([]);
  },
  /** An element's accessibility tree matches a snapshot. */
  async ariaSnapshot(page, expect, o) {
    await expect(locate(page, o)).toMatchAriaSnapshot(o.snapshot);
  },
  /** An element has an attribute, with a value. */
  async attribute(page, expect, o) {
    await expect(locate(page, o)).toHaveAttribute(o.attribute, o.value);
  },
  /** An element is visible: its role and name reach the tree. */
  async visible(page, expect, o) {
    await expect(locate(page, o)).toBeVisible();
  },
  /** The first Tab focuses an element. */
  async tabFocuses(page, expect, o) {
    await page.keyboard.press('Tab');
    await expect(locate(page, o)).toBeFocused();
  },
  /** Tab focuses none of an element's matches, nor anything in them. */
  async tabSkips(page, expect, o) {
    await page.keyboard.press('Tab');
    const matches = page.locator(o.selector);
    const count = await matches.count();
    expect(count, `matches of ${o.selector}`).toBeGreaterThan(0);
    for (let k = 0; k < count; k += 1) {
      await expect(matches.nth(k)).not.toBeFocused();
    }
    await expect(page.locator(`${o.selector} :focus`)).toHaveCount(0);
  },
};

/**
 * The checks for one unit of the plan.
 *
 * @param {string} unit A unit (`components/KeyboardShortcut`).
 * @param {typeof A11Y} [entries] The checks, when not `A11Y`.
 * @returns {typeof A11Y} Its checks.
 */
export function forUnit(unit, entries = A11Y) {
  return entries.filter((e) => `components/${e.component}` === unit);
}

/**
 * The story a check runs on, among a unit's stories.
 *
 * @param {{ id: string }[]} stories The unit's stories.
 * @param {{ story: string }} entry The check.
 * @returns {string | null} The story's id, or null when the unit has none.
 */
export function storyOf(stories, entry) {
  return stories.find((s) => s.id.endsWith(`--${entry.story}`))?.id ?? null;
}
