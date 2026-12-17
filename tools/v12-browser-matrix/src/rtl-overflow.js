/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Probes on the page's geometry: horizontal overflow, a fixed header covering
// content, and right-to-left mirroring. Rects and scroll widths only.
//
// - overflow: the document is not wider than the viewport (scrollWidth against
//   clientWidth). On a narrow viewport this is the 375 px check; in
//   `dir="rtl"` it is the same check, since overflow toward the start side
//   counts in a right-to-left document.
// - covered: with the page at the top, no text or control sits under a fixed or
//   sticky header (a top-anchored bar that spans most of the width): a hit test
//   at the element's center returns the header or something inside it.
// - mirror: the story open left to right and right to left, each sampled
//   control's center moves to its mirror image about the viewport's middle,
//   within 2 px. A control in the middle (centered) is not judged; a control
//   that stays put (a physical `left`) fails.

/** How far a mirrored center may be from where mirroring puts it, in px. */
export const MIRROR_TOLERANCE_PX = 2;

/** The most mirror failures one story reports. */
export const MIRROR_CAP = 8;

/**
 * In the page: how far past the viewport the document reaches, the element
 * reaching furthest (not clipped by a scrolling or clipping ancestor), and the
 * content a fixed header covers.
 *
 * @returns {{
 *   viewport: number, scrollWidth: number, clientWidth: number,
 *   widest: { sel: string, left: number, right: number } | null,
 *   covered: Array<{ sel: string, by: string, y: number }>,
 * }} The geometry.
 */
export function overflowSnapshot() {
  const mx = window.__mx;
  const doc = document.documentElement;
  const viewport = doc.clientWidth;
  const clippedHorizontally = (el) => {
    for (let a = el.parentElement; a && a !== doc; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (/(auto|scroll|hidden|clip)/.test(cs.overflowX)) {
        const r = a.getBoundingClientRect();
        if (r.left >= -1 && r.right <= viewport + 1) return true;
      }
    }
    return false;
  };
  let widest = null;
  const fixed = [];
  for (const el of mx.all()) {
    if (!mx.visible(el)) continue;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    if (
      (cs.position === 'fixed' || cs.position === 'sticky') &&
      r.top <= 1 &&
      r.bottom > 0
    ) {
      if (r.height <= innerHeight * 0.35 && r.width >= viewport * 0.8)
        fixed.push({ el, r });
    }
    const out = Math.max(r.right - viewport, -r.left);
    if (out > 1 && !clippedHorizontally(el) && cs.position !== 'fixed') {
      if (!widest || out > Math.max(widest.right - viewport, -widest.left)) {
        widest = {
          sel: mx.selUp(el),
          left: Math.round(r.left),
          right: Math.round(r.right),
        };
      }
    }
  }
  const covered = [];
  if (fixed.length && scrollY === 0) {
    const LEAF =
      'a, button, input, select, textarea, label, h1, h2, h3, h4, h5, h6, p, li, td, th, span';
    for (const el of mx.all()) {
      if (!mx.visible(el) || !el.matches(LEAF)) continue;
      if (fixed.some(({ el: header }) => header.contains(el))) continue;
      const hasText = [...el.childNodes].some(
        (n) => n.nodeType === 3 && n.textContent.trim()
      );
      if (!hasText && !el.matches('button, input, select, textarea, a'))
        continue;
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      if (x < 0 || x >= innerWidth || y < 0 || y >= innerHeight) continue;
      const header = fixed.find(({ r: h }) => y >= h.top && y <= h.bottom);
      if (!header) continue;
      const hit = document.elementFromPoint(x, y);
      if (hit && header.el.contains(hit) && !el.contains(hit)) {
        covered.push({
          sel: mx.sel(el),
          by: mx.sel(header.el),
          y: Math.round(y),
        });
      }
    }
  }
  return {
    viewport,
    scrollWidth: doc.scrollWidth,
    clientWidth: doc.clientWidth,
    widest,
    covered: covered.slice(0, 6),
  };
}

/**
 * In the page: the centers of up to 24 sampled controls and text blocks, in
 * document order, each keyed so the same element is found in the other
 * direction's load.
 *
 * @returns {{ width: number, items: Array<{ key: string, sel: string, cx: number, w: number }> }}
 *   The viewport width and the sample.
 */
export function mirrorSnapshot() {
  const mx = window.__mx;
  const width = document.documentElement.clientWidth;
  const TAKE =
    'button, input, textarea, select, a[href], [role=tab], [role=menuitem], [role=switch], th, h1, h2, h3, h4, label';
  const counts = new Map();
  const items = [];
  for (const el of mx.all()) {
    if (items.length >= 24) break;
    if (!el.matches(TAKE) || !mx.visible(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width > width * 0.6 || r.right < 0 || r.left > width) continue;
    const base = `${mx.sel(el)}|${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 24)}`;
    const n = (counts.get(base) ?? 0) + 1;
    counts.set(base, n);
    items.push({
      key: `${base}#${n}`,
      sel: mx.sel(el),
      cx: r.left + r.width / 2,
      w: r.width,
    });
  }
  return { width, items };
}

/**
 * The overflow and header-cover probes for the story open in the page.
 *
 * @param {import('@playwright/test').Page} page The page, a story open and settled.
 * @param {{ check?: ('overflow' | 'covered')[] }} [options] Which checks.
 * @returns {Promise<Array<{ probe: string, selector: string, measured: string, threshold: string }>>}
 *   The failures.
 */
export async function probeOverflow(
  page,
  { check = ['overflow', 'covered'] } = {}
) {
  const snap = await page.evaluate(overflowSnapshot);
  const out = [];
  if (check.includes('overflow') && snap.scrollWidth > snap.clientWidth) {
    out.push({
      probe: 'overflow/horizontal',
      selector: snap.widest?.sel ?? 'html',
      measured: `scrollWidth ${snap.scrollWidth}px over clientWidth ${snap.clientWidth}px${
        snap.widest
          ? ` (reaches ${snap.widest.left} to ${snap.widest.right})`
          : ''
      }`,
      threshold: 'scrollWidth <= clientWidth',
    });
  }
  if (check.includes('covered')) {
    for (const c of snap.covered) {
      out.push({
        probe: 'overflow/covered',
        selector: c.sel,
        measured: `covered by fixed ${c.by} at y=${c.y}`,
        threshold: 'no content under a fixed header at the top of the page',
      });
    }
  }
  return out;
}

/**
 * The mirror probe: compares a story's left to right sample with its right to
 * left one.
 *
 * @param {{ width: number, items: Array<{ key: string, sel: string, cx: number }> }} ltr The left to right sample.
 * @param {{ width: number, items: Array<{ key: string, sel: string, cx: number }> }} rtl The right to left sample.
 * @returns {Array<{ probe: string, selector: string, measured: string, threshold: string }>}
 *   The failures, at most `MIRROR_CAP`.
 */
export function compareMirror(ltr, rtl) {
  const byKey = new Map(rtl.items.map((i) => [i.key, i]));
  const out = [];
  for (const item of ltr.items) {
    const other = byKey.get(item.key);
    if (!other) continue;
    if (Math.abs(item.cx - ltr.width / 2) <= MIRROR_TOLERANCE_PX) continue; // centered
    const expected = ltr.width - item.cx;
    const delta = Math.abs(other.cx - expected);
    if (delta > MIRROR_TOLERANCE_PX) {
      out.push({
        probe: 'rtl/mirror',
        selector: item.sel,
        measured: `center ${item.cx.toFixed(1)} left to right, ${other.cx.toFixed(1)} right to left, ${expected.toFixed(1)} expected (off by ${delta.toFixed(1)}px)`,
        threshold: `mirrored center within ${MIRROR_TOLERANCE_PX}px`,
      });
      if (out.length >= MIRROR_CAP) break;
    }
  }
  return out;
}
