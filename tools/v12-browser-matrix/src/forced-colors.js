/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Probe: forced-colors border occlusion.
//
// Forced colors (Windows High Contrast) drops `box-shadow` and background
// colors, so an edge a component paints with a hairline shadow disappears
// unless the component also gives that element a border or an outline. The
// probe reads the same story twice, in one page: first with forced colors off
// (where does the component draw an edge?), then on (does that element still
// have a visible border or outline?). Then it checks, with a hit test on each
// forced border, that nothing sits on top of it: the element at the middle of
// the border strip is the element itself (a rail's opaque track at a higher
// z-index, a child laid over its parent's edge, covers the edge it should show).
//
// Numeric only: the computed border and outline of an element, a hit test.
//
// What counts as an edge in the default look: a border side with width and a
// color, or a hairline shadow (blur at most 1px with a spread or an offset of
// at least half a pixel; a soft elevation shadow is not an edge). What counts
// as visible in forced colors: a border side or an outline with width, a style
// other than none or hidden, and a color that is not transparent.
//
// The probe cannot see an edge a component paints only with a background
// color (a 1px div used as a rule); a declared `edges` selector in stories.js
// covers one of those by name.

/**
 * In the page: every shown element's border sides, outline and hairline
 * shadows, and in forced colors what covers each border.
 *
 * @param {{ occlusion: boolean }} options Whether to hit test borders.
 * @returns {Array<{
 *   index: number, sel: string,
 *   border: Record<string, number>, outline: number,
 *   hairline: string | null, covered: string | null,
 * }>} One row per shown element.
 */
export function edgeSnapshot({ occlusion }) {
  const mx = window.__mx;
  const SIDES = ['top', 'right', 'bottom', 'left'];

  /** A computed box-shadow's first hairline (blur <= 1px with a spread or offset), as text. */
  const hairlineOf = (shadow) => {
    if (!shadow || shadow === 'none') return null;
    const layers = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < shadow.length; i += 1) {
      const ch = shadow[i];
      if (ch === '(') depth += 1;
      else if (ch === ')') depth -= 1;
      else if (ch === ',' && depth === 0) {
        layers.push(shadow.slice(start, i));
        start = i + 1;
      }
    }
    layers.push(shadow.slice(start));
    for (const layer of layers) {
      const color = /[a-z-]+\([^)]*\)/.exec(layer);
      const numbers = (
        layer.replace(color ? color[0] : '', '').match(/-?[\d.]+px/g) || []
      ).map(parseFloat);
      const [x = 0, y = 0, blur = 0, spread = 0] = numbers;
      if (
        blur <= 1 &&
        (Math.abs(spread) >= 0.5 || Math.abs(x) >= 0.5 || Math.abs(y) >= 0.5) &&
        color &&
        mx.alpha(color[0]) >= 0.1
      ) {
        return layer.trim();
      }
    }
    return null;
  };

  /** Whether the point is inside every clipping ancestor's box. */
  const unclipped = (el, x, y) => {
    for (
      let a = el.parentElement;
      a && a !== document.documentElement;
      a = a.parentElement
    ) {
      const cs = getComputedStyle(a);
      if (/(auto|scroll|hidden|clip)/.test(cs.overflowX + cs.overflowY)) {
        const r = a.getBoundingClientRect();
        if (x < r.left || x > r.right || y < r.top || y > r.bottom)
          return false;
      }
    }
    return true;
  };

  const hasVisibleBorder = (styleObj) =>
    SIDES.some((side) => {
      const width = parseFloat(
        styleObj.getPropertyValue(`border-${side}-width`)
      );
      const style = styleObj.getPropertyValue(`border-${side}-style`);
      const color = styleObj.getPropertyValue(`border-${side}-color`);
      return (
        width > 0 &&
        style !== 'none' &&
        style !== 'hidden' &&
        mx.alpha(color) > 0
      );
    });

  const rows = [];
  mx.all().forEach((el, index) => {
    if (!mx.visible(el)) return;
    const cs = getComputedStyle(el);
    const forcedColorAdjust = cs.forcedColorAdjust || 'auto';
    const parentBordered =
      el.parentElement != null &&
      hasVisibleBorder(getComputedStyle(el.parentElement));
    const border = {};
    for (const side of SIDES) {
      const width = parseFloat(cs.getPropertyValue(`border-${side}-width`));
      const style = cs.getPropertyValue(`border-${side}-style`);
      const color = cs.getPropertyValue(`border-${side}-color`);
      border[side] =
        width > 0 &&
        style !== 'none' &&
        style !== 'hidden' &&
        mx.alpha(color) > 0
          ? width
          : 0;
    }
    const outlineWidth = parseFloat(cs.outlineWidth);
    const outline =
      outlineWidth > 0 &&
      cs.outlineStyle !== 'none' &&
      mx.alpha(cs.outlineColor) > 0
        ? outlineWidth
        : 0;
    const hairline = hairlineOf(cs.boxShadow);
    let covered = null;
    // A collapsed-border table cell shares each border with its neighbor: the hit
    // test at its edge returns the neighbor, which is not a cover.
    const shared =
      /^(TD|TH)$/.test(el.tagName) &&
      getComputedStyle(el.closest('table') ?? el).borderCollapse === 'collapse';
    if (occlusion && cs.pointerEvents !== 'none' && !shared) {
      const r = el.getBoundingClientRect();
      for (const side of SIDES) {
        const w = border[side];
        if (!w) continue;
        const along = side === 'top' || side === 'bottom';
        for (const t of [0.25, 0.5, 0.75]) {
          const x = along
            ? r.left + r.width * t
            : side === 'left'
              ? r.left + w / 2
              : r.right - w / 2;
          const y = along
            ? side === 'top'
              ? r.top + w / 2
              : r.bottom - w / 2
            : r.top + r.height * t;
          if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
          if (!unclipped(el, x, y)) continue;
          const hit = document.elementFromPoint(x, y);
          // The hit test snaps to whole pixels, so an element that only reaches the
          // strip by rounding is not a cover: the hit element's own box has to
          // hold the point with 0.75px to spare.
          const hr = hit ? hit.getBoundingClientRect() : null;
          // Only a layer that paints covers: an input laid over its own box, or a
          // paragraph of text, leaves the border strip showing.
          const hcs = hit ? getComputedStyle(hit) : null;
          const paints =
            hit &&
            Number(hcs.opacity) > 0.5 &&
            (mx.alpha(hcs.backgroundColor) > 0.5 ||
              hcs.backgroundImage !== 'none');
          if (
            paints &&
            hit &&
            hit !== el &&
            !hit.contains(el) &&
            x - hr.left >= 0.75 &&
            hr.right - x >= 0.75 &&
            y - hr.top >= 0.75 &&
            hr.bottom - y >= 0.75
          ) {
            covered = `${side} edge covered by ${mx.sel(hit)}`;
            break;
          }
        }
        if (covered) break;
      }
    }
    if (
      border.top ||
      border.right ||
      border.bottom ||
      border.left ||
      outline ||
      hairline
    ) {
      rows.push({
        index,
        sel: mx.sel(el),
        border,
        outline,
        hairline,
        forcedColorAdjust,
        parentBordered,
        covered,
      });
    }
  });
  return rows;
}

/**
 * The matrix's forced-colors probe for the story open in the page. The page's
 * context must have been created with `forcedColors: 'active'`.
 *
 * @param {import('@playwright/test').Page} page The page, a story open and settled.
 * @param {string[]} [edges] Selectors that must have a visible border or outline.
 * @returns {Promise<Array<{ selector: string, measured: string, threshold: string, check: string }>>}
 *   The failures, one per element selector and check.
 */
export async function probeForcedColors(page, edges = []) {
  await page.emulateMedia({ forcedColors: 'none' });
  const normal = await page.evaluate(edgeSnapshot, { occlusion: false });
  await page.emulateMedia({ forcedColors: 'active' });
  const active = await page.evaluate(
    () => window.matchMedia('(forced-colors: active)').matches
  );
  if (!active) {
    throw new Error(
      'forced colors did not turn on; the probe cannot run in this browser'
    );
  }
  const forced = await page.evaluate(edgeSnapshot, { occlusion: true });

  const forcedByIndex = new Map(forced.map((row) => [row.index, row]));
  const visibleForced = (row) =>
    row && (row.outline > 0 || Object.values(row.border).some((w) => w > 0));
  const failures = new Map();
  const add = (check, selector, measured, threshold) => {
    const key = `${check}|${selector}`;
    if (!failures.has(key))
      failures.set(key, { check, selector, measured, threshold });
  };

  for (const row of normal) {
    const drewEdge =
      row.hairline ||
      Object.values(row.border).some((w) => w > 0) ||
      row.outline > 0;
    if (!drewEdge) continue;
    const after = forcedByIndex.get(row.index);
    if (after && after.sel !== row.sel) continue; // not the same element any more
    // An element opting out of forced colors keeps its authored shadow and paint.
    if (
      row.forcedColorAdjust === 'none' ||
      after?.forcedColorAdjust === 'none'
    ) {
      continue;
    }
    // An inner hairline whose parent already provides a visible border in forced colors is not a lost edge.
    const onlyHairline =
      Boolean(row.hairline) &&
      !Object.values(row.border).some((w) => w > 0) &&
      row.outline === 0;
    if (onlyHairline && (after?.parentBordered || row.parentBordered)) continue;
    if (!visibleForced(after)) {
      add(
        'edge-lost',
        row.sel,
        `border 0px, outline none; default look draws ${row.hairline ? `a ${row.hairline} shadow` : 'an edge'}`,
        'a visible border or outline (>= 1px, not transparent)'
      );
    }
  }
  for (const row of forced) {
    if (row.covered) {
      add(
        'edge-covered',
        row.sel,
        row.covered,
        'the border is the top painted layer at its edge'
      );
    }
  }
  for (const selector of edges) {
    const row = await page.evaluate((s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      const cs = getComputedStyle(el);
      const sides = ['top', 'right', 'bottom', 'left'].map((side) =>
        cs.getPropertyValue(`border-${side}-style`) === 'none'
          ? 0
          : parseFloat(cs.getPropertyValue(`border-${side}-width`))
      );
      return {
        border: Math.max(...sides),
        outline: cs.outlineStyle === 'none' ? 0 : parseFloat(cs.outlineWidth),
      };
    }, selector);
    if (!row)
      add(
        'edge-missing',
        selector,
        'selector matches nothing',
        'an element with a visible border or outline'
      );
    else if (row.border <= 0 && row.outline <= 0) {
      add(
        'edge-lost',
        selector,
        `border ${row.border}px, outline ${row.outline}px`,
        'a visible border or outline (>= 1px)'
      );
    }
  }
  return [...failures.values()].map((f) => ({
    ...f,
    probe: `forced-colors/${f.check}`,
  }));
}
