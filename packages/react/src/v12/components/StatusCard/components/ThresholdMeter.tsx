/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import { useLayoutEffect, useRef, type CSSProperties } from 'react';
import { formatChartNumber, type ChartFormat } from '@carbon-labs/react-charts';
import { play, travelMs, useStatusMotion } from './motion';
import type { StatusCardMeter } from './types';

/* ============================================================================
 * The threshold meter: the value against a target and a threshold, on one
 * track that reads left to right in either direction.
 *
 *   value      a bar from the track's start, in the measured ink
 *   target     an objective: a line in the text's ink, its label before it
 *   threshold  a boundary: a line in the warning color with its edge, its
 *              label under it; the track past it is the warning band, dashed
 *              (past a limit, the track after it; under a floor, the track
 *              before it). A value past it draws in the warning color
 *   a11y       `role="meter"` with its value, start and end; its value text
 *              names the target and the threshold
 *   motion     a new value moves the bar from the width on screen, on the
 *              clock of the distance it travels; changed mid-move, it turns
 *              from where it is. Reduced: the old bar fades out as the new
 *              one fades in, both in place. None: at once
 * ========================================================================== */

/**
 * The meter's value as text: "62.8; Target 70; Limit 85".
 *
 * @param meter The meter.
 * @param format The card's format.
 * @returns The text.
 */
export function meterText(
  meter: StatusCardMeter,
  format: ChartFormat = {}
): string {
  const n = (v: number) => formatChartNumber(v, format.value, format.locale);
  return [
    n(meter.value),
    ...[meter.target, meter.threshold]
      .filter((mark) => mark != null)
      .map((mark) => `${mark.label} ${n(mark.value)}`),
  ].join('; ');
}

/** The value against its target and threshold. */
export function ThresholdMeter({
  meter,
  format,
  name,
}: {
  meter: StatusCardMeter;
  format?: ChartFormat;
  /** The meter's name, unless the meter gives its own. */
  name: string;
}) {
  const { value, min = 0, max = 100, target, threshold } = meter;
  const floor = meter.thresholdSide === 'below';
  const past =
    threshold != null &&
    meter.thresholdSide != null &&
    (floor ? value < threshold.value : value > threshold.value);
  const trackRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const motionAt = useStatusMotion();
  const frac = (v: number) =>
    max > min ? Math.max(0, Math.min(1, (v - min) / (max - min))) : 0;
  const at = frac(value);
  const shown = useRef(at);

  useLayoutEffect(() => {
    const from = shown.current;
    shown.current = at;
    const track = trackRef.current;
    const bar = barRef.current;
    if (!track || !bar || from === at) {
      return;
    }
    const { level, chart, timeScale } = motionAt(track);
    const width = track.clientWidth;
    // Where the bar is on screen: mid-move, its width there.
    const moving = bar.getAnimations().length > 0;
    const live = moving ? bar.getBoundingClientRect().width : from * width;
    bar.getAnimations().forEach((a) => a.cancel());
    if (level === 'none') {
      return;
    }
    if (level === 'reduced') {
      const fade = {
        duration: chart.fade.durationMs * timeScale,
        easing: chart.fade.css,
      };
      const ghost = ghostRef.current;
      if (ghost) {
        ghost.style.inlineSize = `${live}px`;
        play(ghost, [{ opacity: 1 }, { opacity: 0 }], fade);
      }
      play(bar, [{ opacity: 0 }, { opacity: 1 }], fade);
      return;
    }
    const to = at * width;
    play(bar, [{ inlineSize: `${live}px` }, { inlineSize: `${to}px` }], {
      duration: travelMs(to - live) * timeScale,
      easing: chart.travel.css,
    });
  }, [at, motionAt]);

  const x = (v: number) => `${frac(v) * 100}%`;
  // A mark's place on the track, 0 to 1, for the label beside it (status-card.scss).
  const at01 = (v: number) => ({ '--_at': frac(v) }) as CSSProperties;
  return (
    <div
      className="cds-status-card__meter"
      role="meter"
      aria-label={meter.label ?? name}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={meterText(meter, format)}>
      <div
        ref={trackRef}
        className="cds-status-card__meter-track"
        aria-hidden="true">
        {target ? (
          <span
            className="cds-status-card__meter-label cds-status-card__meter-label--target"
            style={{
              insetInlineEnd: `calc(100% - ${x(target.value)})`,
              ...at01(target.value),
            }}>
            {target.label}
          </span>
        ) : null}
        {threshold ? (
          <span
            className="cds-status-card__meter-label cds-status-card__meter-label--threshold"
            style={{
              insetInlineStart: x(threshold.value),
              ...at01(threshold.value),
            }}>
            {threshold.label}
          </span>
        ) : null}
        <div
          className="cds-status-card__meter-line"
          style={
            !threshold
              ? { inlineSize: '100%' }
              : floor
                ? { insetInlineStart: x(threshold.value), insetInlineEnd: 0 }
                : { inlineSize: x(threshold.value) }
          }
        />
        {threshold ? (
          <div
            className="cds-status-card__meter-band"
            style={
              floor
                ? {
                    insetInlineStart: 0,
                    insetInlineEnd: `calc(100% - ${x(threshold.value)})`,
                  }
                : { insetInlineStart: x(threshold.value) }
            }
          />
        ) : null}
        <div
          ref={ghostRef}
          className="cds-status-card__meter-bar cds-status-card__meter-bar--ghost"
        />
        <div
          ref={barRef}
          className="cds-status-card__meter-bar"
          data-past={past ? '' : undefined}
          style={{ inlineSize: x(value) }}
        />
        {target ? (
          <div
            className="cds-status-card__meter-mark cds-status-card__meter-mark--target"
            style={{ insetInlineStart: x(target.value) }}
          />
        ) : null}
        {threshold ? (
          <div
            className="cds-status-card__meter-mark cds-status-card__meter-mark--threshold"
            style={{ insetInlineStart: x(threshold.value) }}
          />
        ) : null}
      </div>
    </div>
  );
}
