/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/* ============================================================================
 * A floating surface placed by script, tied to its trigger
 *
 * A scroll moves the page on the compositor before any script runs for it,
 * so a surface written in px follows its trigger a frame late. Where the
 * browser has anchor positioning, the place is written as an offset from
 * the trigger's anchor, and the browser moves it with the trigger on that
 * frame. The script still decides the place (sides, flips, the edges it
 * keeps inside); only how it is written changes.
 *
 *   offset   from the trigger's box without its transforms (`anchor()`
 *            ignores them: a press's scale), taken when it is placed. Not
 *            read back from the surface: while a scroll runs, a tied box's
 *            client rect lags what is painted, and an offset read from it
 *            would add the scroll again
 *   fallback an anchor the browser can't use (another top layer) draws the
 *            px the script placed, as before
 *   shadow   the floating cast shadow copies the surface's place; it takes
 *            the same anchor
 * ========================================================================== */

let supported: boolean | undefined;

/** Whether the browser can tie a box to an anchor. */
export function anchorsSupported(): boolean {
  if (supported === undefined) {
    supported =
      typeof CSS !== 'undefined' &&
      typeof CSS.supports === 'function' &&
      CSS.supports('anchor-name: --a') &&
      CSS.supports('top: anchor(top, 0px)');
  }
  return supported;
}

/** An anchor name from a React id. */
export const anchorNameFor = (id: string) =>
  `--cds-float-${id.replace(/[^\w-]/g, '')}`;

const namesOn = (el: HTMLElement) =>
  (el.style.getPropertyValue('anchor-name') || '')
    .split(',')
    .map((n) => n.trim())
    .filter((n) => n && n !== 'none');

/** Adds `name` to an element's anchor names (a trigger can anchor more than one surface); returns how to take it off. */
export function tieAnchor(el: HTMLElement, name: string): () => void {
  if (!anchorsSupported()) {
    return () => {};
  }
  const now = namesOn(el);
  if (!now.includes(name)) {
    el.style.setProperty('anchor-name', [...now, name].join(', '));
  }
  return () => {
    const rest = namesOn(el).filter((n) => n !== name);
    if (rest.length) {
      el.style.setProperty('anchor-name', rest.join(', '));
    } else {
      el.style.removeProperty('anchor-name');
    }
  };
}

const placed = new WeakMap<HTMLElement, { left: number; top: number }>();

/** The floating cast shadow drawn for a surface (motion-core puts it just before it). */
const castShadowOf = (el: HTMLElement) => {
  const host = el.previousElementSibling;
  return host instanceof HTMLElement && host.classList.contains('cast-floating')
    ? host
    : null;
};

/** A trigger's box without its transforms (a press's scale about its center), client px: the box `anchor()` reads. */
export function anchorBox(el: HTMLElement): { left: number; top: number } {
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  if (cs.transform === 'none' && cs.scale === 'none') {
    return { left: r.left, top: r.top };
  }
  // Scaled: the layout box (`offsetWidth` is whole px, so within half a px while it's pressed).
  return {
    left: r.left - (el.offsetWidth - r.width) / 2,
    top: r.top - (el.offsetHeight - r.height) / 2,
  };
}

/**
 * Writes a box's place, in its containing block's px: as an offset from the
 * anchor `tie.name` (whose box is at `tie.left`, `tie.top` in the same px)
 * where the browser can tie them, else in px. `scale` is a zoomed surface's
 * (its own px are client px over it); a zoomed surface is written in px.
 */
export function writePlace(
  el: HTMLElement,
  left: number,
  top: number,
  tie: { name: string; left: number; top: number } | null,
  scale = 1
): void {
  placed.set(el, { left, top });
  const shadow = castShadowOf(el);
  if (tie && scale === 1 && anchorsSupported()) {
    // An anchor it can't use (in another top layer) falls back to its own px: the same place.
    el.style.setProperty('position-anchor', tie.name);
    el.style.left = `calc(anchor(left, ${tie.left}px) + ${left - tie.left}px)`;
    el.style.top = `calc(anchor(top, ${tie.top}px) + ${top - tie.top}px)`;
    shadow?.style.setProperty('position-anchor', tie.name);
    return;
  }
  el.style.removeProperty('position-anchor');
  shadow?.style.removeProperty('position-anchor');
  el.style.left = `${left / scale}px`;
  el.style.top = `${top / scale}px`;
}

/** The place last written (`writePlace`), in client px; else what its style says. */
export function placeOf(el: HTMLElement): { left: number; top: number } {
  return (
    placed.get(el) ?? {
      left: parseFloat(el.style.left) || 0,
      top: parseFloat(el.style.top) || 0,
    }
  );
}
