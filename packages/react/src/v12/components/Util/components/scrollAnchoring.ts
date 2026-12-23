/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/*
 * The browser's scroll anchoring, off on a scroller for a while: for a part
 * that changes height, or moves the scroll itself, and must not have the
 * scroll moved under it too. Every part that does so holds it here, so two on
 * one scroller can't restore each other's `none`: the scroller's own inline
 * value comes back once the last of them has let go.
 */

interface Held {
  count: number;
  value: string;
  priority: string;
}

/** The scrollers held, shared by every holder on them. */
const scrollers = new WeakMap<HTMLElement, Held>();

/**
 * Scroll anchoring off on `el` until every holder has let go. Returns this
 * holder's let-go; calling it again does nothing.
 */
export function holdScrollAnchoring(el: HTMLElement): () => void {
  const held = scrollers.get(el) ?? {
    count: 0,
    value: el.style.getPropertyValue('overflow-anchor'),
    priority: el.style.getPropertyPriority('overflow-anchor'),
  };
  scrollers.set(el, held);
  held.count++;
  el.style.setProperty('overflow-anchor', 'none');
  let holding = true;
  return () => {
    if (!holding) {
      return;
    }
    holding = false;
    if (--held.count > 0) {
      return;
    }
    scrollers.delete(el);
    if (held.value) {
      el.style.setProperty('overflow-anchor', held.value, held.priority);
    } else {
      el.style.removeProperty('overflow-anchor');
    }
  };
}
