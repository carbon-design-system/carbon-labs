/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The plot's hover, shared by every chart family: which mark is in hover,
// by the pointer, a tap or the keyboard cursor, and what the hover shows
// for it (a tooltip, a hairline rule, pips and a wash). A family turns its
// own hovered mark into a target (`ChartHoverTarget`) at its `onMarkHover`
// seam and calls `show`; `ChartHoverLayer` and `ChartHoverBand` draw it.
//
//   keyboard  a target from the keyboard cursor wins: the pointer's are
//             kept, not shown, until the cursor leaves
//   touch     a tap pins its target: lifting the finger keeps it. Another
//             tap moves it; Escape or a tap outside the plot lets it go
//   escape    hides a pointer's target until the pointer leaves or moves to
//             another mark (the keyboard cursor's Escape is its own)
//   hide      Escape hiding a pointer's target tells the family (`onHide`);
//             `show` says whether what it was given shows
//   dismiss   a pin let go tells the family (`onDismiss`), so a tap on the
//             same mark shows it again
//   clear     the family's mark went away (new data, a new range): every
//             target is let go, a pinned one too

import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useState,
  type RefObject,
} from 'react';
import { useLatest } from '@carbon-labs/v12-motion';

/** What put the hover on a mark. */
export type ChartHoverSource = 'pointer' | 'keyboard';

/** A tooltip row: its key, its label and its value. */
export interface ChartHoverRow {
  /** The row's key as SVG markup (`swatchSvg`). Written as markup: never text from data. */
  swatch?: string;
  label: string;
  value: string;
}

/** A pip on a reading, plot px. */
export interface ChartHoverPip {
  x: number;
  y: number;
  /** The reading's series color, as sRGB. */
  color: string;
  /** A projected reading: drawn hollow. */
  projected?: boolean;
  /**
   * The pip's diameter, px, centered on its place (the family's pip, 8px,
   * where it is not given). A mark too thin for it takes `fitPip`'s.
   */
  size?: number;
}

/** A hairline rule down the plot at `x`, from `top` to `bottom`, plot px. */
export interface ChartHoverRule {
  x: number;
  top: number;
  bottom: number;
}

/**
 * A wash behind a discrete slot or a cell, plot px: `round` draws it as a
 * disc, and `ring` as a hairline round its edge in place of the wash.
 */
export interface ChartHoverBandBox {
  left: number;
  top: number;
  width: number;
  height: number;
  round?: boolean;
  ring?: boolean;
}

/** What the hover shows for one mark. Every place is in the plot's px, left to right. */
export interface ChartHoverTarget {
  /** Stable for the mark: the same id is the same tooltip, moved or not. */
  id: string;
  /** Where the tooltip points: the reading, the top of the bar, the cell's middle. */
  anchor: { x: number; y: number };
  heading: string;
  /** A line under the heading, quieter. */
  note?: string;
  rows: readonly ChartHoverRow[];
  rules?: readonly ChartHoverRule[];
  pips?: readonly ChartHoverPip[];
  band?: ChartHoverBandBox | null;
}

/** What `useChartHover` takes. */
export interface ChartHoverOptions {
  /** The box the targets' px are in: the plot's element, left to right. */
  plot: RefObject<HTMLElement | null>;
  /** A pinned target was let go (Escape, a tap outside): forget the tapped mark. */
  onDismiss?: () => void;
  /**
   * Escape hid the pointer's target: it stays hidden until the pointer leaves
   * or moves to another mark.
   */
  onHide?: () => void;
}

/** A plot's hover. */
export interface ChartHover {
  /**
   * Puts the hover on a target, or takes it away (null). False for none, and
   * for the pointer's target that Escape hid.
   */
  show: (target: ChartHoverTarget | null, source?: ChartHoverSource) => boolean;
  /**
   * New data or a new size for a target held: replaces the held target with
   * its id, from whichever source holds it, and keeps its pin.
   */
  update: (target: ChartHoverTarget) => void;
  /** The marks went away: lets every target go, a pinned one too. */
  clear: () => void;
  /** The target shown, or null. */
  target: ChartHoverTarget | null;
  /** The box the targets' px are in. */
  plot: RefObject<HTMLElement | null>;
  /** Whether a tap pinned the target shown. */
  pinned: boolean;
}

interface Held {
  pointer: ChartHoverTarget | null;
  keyboard: ChartHoverTarget | null;
  /** The pointer target's id that Escape hid. */
  dismissed: string | null;
  /** The last pointer to come down on the plot was a finger. */
  touch: boolean;
  pinned: boolean;
}

/**
 * The target to show: the keyboard's, else the pointer's unless dismissed.
 *
 * @param held What the hover holds.
 * @returns The target.
 */
export function shownTarget(held: Held): ChartHoverTarget | null {
  if (held.keyboard) {
    return held.keyboard;
  }
  const p = held.pointer;
  return p && p.id !== held.dismissed ? p : null;
}

/**
 * A plot's hover: the target in hover, and the precedence of the keyboard,
 * a tap and the pointer.
 *
 * @param options The plot's element and the dismissal's callback.
 * @returns `show`, and the target to draw.
 */
export function useChartHover({
  plot,
  onDismiss,
  onHide,
}: ChartHoverOptions): ChartHover {
  const [held] = useState<Held>(() => ({
    pointer: null,
    keyboard: null,
    dismissed: null,
    touch: false,
    pinned: false,
  }));
  const [shown, setShown] = useState<{
    target: ChartHoverTarget | null;
    pinned: boolean;
  }>({ target: null, pinned: false });
  const latest = useLatest({ onDismiss, onHide });

  const sync = useCallback(() => {
    const target = shownTarget(held);
    const pinned = held.pinned && !held.keyboard && !!target;
    setShown((was) =>
      was.target === target && was.pinned === pinned ? was : { target, pinned }
    );
  }, [held]);

  const dismiss = useCallback(() => {
    if (held.pinned) {
      // A tap's pin goes with its target: the finger is no longer on it.
      held.pinned = false;
      held.pointer = null;
      sync();
      latest.current.onDismiss?.();
      return;
    }
    // The pointer is still on the mark: it stays hidden until it leaves or
    // moves on. The family keeps its mark, so nothing shows it again.
    held.dismissed = held.pointer?.id ?? null;
    sync();
    latest.current.onHide?.();
  }, [held, sync, latest]);

  const clear = useCallback(() => {
    held.pointer = null;
    held.keyboard = null;
    held.dismissed = null;
    held.pinned = false;
    sync();
  }, [held, sync]);

  const show = useCallback(
    (target: ChartHoverTarget | null, source: ChartHoverSource = 'pointer') => {
      if (source === 'keyboard') {
        held.keyboard = target;
        sync();
        return !!target;
      }
      if (!target) {
        // Lifting a finger, or the pointer leaving after a tap, keeps a pin.
        if (held.pinned) {
          return false;
        }
        held.pointer = null;
        held.dismissed = null;
        sync();
        return false;
      }
      if (held.dismissed !== null && held.dismissed !== target.id) {
        held.dismissed = null;
      }
      held.pointer = target;
      held.pinned = held.touch;
      sync();
      return held.dismissed === null;
    },
    [held, sync]
  );

  const update = useCallback(
    (target: ChartHoverTarget) => {
      if (held.keyboard?.id === target.id) {
        held.keyboard = target;
      }
      if (held.pointer?.id === target.id) {
        held.pointer = target;
      }
      sync();
    },
    [held, sync]
  );

  // The pointer's kind, read where it comes down or moves on the plot. Read
  // on the document, so a plot that mounts later (after a loading state) is
  // heard too.
  useLayoutEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }
    const kind = (e: PointerEvent) => {
      const el = plot.current;
      if (!el || !el.contains(e.target as Node | null)) {
        return;
      }
      held.touch = e.pointerType === 'touch';
      if (!held.touch && held.pinned) {
        // A mouse after a tap: the pin gives way to the pointer.
        held.pinned = false;
      }
    };
    document.addEventListener('pointerdown', kind, true);
    document.addEventListener('pointermove', kind, true);
    return () => {
      document.removeEventListener('pointerdown', kind, true);
      document.removeEventListener('pointermove', kind, true);
    };
  }, [plot, held]);

  // While a target shows: Escape lets it go, and a tap outside the plot
  // lets a pinned one go.
  const showing = !!shown.target;
  const pinned = shown.pinned;
  useLayoutEffect(() => {
    if (!showing || typeof document === 'undefined') {
      return;
    }
    const key = (e: KeyboardEvent) => {
      // The keyboard cursor puts itself away on its own Escape.
      if (e.key === 'Escape' && !held.keyboard && !e.defaultPrevented) {
        dismiss();
      }
    };
    const outside = (e: PointerEvent) => {
      const el = plot.current;
      if (held.pinned && el && !el.contains(e.target as Node | null)) {
        dismiss();
      }
    };
    document.addEventListener('keydown', key);
    if (pinned) {
      document.addEventListener('pointerdown', outside, true);
    }
    return () => {
      document.removeEventListener('keydown', key);
      document.removeEventListener('pointerdown', outside, true);
    };
  }, [showing, pinned, plot, held, dismiss]);

  return useMemo(
    () => ({
      show,
      update,
      clear,
      target: shown.target,
      plot,
      pinned: shown.pinned,
    }),
    [show, update, clear, shown, plot]
  );
}
