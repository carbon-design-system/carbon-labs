/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/*
 * The browser's scroll anchoring, off only while the header's own height
 * changes. Anchoring would hold the content below in place as the header
 * collapses, by moving the scroll position, which can carry it back across the
 * collapse edge and loop. The rest of the time it stays as the page set it, so
 * it keeps the person's place when something above what they're reading
 * changes height.
 *
 * A refit (a resize, not a collapse) isn't held: it comes with the page's own
 * reflow, which anchoring should answer, and it can't loop, since no scroll
 * causes it and expanding gives back the room that was kept.
 *
 * The hold itself is shared (`holdScrollAnchoring`): other parts turn anchoring
 * off on the same scroller.
 */

import { holdScrollAnchoring } from '@carbon-labs/react-util';

/** Frames after the change lands: its last layout is done by then. */
const FRAMES = 2;

/** One header's hold on its scroller. */
export interface AnchorGate {
  /**
   * Anchoring off from now until `move` finishes or is canceled (with none,
   * from now), and a couple of frames on. A later call takes over from an
   * earlier one.
   */
  hold: (move?: Pick<Animation, 'finished'>) => void;
  /** Lets go at once. */
  drop: () => void;
}

/** A gate on `el`, the scrolling element (null: nothing to hold). */
export function anchorGate(el: HTMLElement | null): AnchorGate {
  let release: (() => void) | null = null;
  let turn = 0;
  let raf = 0;
  const drop = () => {
    turn++;
    cancelAnimationFrame(raf);
    release?.();
    release = null;
  };
  return {
    hold(move) {
      if (!el) {
        return;
      }
      const mine = ++turn;
      cancelAnimationFrame(raf);
      release ??= holdScrollAnchoring(el);
      const after = (frames: number) => {
        if (mine !== turn) {
          return;
        }
        if (!frames) {
          return drop();
        }
        raf = requestAnimationFrame(() => after(frames - 1));
      };
      const landed = () => after(FRAMES);
      if (move) {
        void move.finished.then(landed, landed);
      } else {
        landed();
      }
    },
    drop,
  };
}
