/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import { memo, useEffect, useLayoutEffect, useRef } from 'react';
import {
  WarningAltFilled,
  WarningFilled,
  type MotionIconHandle,
} from '@carbon-labs/react-motion-icons';
import {
  DURATION_FLOOR_MS,
  SNAP,
  easingCss,
  motionTokens,
  usePrefersReducedMotion,
} from '@carbon-labs/v12-motion';
import { useFeedbackMotion } from '@carbon-labs/v12-motion';
import type { FieldStatus } from '@carbon-labs/v12-motion';
import './field.scss';

/* ============================================================================
 * FieldStatusMark — a field's status mark, at the control's trailing edge:
 * v11's icons (WarningFilled for an error, WarningAltFilled for a warning,
 * its glyph in black) as motion-icons.
 * ============================================================================
 *
 * Quiet, because fields repeat: both marks share one cell and never move.
 * A change is the snap's mark (`SNAP.mark`), out then in, in place: the old
 * mark shrinks to half size and fades on fast-01 (exit-productive), then the
 * new one arrives opaque at half size and grows to full on fast-02
 * (entrance-productive); from no status it arrives at once. A change
 * mid-move carries on from the mark's current size and opacity. No frame
 * shows both. Reduced motion: at once. It ignores the pointer. `beat`: the
 * arriving mark plays its motion-icon once (off by default; a lab dial).
 * Decorative: the message line carries the words.
 * ========================================================================== */

/** A mark's size and opacity as drawn now (mid-move, or at rest by its class). */
function live(el: HTMLElement) {
  const cs = getComputedStyle(el);
  const m = new DOMMatrixReadOnly(
    cs.transform === 'none' ? undefined : cs.transform
  );
  return { opacity: Number(cs.opacity), scale: m.a };
}

/** The snap's mark, leaving: to half size and gone, one step faster than it came (fast-01). Returns its ms. */
function snapMarkOut(el: HTMLElement, timeScale: number) {
  // At rest it is whole, though its class hid it on this commit.
  const moving = el.getAnimations().some((a) => a.playState === 'running');
  const from = moving ? live(el) : { opacity: 1, scale: 1 };
  el.getAnimations().forEach((a) => a.cancel());
  if (from.opacity <= 0.001) return 0;
  // A mark part-way out leaves on the rest of the clock.
  const ms = Math.max(
    DURATION_FLOOR_MS,
    motionTokens.duration['fast-01'] * timeScale * from.opacity
  );
  el.animate(
    [
      { opacity: from.opacity, transform: `scale(${from.scale})` },
      { opacity: 0, transform: `scale(${SNAP.mark.from})` },
    ],
    { duration: ms, easing: easingCss('exit-productive') }
  );
  return ms;
}

/** The snap's mark, arriving after `wait` (hidden till then): opaque from its first frame at half size, growing to full (fast-02). */
function snapMarkIn(el: HTMLElement, wait: number, timeScale: number) {
  const moving = el
    .getAnimations()
    .some((a) => a.playState === 'running' || a.playState === 'paused');
  const from = moving ? live(el) : null;
  el.getAnimations().forEach((a) => a.cancel());
  const scale = `scale(${from ? Math.max(from.scale, SNAP.mark.from) : SNAP.mark.from})`;
  const inMs = Math.max(
    DURATION_FLOOR_MS,
    motionTokens.duration[SNAP.mark.in] * timeScale
  );
  const total = wait + inMs;
  const at = wait / total;
  const ease = easingCss(SNAP.mark.ease);
  el.animate(
    [
      ...(wait > 0
        ? [
            { opacity: 0, transform: scale, offset: 0 },
            { opacity: 0, transform: scale, offset: at },
          ]
        : []),
      { opacity: 1, transform: scale, offset: at, easing: ease },
      { opacity: 1, transform: 'scale(1)', offset: 1 },
    ],
    { duration: total }
  );
}

export interface FieldStatusMarkProps {
  status: FieldStatus;
  /** 16 (default) or 20. */
  size?: 16 | 20;
  /** Play the arriving mark's motion once. Default false. */
  beat?: boolean;
  className?: string;
}

/**
 * Memoized: its props are a few strings, and its two motion icons build their shapes on every
 * render, so a field re-rendered on every keystroke or a slider's every drag move would rebuild them
 * each time.
 */
export const FieldStatusMark = memo(function FieldStatusMark({
  status,
  size = 16,
  beat = false,
  className,
}: FieldStatusMarkProps) {
  const warnRef = useRef<MotionIconHandle>(null);
  const errorRef = useRef<MotionIconHandle>(null);
  const prev = useRef(status);
  const faces = useRef<Partial<Record<FieldStatus, HTMLElement | null>>>({});
  const shown = useRef(status);
  const reduced = usePrefersReducedMotion();
  const { timeScale } = useFeedbackMotion();

  // A change of status: the snap's mark, from the mark shown to the new one (`none` is an empty face).
  useLayoutEffect(() => {
    const was = shown.current;
    shown.current = status;
    const incoming = faces.current[status];
    if (was === status || !incoming) return;
    const marks = (['warn', 'error'] as const)
      .map((s) => faces.current[s])
      .filter((el): el is HTMLElement => !!el);
    if (reduced) {
      marks.forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
      return;
    }
    // The mark that leaves: the one shown, or one still leaving when the field had no status.
    const out = marks.find(
      (el) =>
        el !== incoming &&
        (el === faces.current[was] ||
          el.getAnimations().some((a) => a.playState === 'running'))
    );
    const outMs = out ? snapMarkOut(out, timeScale) : 0;
    if (incoming !== faces.current.none) snapMarkIn(incoming, outMs, timeScale);
  }, [status, reduced, timeScale]);

  useEffect(() => {
    const was = prev.current;
    prev.current = status;
    if (!beat || was === status || status === 'none') return;
    void (status === 'error' ? errorRef : warnRef).current?.play();
  }, [status, beat]);

  return (
    <span
      className={['cds-field-mark', className].filter(Boolean).join(' ')}
      data-status={status}
      aria-hidden="true">
      <span
        ref={(el) => void (faces.current.none = el)}
        className="cds-field-mark__icon cds-field-mark__icon--none"
        data-on={status === 'none' || undefined}
      />
      <span
        ref={(el) => void (faces.current.warn = el)}
        className="cds-field-mark__icon cds-field-mark__icon--warn"
        data-on={status === 'warn' || undefined}>
        <WarningAltFilled ref={warnRef} size={size} />
      </span>
      <span
        ref={(el) => void (faces.current.error = el)}
        className="cds-field-mark__icon cds-field-mark__icon--error"
        data-on={status === 'error' || undefined}>
        <WarningFilled ref={errorRef} size={size} />
      </span>
    </span>
  );
});
