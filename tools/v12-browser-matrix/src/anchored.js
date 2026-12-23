/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Probe: an overlay opens next to what opened it.
//
// A menu, popover or tooltip is placed against its trigger. When the placement
// is lost (an anchor that did not resolve, a position that was never set) the
// panel lands at the page's top left corner. The probe compares two rects: the
// distance between the trigger's box and the panel's box, in px, must be at most
// `MAX_GAP_PX`. Rects only.

/** The farthest the panel's box may be from the trigger's box, in px. */
export const MAX_GAP_PX = 64;

/**
 * In the page: the gap between the trigger's box and the panel's box.
 *
 * @param {{ trigger: string, panel: string }} selectors The two elements.
 * @returns {{ missing?: string, gap?: number, trigger?: object, panel?: object }} The gap, or
 *   which selector matched nothing.
 */
export function anchorSnapshot({ trigger, panel }) {
  const t = document.querySelector(trigger);
  const p = document.querySelector(panel);
  if (!t) return { missing: trigger };
  if (!p) return { missing: panel };
  const a = t.getBoundingClientRect();
  const b = p.getBoundingClientRect();
  const dx = Math.max(0, a.left - b.right, b.left - a.right);
  const dy = Math.max(0, a.top - b.bottom, b.top - a.bottom);
  const box = (r) => ({
    x: Math.round(r.left),
    y: Math.round(r.top),
    w: Math.round(r.width),
    h: Math.round(r.height),
  });
  return { gap: Math.hypot(dx, dy), trigger: box(a), panel: box(b) };
}

/**
 * The anchoring probe for the story open in the page, its overlay open.
 *
 * @param {import('@playwright/test').Page} page The page.
 * @param {{ trigger: string, panel: string }} selectors The trigger and the panel.
 * @returns {Promise<Array<{ probe: string, selector: string, measured: string, threshold: string }>>}
 *   The failure, if the panel is far from its trigger.
 */
export async function probeAnchored(page, selectors) {
  const snap = await page.evaluate(anchorSnapshot, selectors);
  if (snap.missing) {
    return [
      {
        probe: 'overlay/anchored',
        selector: snap.missing,
        measured: "selector matches nothing after the story's steps",
        threshold: 'the trigger and the panel are on the page',
      },
    ];
  }
  if (snap.gap <= MAX_GAP_PX) return [];
  const show = (r) => `${r.w}x${r.h} at ${r.x},${r.y}`;
  return [
    {
      probe: 'overlay/anchored',
      selector: selectors.panel,
      measured: `panel ${show(snap.panel)} is ${Math.round(snap.gap)}px from its trigger ${show(snap.trigger)}`,
      threshold: `<= ${MAX_GAP_PX}px from the trigger`,
    },
  ];
}
