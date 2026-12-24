/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A plot's DOM labels on a data change never draw one's text over another's.
// The labels move and fade on one clock and one curve, so where each is at any
// point of the change follows from where it starts and where it lands: a label
// that is leaving and would be under another goes at once, and a moving label
// that would cross another lands at once. Every other label keeps its motion.

/** A label that moves on a data change. */
export interface ChartLabelMove {
  el: HTMLElement;
  /** Where it starts, from where it is laid out, px. */
  dx: number;
  dy: number;
  /** The move, stopped if the label would cross another. */
  animation: Animation;
}

/** A label's box where it is laid out, and the offset it starts from. */
interface Placed {
  el: HTMLElement;
  leaving: boolean;
  move?: ChartLabelMove;
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * The stretch of a change over which two spans on one axis overlap, as shares
 * of the starting offset still to travel (0 landed, 1 at the start).
 *
 * @param gap The first span's start less the second's, both landed.
 * @param drift The first span's starting offset less the second's.
 * @param first The first span's length.
 * @param second The second span's length.
 * @returns The stretch's ends; empty when the first is not below the second.
 */
function overlap(
  gap: number,
  drift: number,
  first: number,
  second: number
): [number, number] {
  if (!drift) {
    return gap > -first && gap < second ? [0, 1] : [1, 0];
  }
  const a = (-first - gap) / drift;
  const b = (second - gap) / drift;
  return [Math.min(a, b), Math.max(a, b)];
}

/** Whether two labels share any area at some point between start and end. */
function clash(a: Placed, b: Placed): boolean {
  const [x0, x1] = overlap(
    a.left - b.left,
    (a.move?.dx ?? 0) - (b.move?.dx ?? 0),
    a.width,
    b.width
  );
  const [y0, y1] = overlap(
    a.top - b.top,
    (a.move?.dy ?? 0) - (b.move?.dy ?? 0),
    a.height,
    b.height
  );
  return Math.max(0, x0, y0) < Math.min(1, x1, y1);
}

/**
 * Stops whatever would draw one label's text over another's during a data
 * change. The labels are the container's `data-label` elements (the ones that
 * move and fade), its `data-leaving` copies (fading out) and its
 * `data-label-still` ones (which land at once). Call it again on a later commit
 * of the same change: a label written then is checked too.
 *
 * @param root The labels' container, their offset parent.
 * @param moves The labels in motion; a move that is stopped is zeroed here.
 */
export function stopLabelClashes(
  root: HTMLElement,
  moves: readonly ChartLabelMove[]
): void {
  if (
    !moves.some((m) => m.dx || m.dy) &&
    !root.querySelector('[data-leaving]')
  ) {
    return;
  }
  const labels: Placed[] = [
    ...root.querySelectorAll<HTMLElement>(
      '[data-label], [data-label-still], [data-leaving]'
    ),
  ].map((el) => {
    // The label's own alignment; the move itself is on `translate`.
    const { transform } = getComputedStyle(el);
    const aligned =
      transform && transform !== 'none'
        ? new DOMMatrixReadOnly(transform)
        : null;
    return {
      el,
      leaving: el.dataset.leaving !== undefined,
      move: moves.find((m) => m.el === el),
      left: el.offsetLeft + (aligned?.m41 ?? 0),
      top: el.offsetTop + (aligned?.m42 ?? 0),
      width: el.offsetWidth,
      height: el.offsetHeight,
    };
  });
  const staying = labels.filter((l) => !l.leaving);
  for (const gone of labels) {
    if (gone.leaving && staying.some((l) => clash(gone, l))) {
      gone.el.remove();
    }
  }
  // A label that lands at once is somewhere new for the others to cross.
  let again = true;
  while (again) {
    again = false;
    for (const label of staying) {
      const { move } = label;
      if (
        move &&
        (move.dx || move.dy) &&
        staying.some((other) => other !== label && clash(label, other))
      ) {
        move.animation.cancel();
        move.dx = 0;
        move.dy = 0;
        again = true;
      }
    }
  }
}
