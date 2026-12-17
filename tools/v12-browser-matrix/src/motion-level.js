/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Probe: the motion level reaches every transition and animation.
//
// With `data-motion-level="none"` on `<html>` (and the reduced-motion media
// query on), the motion tokens collapse and a duration written through them
// computes to 0. A transition or an animation that still computes longer is a
// leak: a literal duration, or a token that does not follow the level.
//
// The threshold is "at once": a computed duration of more than `MAX_MS` fails
// (1 ms; the clock at `none` is 0, the 1 ms allows for rounding in an engine
// that clamps). Every element, its `::before` and `::after` included, hidden
// ones too, since a closed panel's transition runs when it opens. Only
// durations are read, not delays, and a transition whose property list is
// `none` does not count.

/** The longest computed duration allowed at motion level `none`, in ms. */
export const MAX_MS = 1;

/**
 * In the page: every transition and animation longer than the threshold, one
 * row per element, pseudo-element and kind.
 *
 * @param {{ maxMs: number }} options The threshold.
 * @returns {Array<{ sel: string, pseudo: string, kind: string, name: string, ms: number }>}
 *   The offenders, the longest duration of each.
 */
export function motionSnapshot({ maxMs }) {
  const mx = window.__mx;
  const toMs = (text) => {
    const t = text.trim();
    return t.endsWith('ms') ? parseFloat(t) : parseFloat(t) * 1000;
  };
  const list = (text) => text.split(',').map((s) => s.trim());
  const rows = [];
  for (const el of [document.documentElement, ...mx.all()]) {
    for (const pseudo of ['', '::before', '::after']) {
      const cs = getComputedStyle(el, pseudo || null);
      if (pseudo && (cs.content === 'none' || cs.content === 'normal'))
        continue;
      const found = [];
      const tDur = list(cs.transitionDuration);
      const tProp = list(cs.transitionProperty);
      for (let i = 0; i < Math.max(tDur.length, tProp.length); i += 1) {
        const ms = toMs(tDur[i % tDur.length]);
        const name = tProp[i % tProp.length];
        if (name !== 'none' && ms > maxMs)
          found.push({ kind: 'transition', name, ms });
      }
      const aDur = list(cs.animationDuration);
      const aName = list(cs.animationName);
      for (let i = 0; i < aName.length; i += 1) {
        const ms = toMs(aDur[i % aDur.length]);
        if (aName[i] !== 'none' && ms > maxMs)
          found.push({ kind: 'animation', name: aName[i], ms });
      }
      for (const kind of ['transition', 'animation']) {
        const of = found.filter((f) => f.kind === kind);
        if (!of.length) continue;
        const worst = of.reduce((a, b) => (b.ms > a.ms ? b : a));
        rows.push({
          sel: mx.sel(el),
          pseudo,
          kind,
          name: [...new Set(of.map((f) => f.name))].join(', '),
          ms: worst.ms,
        });
      }
    }
  }
  return rows;
}

/**
 * The matrix's motion-level probe for the story open in the page.
 *
 * @param {import('@playwright/test').Page} page The page, a story open and settled.
 * @returns {Promise<Array<{ probe: string, selector: string, measured: string, threshold: string }>>}
 *   The failures, one per element, pseudo-element and kind.
 */
export async function probeMotionLevel(page) {
  const level = await page.evaluate(
    () => document.documentElement.dataset.motionLevel
  );
  if (level !== 'none') {
    throw new Error(
      `data-motion-level is ${level}, not none; the probe cannot run`
    );
  }
  const rows = await page.evaluate(motionSnapshot, { maxMs: MAX_MS });
  const seen = new Map();
  for (const row of rows) {
    const selector = `${row.sel}${row.pseudo}`;
    const key = `${selector}|${row.kind}`;
    if (!seen.has(key)) {
      seen.set(key, {
        probe: `motion-level/${row.kind}`,
        selector,
        measured: `${row.kind} ${row.name} ${row.ms}ms`,
        threshold: `<= ${MAX_MS}ms at data-motion-level="none"`,
      });
    }
  }
  return [...seen.values()];
}
