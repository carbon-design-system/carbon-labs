/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A legend's state: which series are hidden, which one is in focus, and the
// focus dim's clock. A plot reads `dim`, `weight`, `mix` and `shown` on
// every paint; the hook writes the chips' dim and their keys' weight on the
// same frames, so the chips and the marks change together.

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  clamp01,
  motionTokens,
  useLatest,
  usePrefersReducedMotion,
  type MotionLevel,
} from '@carbon-labs/v12-motion';
import { CHART_DESIGN, type ChartDesign } from './design';
import {
  chartCurve,
  chartMotionLevel,
  resolveChartMotion,
  type ChartEaseFn,
} from './motion';
import { SWATCH_WEIGHT_PROPERTY } from './swatch';

/** Series chips that show and hide a series, or plain rows. */
export type SeriesLegendMode = ChartDesign['legend']['mode'];

/** A series, as the legend knows it. */
export interface SeriesLegendSeries {
  id: string;
  label: string;
}

/** What `useSeriesLegend` takes. */
export interface SeriesLegendOptions {
  /** Every series, in the legend's order. */
  series: readonly SeriesLegendSeries[];
  /** `chips` (default): a chip shows and hides its series. `static`: rows; nothing hides. */
  mode?: SeriesLegendMode;
  /** The hidden series' ids, when the caller holds them. */
  hidden?: readonly string[];
  /** The series hidden at first, when the legend holds them. */
  defaultHidden?: readonly string[];
  /** A chip showed or hid its series. */
  onHiddenChange?: (hidden: string[]) => void;
  /** The series in focus changed. */
  onFocusChange?: (id: string | null) => void;
  /** Called on every frame of the focus dim, and once per change: repaint the plot here. */
  onFrame?: () => void;
}

/** What `SeriesLegend` takes from the hook. Nothing a chart calls. */
export interface SeriesLegendWiring {
  /** The legend's element: the motion level is read from it. */
  ref: (el: HTMLElement | null) => void;
  /** A chip's element, to write its dim on. Stable per id. */
  chipRef: (id: string) => (el: HTMLElement | null) => void;
  /** The chip pointed at or holding the keyboard's focus, or null. */
  onChipFocus: (id: string | null) => void;
}

/** A legend's state, for its chips and for the plot. */
export interface SeriesLegendState {
  mode: SeriesLegendMode;
  /** The series in focus: a visible one whose chip is pointed at or focused, or whose marks are (`point`). */
  focus: string | null;
  /** The hidden series. One always stays visible. */
  hidden: ReadonlySet<string>;
  /** A series' opacity under the focus: 1 in focus or with none, eased to the legend's dim otherwise. */
  dim: (id: string) => number;
  /** A series' added stroke under the focus, px: 0, eased to the legend's weight in focus. Add it to a line's width, or a mark's outline. */
  weight: (id: string) => number;
  /** A series' focus highlight, eased from 0 to 1. */
  mix: (id: string) => number;
  /** Whether a series is shown: 1 or 0, never between. */
  shown: (id: string) => 0 | 1;
  /** Whether the focus dim is still moving. */
  busy: () => boolean;
  /** The series whose marks are pointed at in the plot, or null. */
  point: (id: string | null) => void;
  /** Shows or hides a series; the last visible one stays. */
  toggle: (id: string) => void;
  legendProps: SeriesLegendWiring;
}

/** The custom property a chip's content reads its dim from. */
export const LEGEND_DIM_PROPERTY = '--cds-chart-legend-dim';

/** A value on its way to a target, from wherever it is. */
interface Ramp {
  value: number;
  from: number;
  to: number;
  start: number;
  ms: number;
  ease: ChartEaseFn;
}

/**
 * A value at rest.
 *
 * @param value The value.
 * @returns The ramp.
 */
const rampAt = (value: number): Ramp => ({
  value,
  from: value,
  to: value,
  start: 0,
  ms: 0,
  ease: (t) => t,
});

/**
 * Sends a ramp to a target from its current value.
 *
 * @param r The ramp.
 * @param to The target.
 * @param now The time.
 * @param ms The clock.
 * @param ease The curve.
 */
function aim(
  r: Ramp,
  to: number,
  now: number,
  ms: number,
  ease: ChartEaseFn
): void {
  if (to === r.to) {
    return;
  }
  r.from = r.value;
  r.to = to;
  r.start = now;
  r.ms = ms;
  r.ease = ease;
}

/**
 * Moves a ramp to a time.
 *
 * @param r The ramp.
 * @param now The time.
 * @returns Whether it is still moving.
 */
function advance(r: Ramp, now: number): boolean {
  const k = r.ms > 0 ? clamp01((now - r.start) / r.ms) : 1;
  r.value = k < 1 ? r.from + (r.to - r.from) * r.ease(k) : r.to;
  return k < 1;
}

/**
 * The focus dim's and weight's clock: the hover highlight's; a fade on the reduced clock
 * at the reduced level; none at `none`.
 *
 * @param level The motion level.
 * @returns The time and the curve.
 */
export function legendFocusClock(level: MotionLevel): {
  ms: number;
  ease: ChartEaseFn;
} {
  if (level !== 'full') {
    const { durationMs, ease } = resolveChartMotion(level).fade;
    return { ms: durationMs, ease };
  }
  const { highlight, highlightEasing } = CHART_DESIGN.hover.l1q;
  return {
    ms: motionTokens.duration[highlight],
    ease: chartCurve(highlightEasing).ease,
  };
}

/**
 * The hidden ids that name a series, in the legend's order; never all of
 * them, and none in a static legend.
 *
 * @param ids Every series' id.
 * @param hidden The ids asked for.
 * @param mode The legend's mode.
 * @returns The hidden ids.
 */
function hiddenOf(
  ids: readonly string[],
  hidden: readonly string[],
  mode: SeriesLegendMode
): string[] {
  if (mode !== 'chips') {
    return [];
  }
  const list = ids.filter((id) => hidden.includes(id));
  return list.length && list.length === ids.length ? list.slice(1) : list;
}

/**
 * A legend's state: the hidden series, held here or by the caller, the
 * series in focus, and the focus dim.
 *
 * @param options The series, the mode, the hidden series and the callbacks.
 * @returns The state, for `SeriesLegend` and for the plot.
 */
export function useSeriesLegend(
  options: SeriesLegendOptions
): SeriesLegendState {
  const { series, mode = CHART_DESIGN.legend.mode } = options;
  const reduced = usePrefersReducedMotion();
  const [own, setOwn] = useState<readonly string[]>(
    options.defaultHidden ?? []
  );
  const [chip, setChip] = useState<string | null>(null);
  const [plot, setPlot] = useState<string | null>(null);

  // The ids and the hidden set keep their identity while their content
  // does, whatever arrays the caller passes on each render.
  const idsKey = JSON.stringify(series.map((s) => s.id));
  const ids = useMemo<string[]>(() => JSON.parse(idsKey), [idsKey]);
  const hiddenKey = JSON.stringify(hiddenOf(ids, options.hidden ?? own, mode));
  const hidden = useMemo<ReadonlySet<string>>(
    () => new Set<string>(JSON.parse(hiddenKey)),
    [hiddenKey]
  );
  // A chip's pointing wins over the plot's; a hidden series takes no focus.
  const focus =
    [chip, plot].find(
      (id): id is string => id != null && ids.includes(id) && !hidden.has(id)
    ) ?? null;

  const [live] = useState(() => ({
    series: new Map<string, Ramp>(),
    any: rampAt(0),
    chips: new Map<string, HTMLElement>(),
    refs: new Map<string, (el: HTMLElement | null) => void>(),
    root: null as HTMLElement | null,
    hidden,
    frame: 0,
  }));
  // Read by `shown` between renders: the plot paints outside React.
  live.hidden = hidden;

  const latest = useLatest({
    ...options,
    ids,
    hidden,
    mode,
    reduced,
    controlled: options.hidden !== undefined,
  });

  const dim = useCallback(
    (id: string) => {
      const k = Math.max(0, live.any.value - (live.series.get(id)?.value ?? 0));
      return CHART_DESIGN.legend.dim * k + (1 - k);
    },
    [live]
  );
  const weight = useCallback(
    (id: string) =>
      CHART_DESIGN.legend.weight * (live.series.get(id)?.value ?? 0),
    [live]
  );
  const mix = useCallback(
    (id: string) => live.series.get(id)?.value ?? 0,
    [live]
  );
  const shown = useCallback(
    (id: string): 0 | 1 => (live.hidden.has(id) ? 0 : 1),
    [live]
  );
  const busy = useCallback(() => {
    if (live.any.value !== live.any.to) {
      return true;
    }
    for (const r of live.series.values()) {
      if (r.value !== r.to) {
        return true;
      }
    }
    return false;
  }, [live]);

  const paintChip = useCallback(
    (id: string, el: HTMLElement) => {
      el.style.setProperty(LEGEND_DIM_PROPERTY, String(+dim(id).toFixed(4)));
      el.style.setProperty(
        SWATCH_WEIGHT_PROPERTY,
        `${+weight(id).toFixed(4)}px`
      );
    },
    [dim, weight]
  );

  // One frame: every ramp moves, the chips and the plot repaint, and the
  // next frame is asked for while any ramp is still moving.
  const frame = useCallback(
    function step() {
      const now = performance.now();
      let moving = advance(live.any, now);
      for (const r of live.series.values()) {
        moving = advance(r, now) || moving;
      }
      live.chips.forEach((el, id) => paintChip(id, el));
      latest.current.onFrame?.();
      live.frame = moving ? requestAnimationFrame(step) : 0;
    },
    [live, latest, paintChip]
  );
  useEffect(
    () => () => {
      cancelAnimationFrame(live.frame);
      live.frame = 0;
    },
    [live]
  );

  // A new focus, or a series shown or hidden: the ramps turn from where
  // they are, on the level's clock, and the first frame paints now, in the
  // commit that changed the chips.
  useLayoutEffect(() => {
    const now = performance.now();
    const { ms, ease } = legendFocusClock(
      chartMotionLevel(live.root, latest.current.reduced)
    );
    for (const id of [...live.series.keys()]) {
      if (!ids.includes(id)) {
        live.series.delete(id);
        live.refs.delete(id);
      }
    }
    for (const id of ids) {
      let r = live.series.get(id);
      if (!r) {
        live.series.set(id, (r = rampAt(0)));
      }
      aim(r, id === focus ? 1 : 0, now, ms, ease);
    }
    aim(live.any, focus === null ? 0 : 1, now, ms, ease);
    cancelAnimationFrame(live.frame);
    frame();
  }, [focus, hidden, ids, frame, live, latest]);

  const told = useRef(focus);
  useEffect(() => {
    if (told.current !== focus) {
      told.current = focus;
      latest.current.onFocusChange?.(focus);
    }
  }, [focus, latest]);

  const toggle = useCallback(
    (id: string) => {
      const now = latest.current;
      if (now.mode !== 'chips' || !now.ids.includes(id)) {
        return;
      }
      const next = new Set(now.hidden);
      if (next.has(id)) {
        next.delete(id);
      } else if (now.ids.length - next.size > 1) {
        next.add(id);
      } else {
        return;
      }
      const list = now.ids.filter((k) => next.has(k));
      if (!now.controlled) {
        setOwn(list);
      }
      now.onHiddenChange?.(list);
    },
    [latest]
  );

  const legendProps = useMemo<SeriesLegendWiring>(
    () => ({
      ref: (el) => {
        live.root = el;
      },
      chipRef: (id) => {
        let ref = live.refs.get(id);
        if (!ref) {
          ref = (el) => {
            if (el) {
              live.chips.set(id, el);
              paintChip(id, el);
            } else {
              live.chips.delete(id);
            }
          };
          live.refs.set(id, ref);
        }
        return ref;
      },
      onChipFocus: setChip,
    }),
    [live, paintChip]
  );

  return useMemo<SeriesLegendState>(
    () => ({
      mode,
      focus,
      hidden,
      dim,
      weight,
      mix,
      shown,
      busy,
      point: setPlot,
      toggle,
      legendProps,
    }),
    [mode, focus, hidden, dim, weight, mix, shown, busy, toggle, legendProps]
  );
}
