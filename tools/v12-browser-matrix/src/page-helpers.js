/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The few functions every probe needs inside the page, installed once as
// `window.__mx` before the story's scripts run (`page.addInitScript`). A probe
// is a function passed to `page.evaluate`, which has no access to this module,
// so what they share lives on the page.
//
// `installHelpers` is self-contained: it is serialized into the page.

/**
 * Defines `window.__mx`.
 *
 * - `sel(el)`: a short CSS-like path for a report, `tag.class.class[role]`
 *   with the first three classes that are not generated names.
 * - `selUp(el)`: the same, with the nearest classed ancestor for an element
 *   that has no class of its own (`div in div.cds-menu`).
 * - `all()`: every element a probe looks at: the story's own, none of
 *   Storybook's loader and error screens, scripts or styles.
 * - `visible(el)`: a box with area, shown, not transparent.
 * - `alpha(color)`: the alpha of a computed color string.
 */
export function installHelpers() {
  const SKIP = new Set([
    'SCRIPT',
    'STYLE',
    'NOSCRIPT',
    'LINK',
    'META',
    'TEMPLATE',
    'HEAD',
    'TITLE',
  ]);
  const mx = {
    sel(el) {
      const tag = el.tagName.toLowerCase();
      const raw = el.getAttribute('class') ?? '';
      const classes = raw
        .split(/\s+/)
        .filter((c) => c && !/\d{3,}|^_|^css-|^cds--v12-(light|dark)$/.test(c))
        .slice(0, 3);
      const role = el.getAttribute('role');
      return (
        tag +
        (classes.length ? '.' + classes.join('.') : '') +
        (!classes.length && role ? '[role=' + role + ']' : '')
      );
    },
    /** `sel`, and for an element with no class of its own, its nearest classed ancestor too. */
    selUp(el) {
      const own = mx.sel(el);
      if (own.includes('.') || own.includes('[')) return own;
      for (
        let a = el.parentElement;
        a && a !== document.body;
        a = a.parentElement
      ) {
        const up = mx.sel(a);
        if (up.includes('.')) return own + ' in ' + up;
      }
      return own;
    },
    all() {
      const list = [];
      for (const el of document.body.querySelectorAll('*')) {
        if (SKIP.has(el.tagName)) continue;
        if (
          el.closest(
            '.sb-wrapper, .sb-errordisplay, .sb-nopreview, #storybook-docs'
          )
        ) {
          continue;
        }
        list.push(el);
      }
      return list;
    },
    visible(el) {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return false;
      const cs = getComputedStyle(el);
      return (
        cs.visibility === 'visible' &&
        cs.display !== 'none' &&
        Number(cs.opacity) > 0
      );
    },
    alpha(color) {
      const c = String(color).trim().toLowerCase();
      if (c === 'transparent') return 0;
      const slash = /\/\s*([\d.]+)(%?)\s*\)$/.exec(c);
      if (slash) return slash[2] ? Number(slash[1]) / 100 : Number(slash[1]);
      const rgba = /^rgba\(([^)]*)\)$/.exec(c);
      if (rgba) {
        const parts = rgba[1].split(',');
        return parts.length === 4 ? Number(parts[3]) : 1;
      }
      return 1;
    },
  };
  window.__mx = mx;
}
