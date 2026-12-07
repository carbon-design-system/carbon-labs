/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Which multiple and which time the pointer and the keyboard cursor are on.
// The plot's hover layer plugs in at `onMarkHover`: it draws the rule at
// that time across every multiple, the pips on their readings, and the
// tooltip.
//
//   pointer   the multiple under it (its cell, so the gutters have no gaps)
//             at the reading nearest it, and for a time past now, on the
//             readings' own step up to the horizon
//   cursor    `show`, from the keyboard cursor's `onMove`

import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import type {
  ChartHoverSource,
  PlotChart,
} from '@carbon-labs/react-charts/plot';
import { useLatest } from '@carbon-labs/v12-motion';
import { panelAt, panelBox, panelScale } from './geometry';
import { coneAt, type ConeModel, type Region } from './model';

/** What put the hover on a multiple. */
export type HoverSource = ChartHoverSource;

/** A time on one multiple: a reading, or a time in its range. */
export interface ConeMark {
  region: Region;
  /** The multiple's place in the model. */
  index: number;
  /** The time. */
  t: number;
  /** A reading, or a time in the range past now. */
  basis: 'measured' | 'projected';
}

/**
 * The seam for the shared hover layer: a mark came under the pointer or the
 * cursor, or the hover left (null).
 */
export type MarkHoverHandler = (
  mark: ConeMark | null,
  source: HoverSource
) => void;

/** Where the hover is: a multiple's key and a time. */
export interface HoverAt {
  key: string;
  t: number;
}

/** What a plot's hover gives. */
export interface ConeHover {
  /** Puts the hover on a multiple at a time, or takes it away. */
  show(at: HoverAt | null, source?: HoverSource): void;
  /** Tells the seam of the hovered time again, for new data. */
  refresh(): void;
}

/** What the hover reads. */
export interface ConeHoverInput {
  chart: PlotChart | null;
  /** The plot's element: the pointer is read on it. */
  element: RefObject<HTMLElement | null>;
  model: ConeModel;
  /** Where the tooltip reads what is hovered. */
  hovered: { current: HoverAt | null };
  /** Where the shared hover layer plugs in. */
  onMarkHover?: MarkHoverHandler;
}

const NOTHING: ConeHover = { show() {}, refresh() {} };

/**
 * A time as one on a multiple: a reading when it is at or before the last
 * one, else the time itself, held to the horizon.
 *
 * @param region The multiple.
 * @param t The time.
 * @returns The time to show.
 */
export function snapTime(region: Region, t: number): number {
  const { measured, now, horizon } = region;
  if (t <= now.t) {
    return measured.reduce(
      (best, r) => (Math.abs(r.t - t) < Math.abs(best - t) ? r.t : best),
      measured[0].t
    );
  }
  const start = measured[0].t;
  const step =
    measured.length > 1 ? (now.t - start) / (measured.length - 1) : 1;
  return Math.min(
    horizon.t,
    Math.max(start, start + Math.round((t - start) / step) * step)
  );
}

/**
 * Where a time sits on a multiple, px in the chart: on the line for a
 * reading, in the middle of the range past it.
 *
 * @param model The model.
 * @param index The multiple.
 * @param t The time.
 * @param width The chart's width, px.
 * @param height The chart's height, px.
 * @returns The point.
 */
export function markPoint(
  model: ConeModel,
  index: number,
  t: number,
  width: number,
  height: number
): { x: number; y: number } {
  const region = model.regions[index];
  const box = panelBox(index, width, height, model.regions.length);
  const scale = panelScale(
    box,
    [region.measured[0].t, region.horizon.t],
    model.domain
  );
  const value =
    t <= region.now.t
      ? (region.measured.find((r) => r.t === t)?.v ?? region.now.v)
      : coneAt(region, t).mid;
  return { x: scale.x(t), y: scale.y(value) };
}

/**
 * The multiples' hover.
 *
 * @param input The chart, its element, the model and the seam.
 * @returns `show`, for the keyboard cursor, and `refresh`.
 */
export function useConeHover({
  chart,
  element,
  model,
  hovered,
  onMarkHover,
}: ConeHoverInput): ConeHover {
  const live = useLatest({ model, onMarkHover });
  const api = useRef<ConeHover>(NOTHING);

  useLayoutEffect(() => {
    const el = element.current;
    if (!chart || !el) {
      return;
    }

    // Each source's time, held apart: the keyboard can claim the time the
    // pointer is on, and the pointer leaving leaves the keyboard's.
    const held: Record<HoverSource, HoverAt | null> = {
      pointer: null,
      keyboard: null,
    };
    /** Tells the seam of a source's time. */
    const tell = (source: HoverSource) => {
      const at = held[source];
      const m = live.current.model;
      const index = at ? (m.byKey.get(at.key) ?? -1) : -1;
      if (!at || index < 0) {
        live.current.onMarkHover?.(null, source);
        return;
      }
      const region = m.regions[index];
      live.current.onMarkHover?.(
        {
          region,
          index,
          t: at.t,
          basis: at.t <= region.now.t ? 'measured' : 'projected',
        },
        source
      );
    };

    const show = (at: HoverAt | null, source: HoverSource = 'keyboard') => {
      const m = live.current.model;
      const index = at ? (m.byKey.get(at.key) ?? -1) : -1;
      const next = at && index >= 0 ? { key: at.key, t: at.t } : null;
      const now = held[source];
      if (
        chart.isDisposed() ||
        (next?.key === now?.key && next?.t === now?.t)
      ) {
        return;
      }
      held[source] = next;
      hovered.current = next ?? held.keyboard ?? held.pointer;
      tell(source);
    };

    const point = (e: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      const m = live.current.model;
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const index = panelAt(
        x,
        y,
        chart.getWidth(),
        chart.getHeight(),
        m.regions.length
      );
      if (index < 0) {
        show(null, 'pointer');
        return;
      }
      const region = m.regions[index];
      const box = panelBox(
        index,
        chart.getWidth(),
        chart.getHeight(),
        m.regions.length
      );
      const scale = panelScale(
        box,
        [region.measured[0].t, region.horizon.t],
        m.domain
      );
      show(
        { key: region.key, t: snapTime(region, scale.timeAt(x)) },
        'pointer'
      );
    };
    const leave = () => show(null, 'pointer');
    el.addEventListener('pointermove', point);
    el.addEventListener('pointerdown', point);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('pointercancel', leave);

    api.current = {
      show,
      refresh() {
        const m = live.current.model;
        for (const source of ['pointer', 'keyboard'] as const) {
          const at = held[source];
          if (at && !m.byKey.has(at.key)) {
            show(null, source);
          } else if (at) {
            tell(source);
          }
        }
      },
    };

    return () => {
      el.removeEventListener('pointermove', point);
      el.removeEventListener('pointerdown', point);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('pointercancel', leave);
      api.current = NOTHING;
    };
  }, [chart, element, hovered, live]);

  return useMemo(
    () => ({
      show: (at, source) => api.current.show(at, source),
      refresh: () => api.current.refresh(),
    }),
    []
  );
}
