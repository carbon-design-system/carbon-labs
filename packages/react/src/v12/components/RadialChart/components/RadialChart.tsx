/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import {
  forwardRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { Button } from '@carbon-labs/react-button';
import { Maximize, Minimize } from '@carbon-labs/react-motion-icons';
import {
  usePrefersReducedMotion,
  type MotionLevel,
} from '@carbon-labs/v12-motion';
import {
  createFrameDriver,
  type FrameDriver,
} from '@carbon-labs/v12-motion/charts';
import {
  CHART_DESIGN,
  ChartCard,
  MarkCursor,
  chartMotionLevel,
  SeriesLegend,
  chartFill,
  formatChartNumber,
  resolveChartSkin,
  chartStatusEdge,
  swatchSvg,
  useSeriesLegend,
  type ChartCardProps,
  type MarkCursorPosition,
  type ChartFormat,
  type ChartReference,
  type ChartSeriesColors,
  type ChartSize,
  type ChartState,
  type ChartTheme,
} from '@carbon-labs/react-charts';
import {
  ChartHoverLayer,
  registerRadialPlot,
  seriesShapes,
  useChartHover,
  usePlot,
  withRevealFront,
  type ChartHoverTarget,
  type PlotFillSpec,
} from '@carbon-labs/react-charts/plot';
import {
  RADIAL_GEOMETRY,
  arcOf,
  compactPlotHeight,
  endsShown,
  layoutOf,
  shiftLayout,
  type RadialLayout,
  type RadialSpan,
} from './geometry';
import { entering, entrancePlan, limitShareOf, radialTiming } from './entrance';
import {
  playExpand,
  snapshotCard,
  type ExpandSnapshot,
  type Moving,
} from './expand';
import {
  describeRadial,
  cleanRadial,
  limitLayout,
  radialMarks,
  radialOption,
  ringKeys,
  radialLabels,
  rgbOf,
  type RadialData,
  type RadialLook,
} from './radial-plot';
import { childNamed, itemElement } from './shared/chart-items';
import { radialTarget, type RadialMark } from './tip';
import { useMarkHover, type OnMarkHover } from './mark-hover';
import { registerInsetSector } from './shared/outline-shape';
import { useZoneTheme } from './shared/theme';
import { ringInk, ringPalette, ringState } from './ring-state';
import type { RadialLabels, RadialRing } from './types';
import './radial-chart.scss';

/* ============================================================================
 * RadialChart: rings against a limit, in a chart card.
 *
 *   rings      each a value against its maximum, and where it is heading:
 *              the measured arc, then the projected one after it
 *   limit      `threshold`: a tick across every ring, labeled on the outer
 *   color      neutral shades (up to three rings) or, with `seriesColors`
 *              or more rings, the palette's hues; warning and danger come
 *              from the limit only
 *   span       one ring is a half ring, a gauge; more are full rings,
 *              concentric. `span` says otherwise
 *   legend     a column beside full rings, and half rings with more than one:
 *              the ring's key, its name and its value
 *   hover      the plot's hover layer: the ring under the pointer shows its
 *              tooltip at its tip and takes its series' emphasis, as its
 *              legend chip does: the other rings dim
 *   motion     one flowing entrance: the rings grow from the center out as
 *              one stack, each ring's value one front through the measured
 *              arc and on into the projected one, the rings overlapping and
 *              the limit's ticks landing with the last front; a data change
 *              moves each arc from where it is. Reduced: the plot fades in
 *              place. None: it lands at once
 *   a11y       the plot is an image named by `label`, by default every
 *              ring's values and the limit in words; the legend lists the
 *              same values as text
 *   direction  the plot stays left to right; the card around it mirrors,
 *              and so does the legend's rows
 * ========================================================================== */

export interface RadialChartProps extends Omit<
  ChartCardProps,
  'children' | 'legend' | 'size' | 'state' | 'format'
> {
  /**
   * The rings, the outer first. A plot holds at most six: the rest are not
   * drawn or listed. A value, maximum or projection that is not a finite
   * number is read as 0 (a projection, as none).
   */
  rings: readonly RadialRing[];
  /** The limit drawn across every ring. */
  threshold?: ChartReference;
  /**
   * What tells the rings apart under the limit. Default `neutral`.
   *
   * `neutral`: up to three rings take neutral shades, so color is left for the
   * limit's status. `category`: the palette's hues. More than three rings take
   * hues either way.
   */
  seriesColors?: ChartSeriesColors;
  /**
   * A half ring (a gauge) or full rings. One ring is half by default, more
   * are full. An expandable card ignores it: closed it is a half ring, open
   * it is full.
   */
  span?: RadialSpan;
  /** `sm` 380, `md` the 405 summary card, `lg` 640. Default `sm`. */
  size?: ChartSize;
  /** What the card shows: its data, a skeleton, its empty state or its error. */
  state?: ChartState;
  /** How values are written, and in which locale. */
  format?: ChartFormat;
  /** The plot's accessible name: what the rings show. */
  label?: string;
  /**
   * The words the chart writes, for another language: the tooltip's rows,
   * the legend's name and the expand button's. Each defaults to the English.
   */
  labels?: Partial<RadialLabels>;
  /**
   * The card is open: full rings, the legend and the description. Closed, it
   * is a compact half ring. Setting it, or `onExpandedChange`, adds the
   * button that changes it; `size` is the closed card's.
   */
  expanded?: boolean;
  /** The button asked for the other size. */
  onExpandedChange?: (expanded: boolean) => void;
}

/** Registers what the rings draw with, once per plot. */
const registerRadial = () => {
  registerRadialPlot();
  registerInsetSector();
};

/**
 * An element's size, kept as it resizes. It is read again after every
 * commit, so a card that changes size reads its new box before it paints.
 *
 * @returns The element's ref, and its width and height, px.
 */
function useBox() {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  // What was last set, so a commit that changed nothing sets nothing.
  const last = useRef(box);
  const read = useCallback(() => {
    const el = ref.current;
    if (
      el &&
      (el.clientWidth !== last.current.width ||
        el.clientHeight !== last.current.height)
    ) {
      last.current = { width: el.clientWidth, height: el.clientHeight };
      setBox(last.current);
    }
  }, []);
  useLayoutEffect(read);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, [read]);
  return { ref, ...box };
}

/** A card changing size: how it was, and which way it goes. */
interface Morph {
  host: HTMLElement;
  from: ExpandSnapshot;
  expanding: boolean;
}

/**
 * The page's direction round the card. The plot and its slot are left to
 * right; the legend beside the rings follows the card.
 *
 * @param ref An element inside the card.
 * @returns The direction.
 */
function useDirection(ref: { current: HTMLElement | null }): 'ltr' | 'rtl' {
  const [dir, setDir] = useState<'ltr' | 'rtl'>('ltr');
  useLayoutEffect(() => {
    const card = ref.current?.closest('.cds-chart-card') ?? document.body;
    const rtl =
      getComputedStyle(card).direction === 'rtl' ||
      card.closest('[dir]')?.getAttribute('dir') === 'rtl';
    setDir(rtl ? 'rtl' : 'ltr');
  }, [ref]);
  return dir;
}

interface PlotViewProps {
  data: RadialData;
  span: RadialSpan;
  size: ChartSize;
  /** The plot runs to the card's edges: what it draws keeps the card's padding. */
  bleed: boolean;
  format: ChartFormat;
  words: RadialLabels;
  label: string;
  compact: boolean;
  /** The rings take the palette's hues. */
  category: boolean;
  /** The card is changing size: the rings glide with it. */
  morph: Morph | null;
  /** The move is over, or never began. */
  onMorphed: () => void;
  /** Where the rings rest, for the card to measure before its size changes. */
  layoutRef: { current: RadialLayout | null };
  /**
   * Where the rings are drawn while a move plays, in the plot slot's
   * coordinates; null otherwise. A card asked to move again starts from it.
   */
  drawnRef: { current: RadialLayout | null };
}

/** The plot and its legend: what the card's plot slot holds. */
function PlotView({
  data,
  span,
  size,
  bleed,
  format,
  words,
  label,
  compact,
  category,
  morph,
  onMorphed,
  layoutRef,
  drawnRef,
}: PlotViewProps) {
  const { rings } = data;
  const limit = data.threshold?.value;
  const keys = useMemo(() => ringKeys(rings), [rings]);
  const hasLegend = span === 'full' || rings.length > 1;
  const inset = bleed ? CHART_DESIGN.layout[size].padX : 0;
  const box = useBox();
  const dir = useDirection(box.ref);
  const reducedPreference = usePrefersReducedMotion();
  const chartRef = useRef<ReturnType<typeof usePlot>['chart']>(null);

  // The legend's focus (the keyboard cursor's ring) dims the other rings, on
  // its clock. Each frame sets the arcs' opacity on the live elements, and
  // the plot paints.
  const legendRef = useRef<ReturnType<typeof useSeriesLegend> | null>(null);
  const paint = useCallback(() => {
    const chart = chartRef.current;
    const legend = legendRef.current;
    if (!chart || chart.isDisposed() || !legend) {
      return;
    }
    keys.forEach((key, i) => {
      const dim = legend.dim(key);
      const arc = childNamed(itemElement(chart, 'rings', i), 'fill');
      arc?.setStyle({ opacity: dim });
      const projected = itemElement(chart, 'projected', i);
      const solid = childNamed(projected, 'fill');
      if (solid?.style?.fill !== 'transparent') {
        solid?.setStyle({ opacity: dim });
      }
      childNamed(projected, 'edge')?.setStyle({ opacity: dim });
    });
    chart.getZr().refresh();
  }, [keys]);
  const legend = useSeriesLegend({
    series: rings.map((r, i) => ({ id: keys[i], label: r.label })),
    mode: 'static',
    onFrame: paint,
  });
  legendRef.current = legend;

  const look = useMemo<RadialLook>(
    () => ({
      span,
      size,
      legend: hasLegend,
      inset,
      compact,
      format,
      words,
      category,
      dim: (key) => legendRef.current?.dim(key) ?? 1,
    }),
    [span, size, hasLegend, inset, compact, format, words, category]
  );
  // The context the option last read: a move draws its frames with it.
  const contextRef = useRef<Parameters<typeof radialOption>[1] | null>(null);
  const lookRef = useRef(look);
  lookRef.current = look;
  // The data a move draws is the data now, not the data it began with.
  const dataRef = useRef(data);
  dataRef.current = data;
  // The entrance's frame driver. Declared ahead of the plot so that, on an
  // unmount, it stops before the plot disposes the chart: its handler comes off
  // the chart's clock rather than staying on a disposed one.
  const driver = useRef<FrameDriver | null>(null);
  useLayoutEffect(
    () => () => {
      driver.current?.stop();
      driver.current = null;
    },
    []
  );
  // Whether the first entrance has played: after it, the plot draws at rest.
  const enteredRef = useRef(false);
  const lookNow = useCallback(
    (l: RadialLook): RadialLook =>
      enteredRef.current ? { ...l, entered: true } : l,
    []
  );
  const option = useCallback(
    (d: RadialData, context: Parameters<typeof radialOption>[1]) => {
      contextRef.current = context;
      return radialOption(d, context, lookNow(look));
    },
    [look, lookNow]
  );

  // The dots, where the ring has them: the C8 look is a texture, the rest
  // a solid under a dotted outline, which the option draws itself.
  const fillId = span === 'half' && rings.length === 1 ? 'C8' : 'C8L';
  const textured = !chartFill(fillId).solid;
  const fill = useMemo<PlotFillSpec | undefined>(
    () =>
      textured
        ? {
            look: (theme) => chartFill(fillId, theme === 'dark'),
            shapes: (chart, context) => {
              // The ring's own ink, or a status color near and past the
              // limit.
              const ink = ringPalette(
                context.theme,
                rings.length,
                category || context.skin.classic
              ).small.map((c, i) =>
                ringInk(c, ringState(rings[i]?.value ?? 0, limit), context.skin)
              );
              const spread = chartFill(fillId, context.theme === 'dark').fill
                .revealSpread;
              return withRevealFront(
                seriesShapes(chart, 'projected', {
                  reveal: (_i, key) => context.dissolve(key),
                  color: (i, key) => {
                    const dim = legendRef.current?.dim(keys[i] ?? key) ?? 1;
                    const ring = rgbOf(ink[i] ?? ink[0]);
                    const track = rgbOf(context.skin.grid);
                    return ring.map(
                      (c, k) => track[k] + (c - track[k]) * dim
                    ) as [number, number, number];
                  },
                }),
                'start',
                spread
              );
            },
          }
        : undefined,
    [textured, fillId, rings, limit, keys, category]
  );

  // The entrance's clocks: every ring on one clock, to the last part.
  const limitShare = limitShareOf(rings, limit);
  const timing = useCallback(
    (level: MotionLevel) => radialTiming(level, rings.length, limitShare),
    [rings.length, limitShare]
  );

  const plot = usePlot({
    register: registerRadial,
    data,
    marks: radialMarks,
    option,
    fill,
    timing,
  });
  chartRef.current = plot.chart;

  // The entrance: the option on every frame while the reveal runs, each part
  // drawn where the one clock has brought it; then once more at rest.
  const { reveal } = plot;
  const runEntrance = useCallback(() => {
    driver.current?.stop();
    driver.current = null;
    const chart = plot.chart;
    if (!chart || chart.isDisposed() || reveal.level !== 'full') {
      enteredRef.current = true;
      return;
    }
    enteredRef.current = false;
    const draw = () => {
      const context = contextRef.current;
      // A card's move draws its own frames.
      if (!context || chart.isDisposed() || drawnRef.current) {
        return;
      }
      chart.setOption({
        ...radialOption(dataRef.current, context, lookNow(lookRef.current)),
        animation: false,
      });
    };
    const frames = createFrameDriver(chart, () => {
      draw();
      const plan = entrancePlan(
        dataRef.current.rings.length,
        limitShareOf(dataRef.current.rings, dataRef.current.threshold?.value)
      );
      if (!entering(plan, reveal.t)) {
        enteredRef.current = true;
        frames.stop();
      }
    });
    driver.current = frames;
    frames.start();
  }, [plot.chart, reveal, drawnRef, lookNow]);
  // The entrance plays when the plot first draws: start its frames then.
  const plays = useRef(0);
  useLayoutEffect(() => {
    if (reveal.plays !== plays.current) {
      plays.current = reveal.plays;
      runEntrance();
    }
  });

  // The plot's hover layer: the pointer on a ring or its limit, or the
  // keyboard cursor on a ring, shows its tooltip at the ring's tip. Pointing
  // at a ring is pointing at its series: the legend's emphasis, the other
  // rings dimmed and its chip lit, chip and plot on one clock. The limit's
  // tick belongs to no series.
  const hover = useChartHover({
    plot: plot.ref,
    // A tap's pin let go: a finger sends no leave event, so the ring's
    // emphasis goes with its tooltip here.
    onDismiss: () => legendRef.current?.point(null),
  });
  const tipFor = useRef<(mark: RadialMark) => ChartHoverTarget | null>(
    () => null
  );
  const onMarkHover = useCallback<OnMarkHover>(
    (mark) => {
      hover.show(mark ? tipFor.current(mark) : null, 'pointer');
      legendRef.current?.point(
        mark?.kind === 'ring' ? (keys[mark.index] ?? null) : null
      );
    },
    [hover, keys]
  );
  useMarkHover(plot.chart, keys, onMarkHover);
  // Escape under a resting mouse sends no leave event either.
  const hovering = !!hover.target;
  useEffect(() => {
    if (!hovering) {
      return;
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        legendRef.current?.point(null);
      }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [hovering]);

  const layout: RadialLayout | null =
    box.width > 0
      ? layoutOf(box.width, box.height, {
          span,
          count: rings.length,
          size,
          legend: hasLegend,
          inset,
          compact,
          ...limitLayout(data, look),
        })
      : null;
  layoutRef.current = layout;

  // The card changed size: the rings glide from where they were, in this
  // box's coordinates, to where they are, and the card's pieces with them.
  // The chart's box is widened for the move to cover both plots, so the
  // rings are never cut off by the smaller one.
  const moving = useRef<Moving | null>(null);
  useLayoutEffect(() => {
    if (!morph) {
      return;
    }
    // The rings move under the hover: it lets go, and comes back on the
    // pointer's or the cursor's next move.
    hover.clear();
    moving.current?.cancel();
    const chart = plot.chart;
    const el = plot.ref.current;
    const context = contextRef.current;
    const to = layout;
    const was = morph.from.layout;
    const level = chartMotionLevel(morph.host, reducedPreference);
    const slot = morph.host.querySelector('.cds-chart-card__plot');
    const rect = slot?.getBoundingClientRect();
    // Where the old plot sat in the new one's coordinates.
    const dx = rect ? morph.from.plot.left - rect.left : 0;
    const dy = rect ? morph.from.plot.top - rect.top : 0;
    const ox = Math.min(0, dx);
    const oy = Math.min(0, dy);
    const pinned = !!(el && rect && level === 'full' && to && was);
    if (pinned) {
      Object.assign(el.style, {
        position: 'absolute',
        left: `${ox}px`,
        top: `${oy}px`,
        width: `${Math.max(rect.width, morph.from.plot.width + dx) - ox}px`,
        height: `${Math.max(rect.height, morph.from.plot.height + dy) - oy}px`,
      });
    }
    let started = false;
    const unpin = () => {
      if (pinned) {
        for (const property of ['position', 'left', 'top', 'width', 'height']) {
          el.style.removeProperty(property);
        }
      }
    };
    const draw = (frame: { layout: RadialLayout } | null) => {
      if (!frame) {
        drawnRef.current = null;
        unpin();
        if (chart && !chart.isDisposed() && context && started) {
          // Settled: the plot's own box and option, with its animation back.
          chart.resize({ animation: { duration: 0 } });
          chart.setOption({
            ...radialOption(dataRef.current, context, lookRef.current),
            animation: context.level === 'full',
          });
        }
        onMorphed();
        return;
      }
      if (!chart || chart.isDisposed() || !context) {
        return;
      }
      drawnRef.current = frame.layout;
      const moved = shiftLayout(frame.layout, -ox, -oy);
      const ends = endsShown(arcOf(frame.layout, 0).sweep);
      const next = {
        ...radialOption(dataRef.current, context, {
          ...lookRef.current,
          frame: { layout: moved, ends },
        }),
        animation: false,
      };
      if (started) {
        chart.setOption(next);
      } else {
        // The first frame replaces what the plot drew for the new size, so
        // none of it animates.
        started = true;
        chart.resize({ animation: { duration: 0 } });
        chart.clear();
        chart.setOption(next, { notMerge: true });
      }
    };
    moving.current = playExpand({
      host: morph.host,
      from: morph.from,
      expanding: morph.expanding,
      level,
      rings:
        to && was && rect
          ? { from: shiftLayout(was, dx, dy), to, draw, chart }
          : null,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per move
  }, [morph]);
  useEffect(() => () => moving.current?.cancel(), []);
  const fmt = (v: number) => formatChartNumber(v, format.value, format.locale);
  const theme = useZoneTheme(box.ref);
  // A ring's color on the card and in the tooltip: its own, or a status
  // color near and past the limit.
  const inkOn = (on: ChartTheme) => {
    const status = resolveChartSkin(on);
    const hues = category || plot.classic;
    return ringPalette(on, rings.length, hues).large.map((c, i) =>
      ringInk(c, ringState(rings[i]?.value ?? 0, limit), status)
    );
  };
  const ink = inkOn(theme);
  // The tooltip's keys sit on its surface: the theme opposite the card's,
  // or the card's own to match.
  const tipTheme =
    CHART_DESIGN.tooltip.contrast === 'inverse'
      ? theme === 'light'
        ? 'dark'
        : 'light'
      : theme;
  const keyInk = inkOn(tipTheme);
  tipFor.current = (mark) => {
    const at = drawnRef.current ?? layout;
    return at ? radialTarget(data, mark, at, words, format, ink, keyInk) : null;
  };
  // New data, words, colors or size: the mark in hover says and points
  // anew, or, gone from the data, lets go, a pinned tooltip too.
  const held = hover.target?.id ?? null;
  useLayoutEffect(() => {
    if (!held) {
      return;
    }
    const [kind, index] = held.split(':');
    const next = tipFor.current({
      kind: kind === 'limit' ? 'limit' : 'ring',
      index: Number(index),
    });
    if (next) {
      hover.update(next);
    } else {
      hover.clear();
    }
    // When what the target reads changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, words, format, theme, box.width, box.height]);
  const items = rings.map((r, i) => {
    // A ring near or past the limit says so by a mark too, not by its color
    // alone. A v11 theme keeps its key as it was.
    const state = plot.classic ? 'under' : ringState(r.value, limit);
    const kind = state === 'near' ? 'warning' : 'danger';
    const edge = chartStatusEdge(kind, theme, plot)?.stroke;
    return {
      id: keys[i],
      label: r.label,
      value: fmt(r.value),
      swatch: swatchSvg('bar', ink[i], { area: 'bar' }),
      color: ink[i],
      area: 'bar' as const,
      status:
        state === 'under'
          ? undefined
          : ({ kind, label: words[kind]!, edge } as const),
    };
  });

  // The keyboard's way in: one position, and Up and Down between the rings.
  // The cursor holds the ring in focus and its tooltip shows.
  const describeRing = (position: MarkCursorPosition): string => {
    const i = keys.indexOf(position.seriesId);
    const ring = rings[i];
    return ring
      ? describeRadial(
          { rings: [ring], threshold: data.threshold },
          format,
          words
        )
      : '';
  };
  const showRing = (position: MarkCursorPosition | null) => {
    const i = position ? keys.indexOf(position.seriesId) : -1;
    hover.show(
      i < 0 ? null : tipFor.current({ kind: 'ring', index: i }),
      'keyboard'
    );
  };
  const reach = layout ? layout.R + RADIAL_GEOMETRY.tickOverhang : 0;
  const columnAt = () =>
    layout && box.width > 0
      ? {
          start: Math.max(0, (layout.cx - reach) / box.width),
          end: Math.min(1, (layout.cx + reach) / box.width),
        }
      : { start: 0, end: 1 };

  return (
    <div ref={box.ref} className="cds-radial-chart" data-span={span}>
      <div
        ref={plot.ref}
        className="cds-chart-plot"
        dir="ltr"
        role="img"
        aria-label={label}
        data-fill={plot.fillTier}
      />
      <ChartHoverLayer hover={hover} />
      <MarkCursor
        label={label}
        columns={1}
        columnAt={columnAt}
        series={rings.map((r, i) => ({ id: keys[i], label: r.label }))}
        describe={describeRing}
        onMove={showRing}
        legend={legend}
      />
      {hasLegend && layout ? (
        <SeriesLegend
          className="cds-radial-chart__legend"
          legend={legend}
          items={items}
          label={words.rings}
          dir={dir}
          style={
            {
              left: layout.legendX,
              top: layout.legendY,
            } as CSSProperties
          }
        />
      ) : null}
    </div>
  );
}

/** Rings against a limit, in a chart card. */
export const RadialChart = forwardRef<HTMLDivElement, RadialChartProps>(
  function RadialChart(
    {
      rings,
      threshold,
      span,
      seriesColors,
      size = 'sm',
      state = 'ready',
      format = {},
      label,
      labels,
      expanded: expandedProp,
      onExpandedChange,
      description,
      headerActions,
      style,
      ...card
    },
    ref
  ) {
    // The data keeps its identity while its content does: a parent that
    // builds a new array each render is not changing the data.
    const clean = cleanRadial(rings, threshold);
    const content = JSON.stringify([clean.rings, clean.threshold ?? null]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- by content
    const data = useMemo<RadialData>(() => clean, [content]);
    const formatKey = JSON.stringify(format);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- by content
    const stable = useMemo(() => format, [formatKey]);
    const wordsKey = JSON.stringify(labels ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- by content
    const words = useMemo(() => radialLabels(labels), [wordsKey]);
    const empty = state === 'ready' && data.rings.length === 0;

    // An expandable card: closed, a compact half ring on the closed size's
    // card; open, full rings, the legend and the description on the large
    // card.
    const expandable = expandedProp !== undefined || !!onExpandedChange;
    const [own, setOwn] = useState(false);
    const expanded = expandable && (expandedProp ?? own);
    const cardSize: ChartSize = expanded ? 'lg' : size;
    const shape: RadialSpan = expandable
      ? expanded
        ? 'full'
        : 'half'
      : (span ?? (data.rings.length === 1 ? 'half' : 'full'));
    const compact = expandable && !expanded;
    const name = label ?? describeRadial(data, stable, words);

    // Measured before the new size is drawn (this render sees the old
    // document), played once it is.
    const host = useRef<HTMLDivElement>(null);
    const layout = useRef<RadialLayout | null>(null);
    const drawn = useRef<RadialLayout | null>(null);
    const was = useRef(expanded);
    const before = useRef<ExpandSnapshot | null>(null);
    // Only a plot on the card glides; with a message, a skeleton or nothing
    // yet, the new size just lands.
    const plotShown = state === 'ready' && !empty;
    if (was.current !== expanded) {
      // A card asked to move again starts from where the rings are drawn,
      // not from where the move in progress was going.
      before.current =
        expandable && plotShown && host.current
          ? snapshotCard(host.current, drawn.current ?? layout.current)
          : null;
      was.current = expanded;
    }
    const [morph, setMorph] = useState<Morph | null>(null);
    useLayoutEffect(() => {
      const from = before.current;
      before.current = null;
      if (from && host.current) {
        setMorph({ host: host.current, from, expanding: expanded });
      }
    }, [expanded]);
    const done = useCallback(() => setMorph(null), []);

    const toggle = () => {
      setOwn(!expanded);
      onExpandedChange?.(!expanded);
    };
    const vars = compact
      ? ({
          '--cds-chart-plot-height': `${compactPlotHeight()}px`,
          ...style,
        } as CSSProperties)
      : style;

    return (
      // The host is what a parent lays out (CardGrid reads `data-span` and
      // `hidden` from its own children), so both go on it as well.
      <div
        ref={host}
        className="cds-radial-chart-host"
        data-width={card.width === 'fill' ? 'fill' : undefined}
        data-span={(card as { 'data-span'?: number | string })['data-span']}
        hidden={card.hidden}>
        <ChartCard
          {...card}
          ref={ref}
          size={cardSize}
          state={empty ? 'empty' : state}
          format={format}
          // The description is the open card's.
          description={expandable && !expanded ? undefined : description}
          headerActions={
            <>
              {headerActions}
              {expandable ? (
                <Button
                  frame="ghost"
                  size="sm"
                  hasIconOnly
                  renderIcon={expanded ? Minimize : Maximize}
                  iconDescription={expanded ? words.collapse : words.expand}
                  aria-expanded={expanded}
                  onClick={toggle}
                />
              ) : null}
            </>
          }
          style={vars}>
          <PlotView
            data={data}
            span={shape}
            size={cardSize}
            bleed={
              card.plotBleed ??
              (card.width !== 'fill' && CHART_DESIGN.layout[cardSize].plotBleed)
            }
            format={stable}
            words={words}
            label={name}
            compact={compact}
            category={seriesColors === 'category'}
            morph={morph}
            onMorphed={done}
            layoutRef={layout}
            drawnRef={drawn}
          />
        </ChartCard>
      </div>
    );
  }
);
RadialChart.displayName = 'RadialChart';
