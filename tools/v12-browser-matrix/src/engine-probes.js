/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Probes for the engines that parse CSS differently (WebKit, Firefox): the
// fallbacks the v12 components write for a feature an engine lacks (`@container
// scroll-state()`, `round()`), SVG stroke caps, the page-level mat's clip, and
// plain geometry. Numbers and computed values only.
//
// - engine/console-error: a console or page error while the story loads and its
//   steps run (the 404 for /favicon.ico, which Storybook's static server has no
//   file for, is not one).
// - engine/bounds: a declared element is on the page, has a box, and lies inside
//   the viewport (a rect, with 1px for rounding).
// - engine/fallback: a declared property of a declared element (or its
//   pseudo-element) computes to a value that is not the unset or invalid one a
//   missing fallback leaves (`auto`, `none`, a transparent color), or equals the
//   value the fallback sets.

/**
 * In the page: each declared bound's rect, and each declared fallback's
 * computed value.
 *
 * @param {{
 *   bounds: Array<{ selector: string }>,
 *   fallbacks: Array<{ selector: string, pseudo?: string, prop: string }>,
 * }} declared What to read.
 * @returns {{
 *   viewport: { width: number, height: number },
 *   bounds: Array<{ selector: string, found: boolean, rect?: number[], shown?: boolean }>,
 *   fallbacks: Array<{ selector: string, pseudo: string, prop: string, found: boolean, value?: string }>,
 * }} What it read.
 */
export function engineSnapshot({ bounds, fallbacks }) {
  const doc = document.documentElement;
  return {
    viewport: { width: doc.clientWidth, height: window.innerHeight },
    bounds: bounds.map(({ selector }) => {
      const el = document.querySelector(selector);
      if (!el) return { selector, found: false };
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return {
        selector,
        found: true,
        rect: [r.left, r.top, r.width, r.height],
        shown: cs.visibility === 'visible' && cs.display !== 'none',
      };
    }),
    fallbacks: fallbacks.map(({ selector, pseudo = '', prop }) => {
      const el = document.querySelector(selector);
      if (!el) return { selector, pseudo, prop, found: false };
      return {
        selector,
        pseudo,
        prop,
        found: true,
        value: getComputedStyle(el, pseudo || null)
          .getPropertyValue(prop)
          .trim(),
      };
    }),
  };
}

/**
 * In the page: which CSS features the engine has, for the report's notes.
 *
 * @returns {Record<string, boolean>} Feature name to support.
 */
export function supportSnapshot() {
  return {
    'round()': CSS.supports('inline-size', 'round(down, 10px, 1px)'),
    'container-type: scroll-state': CSS.supports(
      'container-type',
      'scroll-state'
    ),
    'relative color (oklab from)': CSS.supports(
      'color',
      'oklab(from #f9fafd l a b)'
    ),
    'color-mix in oklch': CSS.supports(
      'color',
      /* oklch-ok: a feature probe; it only asks whether the engine parses the form and mixes no real color */
      'color-mix(in oklch, red, blue)'
    ),
    'anchor positioning': CSS.supports('position-anchor', '--a'),
  };
}

/** A message that is the same from run to run: no numbers that move, no host. */
function normalize(text) {
  return text
    .replace(/https?:\/\/[^\s)]+/g, '<url>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
}

/** Whether a console error is the missing favicon, which is not the story's. */
const isFavicon = (text) => /favicon\.ico/.test(text);

/**
 * The engine probes for the story open in the page.
 *
 * @param {import('@playwright/test').Page} page The page, a story open and settled.
 * @param {object} entry The story's row in stories.js.
 * @param {string[]} errors What `collectErrors` gathered since the story began to load.
 * @returns {Promise<Array<{ probe: string, selector: string, measured: string, threshold: string }>>}
 *   The failures.
 */
export async function probeEngine(page, entry, errors) {
  const out = [];
  for (const error of errors) {
    if (isFavicon(error)) continue;
    out.push({
      probe: 'engine/console-error',
      selector: normalize(error),
      measured: 'an error in the console while the story loaded',
      threshold: 'no console or page errors',
    });
  }
  const bounds = entry.bounds ?? [];
  const fallbacks = entry.fallbacks ?? [];
  const snap = await page.evaluate(engineSnapshot, { bounds, fallbacks });

  for (const b of snap.bounds) {
    if (!b.found) {
      out.push({
        probe: 'engine/bounds',
        selector: b.selector,
        measured: 'selector matches nothing',
        threshold: 'the element is on the page',
      });
      continue;
    }
    const [x, y, w, h] = b.rect;
    const { width, height } = snap.viewport;
    const inside =
      x >= -1 && y >= -1 && x + w <= width + 1 && y + h <= height + 1;
    if (!b.shown || w <= 0 || h <= 0 || !inside) {
      out.push({
        probe: 'engine/bounds',
        selector: b.selector,
        measured: `${b.shown ? '' : 'hidden, '}${Math.round(w)}x${Math.round(h)} at ${Math.round(x)},${Math.round(y)} in a ${width}x${height} viewport`,
        threshold: 'a visible box inside the viewport',
      });
    }
  }

  fallbacks.forEach((declared, i) => {
    const got = snap.fallbacks[i];
    const where = `${declared.selector}${declared.pseudo ?? ''}`;
    if (!got.found) {
      out.push({
        probe: 'engine/fallback',
        selector: `${where} ${declared.prop}`,
        measured: 'selector matches nothing',
        threshold: 'the element is on the page',
      });
      return;
    }
    const bad = declared.notIn?.includes(got.value) || got.value === '';
    const wrong =
      declared.equals !== undefined && got.value !== declared.equals;
    if (bad || wrong) {
      out.push({
        probe: 'engine/fallback',
        selector: `${where} ${declared.prop}`,
        measured: `${declared.prop}: ${got.value || '(empty)'}`,
        threshold:
          declared.equals !== undefined
            ? `${declared.prop}: ${declared.equals}`
            : `${declared.prop} not ${declared.notIn.join(' or ')}`,
      });
    }
  });
  return out;
}

/**
 * One line for the report's notes: the engine's version and its CSS support.
 *
 * @param {import('@playwright/test').Page} page A page in the engine.
 * @param {string} engineName The project name.
 * @param {string} version The browser's version.
 * @returns {Promise<string>} The line.
 */
export async function supportLine(page, engineName, version) {
  const support = await page.evaluate(supportSnapshot);
  return `${engineName} ${version}: ${Object.entries(support)
    .map(([k, v]) => `${k} ${v ? 'yes' : 'no'}`)
    .join(', ')}`;
}
