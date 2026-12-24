/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A chart's plot, for the family packages: one hook that mounts the chart,
// resolves its colors, plays its entrance once, answers data changes and
// draws the projected marks' fill.
//
//   mount      registers the family's parts, mounts the chart on the plot's
//              element, sized to it; unmounting takes everything down
//   colors     the card's roles as sRGB, in the theme zone the plot sits
//              in; a theme change redraws in the new colors and replays
//              nothing
//   entrance   once, when the plot first has its colors; `replay` plays it
//              again, for a story's control
//   data       new `data` is a data change: marks travel from where they
//              are on one clock, new ones enter and old ones leave with
//              them. Anything else that changes (colors, the motion level,
//              the option builder) redraws in place
//   level      the motion level at the plot's element: full, reduced (the
//              plot fades in place; a data change cross-fades) or none
//   fill       the textured fill of the projected marks, on WebGL or its
//              2D fallback
//   lens       a family may opt its fill in to the dot field under the
//              pointer (`lens.ts`); it runs at the full level only, and a
//              family can hold it off (`lensOff`)

import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';
import type { MotionLevel } from '@carbon-labs/v12-motion';
import { useChartMotionLevel } from '@carbon-labs/v12-motion/charts';
import type { FillShape } from '@carbon-labs/v12-motion/gpu';
import {
  resolveChartSkin,
  roleColor,
  type ChartSkin,
  type ChartTheme,
} from '../color';
import { CHART_DESIGN, type ChartFill } from '../design';
import type { ChartBasis } from '../types';
import { createPlotFill, type FillTier, type PlotFill } from './fill';
import { lensAllowed } from './lens';
import { fillSurfaceParams, type FillFalloff } from './look';
import {
  createReveal,
  replayReveal,
  revealSlots,
  revealTiming,
  travelClock,
  type Reveal,
  type RevealLayout,
  type RevealTiming,
} from './reveal';
import { mountPlot, type PlotChart, type PlotRegistration } from './runtime';
import { usePlotSkin, type PlotSkin } from './skin';
import './plot.scss';

/** What a plot draws: the chart library's option. */
export type PlotOption = Parameters<PlotChart['setOption']>[0];

/**
 * One mark, as the plot's motion needs it: a key that survives a data
 * change, whether it is measured or projected, and where its leading edge
 * sits in the plot (`x` across it and `y` up it, each from 0 to 1). The
 * entrance's front runs along `x`; a data change's clock follows how far
 * the marks travel.
 */
export interface PlotMark {
  key: string;
  basis: ChartBasis;
  x: number;
  y?: number;
  /** The series it belongs to, when series arrive a stagger apart. */
  group?: number;
}

/** What an option builder and a fill read. */
export interface PlotContext {
  theme: ChartTheme;
  skin: ChartSkin;
  level: MotionLevel;
  reveal: Reveal;
  /**
   * A projected mark's reveal, for its fill: its dissolve, or the whole mark
   * at once where the fill steps (many marks on the 2D surface).
   */
  dissolve(key: string): number;
}

/** The projected marks' textured fill. */
export interface PlotFillSpec {
  /** The chart's resolved fill in a theme: `chartFill`. A solid fill draws no texture. */
  look: (theme: ChartTheme) => ChartFill;
  /** The texture's color; the projected role by default. */
  color?: (skin: ChartSkin) => string;
  /** The marks to fill this paint, chart px. Read live geometry: `seriesShapes`. */
  shapes: (
    chart: PlotChart,
    context: PlotContext
  ) => readonly FillShape[] | null;
  /** Where the near-to-far falloff runs, for marks that take one. */
  falloff?: (chart: PlotChart) => FillFalloff;
  /** What the texture is clipped to. Default `plot`. */
  clip?: 'plot' | 'chart';
  /**
   * The dots of the mark under the pointer ease away from it, inside the
   * mark's own outline. Pointer only, and at the full motion level only.
   */
  lens?: boolean;
}

export interface PlotOptions<D> {
  /** The family's registration: `registerBarPlot` and the like. */
  register: PlotRegistration;
  /** The chart's data. A new value is a data change. */
  data: D;
  /** The data's marks, for the entrance and for travel. */
  marks: (data: D) => readonly PlotMark[];
  /**
   * Builds the chart's option. Give every data item an `id` (its mark's
   * key) so a data change is a diff, and read each item's clocks from
   * `context.reveal` when the chart renders it.
   */
  option: (data: D, context: PlotContext) => PlotOption;
  fill?: PlotFillSpec;
  /** `cpu` draws the fill on the 2D surface even where WebGL is there. */
  renderer?: 'auto' | 'cpu';
  /** The entrance's clocks at a level; the chart reveal tokens' by default. */
  timing?: (level: MotionLevel) => RevealTiming;
  /**
   * Where the marks sit on the entrance's front: `phases` (default) spreads
   * the measured and the projected marks each across their own front; `whole`
   * spreads them across one, for a chart whose projected marks continue the
   * measured ones (give it a timing that starts the projected marks with
   * the measured).
   */
  front?: 'phases' | 'whole';
  /**
   * Holds the fill's lens off while true: the keyboard cursor is on a mark,
   * or a tap pinned one.
   */
  lensOff?: boolean;
}

/** A mounted plot. */
export interface PlotApi {
  /** Goes on the plot's element. */
  ref: RefObject<HTMLDivElement>;
  /** The chart, once mounted. */
  chart: PlotChart | null;
  reveal: Reveal;
  /** The surface the fill draws on. */
  fillTier: FillTier;
  /** The plot sits in a v11 theme, for the DOM drawn beside it. */
  classic?: boolean;
  /** Plays the entrance again. */
  replay(): void;
}

const NO_MARKS: RevealLayout = { measured: [], projected: [] };
/** The colors a context gives before the plot's own are read. */
const FALLBACK_SKIN: PlotSkin = {
  theme: 'light',
  skin: resolveChartSkin('light'),
};

/**
 * The reveal's layout for a list of marks: each phase's marks spread along
 * `x` from its first to its last, or with `whole`, every mark spread along
 * one front.
 *
 * @param marks The marks.
 * @param front `phases` (default): each phase on its own front. `whole`: one
 *   front across both.
 * @returns The layout.
 */
export function revealLayout(
  marks: readonly PlotMark[],
  front: 'phases' | 'whole' = 'phases'
): RevealLayout {
  if (front === 'whole') {
    // One front across every mark: a phase's marks sit where they are on it.
    const all = revealSlots(marks);
    const slots = new Map(all.map((s) => [s.key, s]));
    const phase = (basis: ChartBasis) =>
      marks.flatMap((m) => {
        const slot = slots.get(m.key);
        return m.basis === basis && slot ? [slot] : [];
      });
    return { measured: phase('measured'), projected: phase('projected') };
  }
  const phase = (basis: ChartBasis) =>
    revealSlots(marks.filter((m) => m.basis === basis));
  return { measured: phase('measured'), projected: phase('projected') };
}

/**
 * How far each mark's leading edge moves in a data change, px: a staying
 * mark's move, and the height a mark that enters or leaves grows or
 * shrinks by.
 *
 * @param before The marks shown.
 * @param after The marks to show.
 * @param width The plot's width, px.
 * @param height The plot's height, px.
 * @returns The distances.
 */
export function markTravels(
  before: readonly PlotMark[],
  after: readonly PlotMark[],
  width: number,
  height: number
): number[] {
  const was = new Map(before.map((m) => [m.key, m]));
  const out: number[] = [];
  for (const m of after) {
    const old = was.get(m.key);
    was.delete(m.key);
    out.push(
      old && old.basis === m.basis
        ? Math.max(
            Math.abs(m.x - old.x) * width,
            Math.abs((m.y ?? 0) - (old.y ?? 0)) * height
          )
        : (m.y ?? 0) * height
    );
  }
  for (const gone of was.values()) {
    out.push((gone.y ?? 0) * height);
  }
  return out;
}

/** Where a stepped mark appears: half-way through its dissolve. */
const STEP_AT = 0.5;

/**
 * A chart's plot.
 *
 * @param options The family's registration, the data and how to draw it.
 * @returns The element's ref, the chart, its reveal, and `replay`.
 */
export function usePlot<D>(options: PlotOptions<D>): PlotApi {
  const { data, renderer = 'auto' } = options;
  const ref = useRef<HTMLDivElement>(null);
  const level = useChartMotionLevel(ref);
  const skin = usePlotSkin(ref);
  const [chart, setChart] = useState<PlotChart | null>(null);
  const [fillTier, setFillTier] = useState<FillTier>('none');

  const fill = useRef<PlotFill | null>(null);
  const shown = useRef<{ data: D; marks: readonly PlotMark[] } | null>(null);
  const lastOption = useRef<PlotOption | null>(null);
  // What the fill and the context read at paint time: this render's values.
  const live = useRef({ options, skin, level });
  useLayoutEffect(() => {
    live.current = { options, skin, level };
  });

  const [reveal] = useState(() =>
    createReveal(revealTiming('full'), NO_MARKS, {
      onFrame: () => fill.current?.redraw(),
    })
  );
  const [context] = useState<PlotContext>(() => ({
    get theme() {
      return (live.current.skin ?? FALLBACK_SKIN).theme;
    },
    get skin() {
      return (live.current.skin ?? FALLBACK_SKIN).skin;
    },
    get level() {
      return live.current.level;
    },
    reveal,
    dissolve(key) {
      const value = reveal.dissolve(key);
      const projected =
        shown.current?.marks.filter((m) => m.basis === 'projected').length ?? 0;
      if (!fill.current?.steps(projected)) {
        return value;
      }
      return value >= STEP_AT ? 1 : 0;
    },
  }));

  // The chart and its fill, for the element's life.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    const mounted = mountPlot(el, live.current.options.register);
    reveal.attach(mounted.chart);
    fill.current = createPlotFill(mounted.chart, {
      renderer,
      clip: live.current.options.fill?.clip,
      onTier: setFillTier,
      immediate: () => live.current.level !== 'full',
      lens: live.current.options.fill?.lens
        ? () =>
            lensAllowed(
              !!live.current.options.fill?.lens,
              live.current.level,
              !!live.current.options.lensOff
            )
        : undefined,
      shapes: (c) => live.current.options.fill?.shapes(c, context) ?? null,
      look: (c) => {
        const spec = live.current.options.fill;
        const now = live.current.skin;
        if (!spec || !now) {
          return null;
        }
        const look = spec.look(now.theme);
        return look.solid
          ? null
          : fillSurfaceParams(
              look,
              spec.color?.(now.skin) ??
                roleColor(now.skin, CHART_DESIGN.color.projected),
              spec.falloff?.(c)
            );
      },
    });
    setChart(mounted.chart);
    return () => {
      fill.current?.dispose();
      fill.current = null;
      reveal.dispose();
      mounted.dispose();
      shown.current = null;
      lastOption.current = null;
      setChart(null);
    };
  }, [reveal, context, renderer]);

  // The lens follows the motion level and the family's hold.
  const lensOff = options.lensOff;
  useLayoutEffect(() => {
    fill.current?.refreshLens();
  }, [chart, level, lensOff]);

  // The option: the entrance the first time, a data change when `data` is
  // new, a redraw in place for anything else.
  const { option, timing, front } = options;
  useLayoutEffect(() => {
    if (!chart || chart.isDisposed() || !skin) {
      return;
    }
    const marks = live.current.options.marks(data);
    const layout = revealLayout(marks, front);
    reveal.setTiming((timing ?? revealTiming)(level));
    const before = shown.current;
    const first = !before;
    if (!before) {
      reveal.update(layout);
    } else if (before.data !== data) {
      reveal.beforeUpdate();
      reveal.update(
        layout,
        travelClock(
          markTravels(before.marks, marks, chart.getWidth(), chart.getHeight()),
          level
        )
      );
    }
    shown.current = { data, marks };
    const next: PlotOption = {
      ...option(data, context),
      animation: level === 'full',
    };
    lastOption.current = next;
    if (first) {
      reveal.play();
      chart.setOption(next, { notMerge: true });
    } else {
      chart.setOption(next);
    }
    fill.current?.redraw();
  }, [chart, skin, level, data, option, timing, front, reveal, context]);

  const replay = useCallback(() => {
    if (chart && lastOption.current) {
      replayReveal(chart, reveal, lastOption.current);
      fill.current?.redraw();
    }
  }, [chart, reveal]);

  const classic = !!skin?.skin.classic;
  return { ref, chart, reveal, fillTier, classic, replay };
}
