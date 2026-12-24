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
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  CHART_DESIGN,
  MarkCursor,
  chartCurve,
  chartKeyColor,
  resolveChartMotion,
  roleColor,
  type ChartFill,
  type ChartKind,
  type ChartSkin,
  type ChartTheme,
  type SeriesLegendState,
  type ChartFormat,
} from '@carbon-labs/react-charts';
import {
  ChartHoverLayer,
  seriesShapes,
  useChartHover,
  usePlot,
  withRevealFront,
  type ChartGlideClock,
  type ChartHoverSource,
  type ChartHoverTarget,
  type PlotContext,
  type PlotFillSpec,
  type PlotHandle,
} from '@carbon-labs/react-charts/plot';
import type { MotionLevel } from '@carbon-labs/v12-motion';
import { useChartMotionLevel } from '@carbon-labs/v12-motion/charts';
import { cx } from '@carbon-labs/react-util';
import { barTiming } from './entrance';
import { registerBarChartPlot } from './runtime';
import {
  barModel,
  marksAt,
  plotMarks,
  valueShare,
  type BarModel,
} from './model';
import {
  PLOT_INSET,
  SERIES,
  barFrame,
  barOption,
  slotAxis,
  barSlots,
  fillOf,
  markColors,
  markPlace,
  clearLabel,
  statusBoxes,
  statusEnds,
  barBoxes,
  measuredColor,
  modelHued,
  projectedInk,
  ruleX,
  shortProjected,
} from './option';
import { fillChannels } from './shared/fillColor';
import { asStatus, hasStatus } from './status';
import { hoverPips } from './shared/hoverMark';
import { useLabelTravel } from './shared/labelTravel';
import { liftedColor, useLift, type LiftState } from './shared/useLift';
import { dimSeriesItems, grayDim } from './shared/seriesDim';
import { useMarkHover } from './shared/useMarkHover';
import { slotShare } from './shared/slots';
import {
  describePosition,
  plotSummary,
  statusSentences,
  slotLabel,
  tooltipFor,
  valueText,
  barLabels,
  nameOf,
} from './text';
import type { BarChartData } from './types';

/* ============================================================================
 * BarPlot: the bar chart's plot, as its card's child.
 *
 *   marks      measured up to now, projected after it; a projected value as
 *              a textured bar, or as its likely range beside measured pills
 *   rule       between the last measured slot and the first projected one,
 *              labeled with `labels.now`; the reference across the plot as
 *              round dots, labeled
 *   entrance   the measured marks on the reveal's front, then the projected
 *              ones; a data change travels from where the marks are, and a
 *              mark that was projected grows inside its projection as the
 *              projection dissolves out
 *   hover      the plot's hover layer: the column's band glides between
 *              slots on the tooltip's clock (the layer's glide: one time, one
 *              curve, turned mid-move from where it is); the tooltip says the
 *              slot, its basis and every value in it; a pip (opt-in) is
 *              still: it appears with the tooltip, jumps from bar to bar
 *              and leaves with it, with no motion of its own
 *   keyboard   one tab stop over the plot (MarkCursor): Left and Right along
 *              the slots; the band and the tooltip follow it, over the
 *              pointer's
 *   direction  the plot stays left to right in a right-to-left page
 * ========================================================================== */

export interface BarPlotProps extends BarChartData {
  /** The series legend's state: hidden series leave the plot, and the focus dims the rest. */
  legend?: SeriesLegendState;
  /** Hands the owner of the legend the plot's repaint, for the legend's frames. */
  onLegendFrame?: (repaint: () => void) => void;
  /** The theme the plot resolved, and whether it is a v11 one, for the legend's keys. */
  onTheme?: (theme: ChartTheme, classic: boolean) => void;
  /** The plot's accessible name. By default, a summary of the data. */
  label?: string;
  /** Show a value pip on the hovered bar, still: it jumps with the tooltip and leaves with it. Off by default. */
  pips?: boolean;
  className?: string;
}

/** The fill's pitch is the same in both themes for the bars: the DOM layers read the light one. */
const GEOMETRY_THEME = 'light';
const NO_FORMAT: ChartFormat = {};

/** A caption character's width, as a share of the caption's size: a sans digit, tracked. Wide capitals (W, M) run wider, and LABEL_CLEAR absorbs only a little of it. */
const CAPTION_CHAR = 0.62;
/** The least room between two x labels, px. */
const LABEL_CLEAR = 8;

/**
 * The slots whose x label is printed: the first, the first projected one
 * (just after the rule) and the last, each only where it clears the one
 * before it. The rest are in the tooltip and the cursor.
 *
 * @param model The model.
 * @param width The plot's width, px.
 * @param fill The fill the slots snap to.
 * @param format The format.
 * @param categories The category labels.
 * @returns The slots.
 */
function printedSlots(
  model: BarModel,
  width: number,
  fill: ChartFill,
  format: ChartFormat,
  categories?: readonly string[]
): number[] {
  const count = model.slots.length;
  const g = barSlots(model, width, fill);
  const size = CHART_DESIGN.type.sm.caption;
  const room = (slot: number) =>
    slotLabel(model, slot, format, categories).length * size * CAPTION_CHAR +
    LABEL_CLEAR;
  const out: number[] = [];
  for (const slot of [0, model.split, count - 1]) {
    if (slot < 0 || slot >= count || out.includes(slot)) {
      continue;
    }
    const before = out[out.length - 1];
    const last = slot === count - 1 && slot > 0;
    // A last label ends at its slot's end; the others start at theirs.
    const gap =
      before == null
        ? Infinity
        : (slot - before) * g.span - room(before) - (last ? room(slot) : 0);
    if (gap >= 0) {
      out.push(slot);
    }
  }
  return out;
}

/** A bar chart's plot. */
export const BarPlot = forwardRef<PlotHandle, BarPlotProps>(function BarPlot(
  { label, pips = false, className, legend, onTheme, onLegendFrame, ...data },
  ref
) {
  const format = data.format ?? NO_FORMAT;
  const words = useMemo(() => barLabels(data.labels), [data.labels]);
  const { categories, kind } = data;

  // The model, kept until the data changes: a data change needs the marks
  // before it.
  const hidden = legend?.hidden;
  const hiddenKey = hidden ? [...hidden].sort().join('\n') : '';
  const [model, setModel] = useState(() => barModel(data, undefined, hidden));
  const [source, setSource] = useState({ data, hiddenKey });
  if (
    source.hiddenKey !== hiddenKey ||
    (source.data !== data && changed(source.data, data))
  ) {
    setSource({ data, hiddenKey });
    setModel(barModel(data, model, hidden));
  }

  const root = useRef<HTMLDivElement>(null);
  const band = useRef<HTMLSpanElement>(null);
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  const horizontal = model.orientation === 'horizontal';

  // A horizontal plot's category column and the room for its values at the
  // bars' ends, from its labels at the caption's size. A row below zero says
  // its value past its left end and the others past their right, while every
  // value fits so. Failing that, all of them go past the right end, and
  // failing that too, the plot draws none: the tooltip and the summary still
  // say them. With anything below zero the bars keep their share of the width.
  const charPx = CHART_DESIGN.type.sm.caption * CAPTION_CHAR;
  const totals = useMemo(() => rowValues(model, format), [model, format]);
  const signed =
    horizontal &&
    model.marks.some((m) => m.value < 0 || (m.point.low ?? 0) < 0);
  const wanted = horizontal
    ? Math.min(
        width * LABEL_MAX,
        Math.max(
          0,
          ...model.slots.map(
            (_, i) => slotLabel(model, i, format, categories).length * charPx
          )
        ) +
          2 * LABEL_GAP
      )
    : 0;
  /** A row's value, px: a little over where the fit of it is what counts. */
  const textPx = (value: number) => {
    const text = valueText(value, format);
    const wider = signed ? (text.match(WIDE)?.length ?? 0) * WIDE_MORE : 0;
    return (text.length + wider) * charPx;
  };
  /** The values said on one side, px. */
  const widths = (below: boolean) =>
    totals.filter((t) => t.value < 0 === below).map((t) => textPx(t.value));
  /** Each row's place in those rooms, and whether every value fits its own. */
  const layRows = (rooms: RowRooms, atRight: boolean) => {
    const places = horizontal
      ? placeRows(model, totals, width, rooms, atRight, kind)
      : [];
    const fit =
      !signed ||
      places.every((place, i) =>
        place.right !== undefined
          ? width - place.right - textPx(totals[i].value) >= rooms.column - 1
          : place.left + textPx(totals[i].value) <= width + 1
      );
    return { rooms, places, fit };
  };
  let laid = layRows(
    signed
      ? fitRows(width, wanted, widths(true), widths(false))
      : {
          column: wanted,
          below: 0,
          above: horizontal ? Math.max(0, ...widths(false)) + LABEL_GAP : 0,
        },
    false
  );
  if (!laid.fit) {
    const rooms = fitRight(
      width,
      wanted,
      // A slot only a hidden series has holds no row: filtered out.
      totals.filter(Boolean).map((t) => ({
        from: valueShare(model, t.hi),
        text: textPx(t.value),
      }))
    );
    const moved = rooms && layRows(rooms, true);
    laid = moved?.fit
      ? moved
      : {
          rooms: { column: wanted, below: 0, above: LABEL_GAP },
          places: [],
          fit: false,
        };
  }
  const rowPlaces = laid.places;
  const { column } = laid.rooms;
  const frameLeft = Math.round(column + laid.rooms.below);
  const frameRight = Math.round(laid.rooms.above);
  const frame = useMemo(
    () => barFrame(model, frameLeft, frameRight),
    [model, frameLeft, frameRight]
  );

  // The plot's colors, as its last option had them, for the tooltip's keys.
  const context = useRef<PlotContext | null>(null);
  const tooltip = useCallback(
    (slot: number) => {
      const ctx = context.current;
      return ctx
        ? tooltipFor(
            model,
            slot,
            format,
            words,
            {
              skin: ctx.skin,
              theme: ctx.theme,
              // A v11 theme's tooltip keys a status only where a point has one.
              kind: ctx.skin.classic ? undefined : kind,
              measured: (series, mark) =>
                measuredColor(model, kind, ctx.skin, ctx.theme, series, mark),
              projected: (series, mark) =>
                projectedInk(model, mark ?? { series }, ctx.skin, ctx.theme),
              keyed: (color) => chartKeyColor(ctx.theme, ctx.skin, color),
            },
            categories
          )
        : null;
    },
    [model, format, words, kind, categories]
  );
  // The theme the plot resolved goes up, for the legend's keys.
  const seen = useRef<ChartSkin | null>(null);
  const latestOnTheme = useRef(onTheme);
  latestOnTheme.current = onTheme;
  const option = useCallback(
    (m: BarModel, ctx: PlotContext) => {
      context.current = ctx;
      if (seen.current !== ctx.skin) {
        seen.current = ctx.skin;
        latestOnTheme.current?.(ctx.theme, !!ctx.skin.classic);
      }
      return barOption(m, ctx, { kind, frame });
    },
    [kind, frame]
  );
  // The fill the DOM layers and the short-bar rule measure with.
  const geomFill = useMemo(
    () => fillOf(model, GEOMETRY_THEME),
    // The fill is the look's: layout, orientation and projection.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [model.layout, model.orientation, model.projection]
  );
  /** The value axis' length, px: what a bar's span is a share of. */
  const valueLength = horizontal
    ? Math.max(0, width - frame.left - frame.right)
    : Math.max(0, height - frame.top - frame.bottom);
  // The hovered slot's lift, read by the dots' color and written on the bars.
  const lift = useRef<LiftState>({ slot: null, amount: 0 });
  const ranges = model.projection === 'range';
  const hued = modelHued(model);
  // A mark's opacity under the legend's focus, down to the gray dim where
  // the stylesheet sets one (bars that are grays alone).
  const grayLevel = useRef(NaN);
  const dimOf = useCallback(
    (i: number) =>
      grayDim(
        legend?.dim(model.marks[i]?.seriesId ?? '') ?? 1,
        grayLevel.current
      ),
    [legend, model]
  );
  const fill = useMemo<PlotFillSpec>(
    () => ({
      look: (theme) => fillOf(model, theme),
      // The dots of the projected bar under the pointer ease away from it.
      lens: true,
      shapes: (chart, context) => {
        const shapes = seriesShapes(chart, SERIES.bars, {
          filter: (i, key) => {
            const mark = model.marks[i];
            return (
              !!mark &&
              (mark.projected || model.landed.has(key)) &&
              // A bar shorter than a dot pitch is drawn solid instead.
              !shortProjected(model, mark, valueLength, geomFill)
            );
          },
          // A mark whose value was just measured loses its texture as the
          // measured mark grows inside it.
          reveal: (i, key) =>
            (model.landed.has(key)
              ? 1 - context.reveal.progress('measured', key)
              : context.dissolve(key)) * dimOf(i),
          // Hued series texture in their own hue; the hovered slot's dots
          // a step on, as its bars are.
          color: (i) => {
            const mark = model.marks[i];
            const lifted =
              !!mark &&
              lift.current.slot === mark.slot &&
              lift.current.amount > 0;
            // A bar with a status or a category's hue textures in it too.
            const own =
              !!mark &&
              (!!asStatus(mark.point.kind) ||
                (model.category && model.categorical));
            if (!lifted && !hued && !own) {
              return undefined;
            }
            const ink = mark
              ? projectedInk(model, mark, context.skin, context.theme)
              : roleColor(context.skin, CHART_DESIGN.color.projected);
            return fillChannels(
              lifted
                ? liftedColor(ink, context.skin.layer, lift.current.amount)
                : ink
            );
          },
        });
        // Projected bars dissolve in from the baseline out.
        return ranges
          ? shapes
          : withRevealFront(shapes, horizontal ? 'left' : 'bottom');
      },
    }),
    [model, ranges, dimOf, horizontal, hued, valueLength, geomFill, lift]
  );

  // One front across the measured and the projected bars; with several
  // series, each starts a stagger after the one before.
  const layers = model.layout === 'single' ? 1 : model.series.length;
  const timing = useCallback(
    (level: MotionLevel) => barTiming(level, layers),
    [layers]
  );
  // The family's hover layer, here so the plot can read it: the keyboard
  // cursor, or a tap's pin, holds the pointer's dot lens off, and the lift
  // and the pip carry the hover.
  const hover = useChartHover({ plot: root });
  // The hover layer's glide clock, which the column's band moves on too.
  const glideClock = useRef<ChartGlideClock | null>(null);
  const [cursorOn, setCursorOn] = useState(false);
  const plot = usePlot({
    register: registerBarChartPlot,
    data: model,
    marks: plotMarks,
    option,
    fill,
    timing,
    front: 'whole',
    lensOff: cursorOn || hover.pinned,
  });
  const { chart, reveal } = plot;
  // Bars that are grays alone: no hue, no status, a v12 theme. They dim
  // further under the legend's focus, and with several series the hover's
  // color step is off them: the column's wash marks the slot.
  const gray = !plot.classic && !hued && !hasStatus(model.series);
  const lifts = !gray || model.series.length < 2;
  const level = useChartMotionLevel(root);

  // The rule's and the reference's labels come in with the rule: on its
  // clock at the full level, a fade on the reduced clock, at once at none.
  const labels = useRef<HTMLDivElement>(null);
  const playLabels = useCallback(() => {
    const el = labels.current;
    if (!el || typeof el.animate !== 'function' || level === 'none') {
      return;
    }
    const { fade } = resolveChartMotion(level);
    const rule = reveal.ruleEnter();
    const timing =
      level === 'full'
        ? {
            duration: rule.duration,
            delay: rule.delay,
            easing: chartCurve(CHART_DESIGN.motion.nowRule.easing).css,
          }
        : { duration: fade.durationMs, delay: 0, easing: fade.css };
    el.querySelectorAll('[data-reveal]').forEach((label) =>
      label.animate([{ opacity: 0 }, { opacity: 1 }], {
        ...timing,
        fill: 'backwards',
      })
    );
  }, [level, reveal]);
  useEffect(() => {
    if (chart) {
      playLabels();
    }
    // Once per chart: the entrance plays once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chart]);
  // On a data change the labels travel with the marks.
  useLabelTravel(labels, model, level, () => reveal.travel());
  const replay = useCallback(() => {
    plot.replay();
    playLabels();
  }, [plot, playLabels]);
  useImperativeHandle(ref, () => ({ replay }), [replay]);

  // The legend's focus dims the other series' marks: on each of its frames,
  // and after every option, while a focus holds or eases out.
  const dimmed = useRef(false);
  const paintDim = useCallback(() => {
    if (!legend || (!legend.focus && !legend.busy() && !dimmed.current)) {
      return;
    }
    dimmed.current = !!legend.focus || legend.busy();
    grayLevel.current = root.current
      ? parseFloat(
          getComputedStyle(root.current).getPropertyValue(
            '--cds-chart-gray-dim'
          )
        )
      : NaN;
    dimSeriesItems(chart, SERIES.bars, dimOf);
  }, [legend, chart, dimOf]);
  useLayoutEffect(paintDim);
  useLayoutEffect(() => onLegendFrame?.(paintDim), [onLegendFrame, paintDim]);

  // The plot's width, for the layers laid over it.
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) {
      return;
    }
    // The observer reports once on observe, and a plot that did not resize
    // must not render again.
    const measure = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      setSize((was) =>
        was.width === w && was.height === h ? was : { width: w, height: h }
      );
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const axis = slotAxis(model, width, height, frame);
  const slots = barSlots(model, axis.length, geomFill);
  /** A slot's span as shares of the plot: across it, or down it for rows. */
  const slotSpan = (i: number) => {
    if (!horizontal) {
      return slotShare(slots, i, width);
    }
    const start = axis.start + slots.offset + i * slots.span;
    return height > 0
      ? { start: start / height, end: (start + slots.span) / height }
      : { start: i / slots.count, end: (i + 1) / slots.count };
  };
  /** A value's place across a horizontal plot, px. */
  const valueX = across(model, width, frame.left, frame.right);
  const inner = Math.max(0, height - PLOT_INSET.top - PLOT_INSET.bottom);

  // The slot the pointer or the cursor is on, as the plot's hover layer
  // shows it. The tooltip points at the slot's far end.
  const targetAt = (slot: number): ChartHoverTarget | null => {
    const tip = tooltip(slot);
    const at = marksAt(model, slot);
    if (!tip || !at.length || width <= 0) {
      return null;
    }
    const top = Math.max(...at.map((m) => m.hi));
    const { start, end } = slotSpan(slot);
    // A row is pointed at the end its value is at; with none drawn, at the end
    // of its value's sign.
    const row = totals[slot];
    const atLeft = rowPlaces.length
      ? rowPlaces[slot]?.right !== undefined
      : (row?.value ?? 0) < 0;
    const anchor = horizontal
      ? {
          x: valueX(atLeft && row ? row.lo : top),
          y: ((start + end) / 2) * height,
        }
      : {
          x: ((start + end) / 2) * width,
          y: PLOT_INSET.top + (1 - valueShare(model, top)) * inner,
        };
    // A pip on the far end of each value: the bar's own color, a ring where
    // it is projected.
    const ctx = context.current;
    const slotPips =
      pips && ctx
        ? hoverPips(model, slot, {
            horizontal,
            width,
            height,
            frame,
            fill: geomFill,
            color: (m) =>
              m.projected
                ? projectedInk(model, m, ctx.skin, ctx.theme)
                : measuredColor(model, kind, ctx.skin, ctx.theme, m.series, m),
          })
        : undefined;
    return { id: `slot:${model.slots[slot]}`, anchor, ...tip, pips: slotPips };
  };
  const latestTarget = useRef(targetAt);
  latestTarget.current = targetAt;
  const onColumn = useCallback(
    (slot: number | null, source: ChartHoverSource) => {
      if (source === 'keyboard') {
        setCursorOn(slot != null);
      }
      hover.show(slot == null ? null : latestTarget.current(slot), source);
    },
    [hover]
  );
  const shownSlot = hover.target
    ? model.slots.findIndex((x) => `slot:${x}` === hover.target?.id)
    : -1;
  // New data or a new size: the slot in hover says and points anew, or,
  // gone from the data, lets go, a pinned tooltip too.
  useLayoutEffect(() => {
    const next = shownSlot >= 0 ? latestTarget.current(shownSlot) : null;
    if (next) {
      hover.update(next);
    } else if (hover.target) {
      hover.clear();
    }
    // Only when the model, the size or the colors change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, width, height, tooltip]);
  // The slot's bars step toward their hover color with the band, but not
  // several gray series'.
  useLift({
    chart,
    series: SERIES.bars,
    model,
    level,
    slot: lifts && shownSlot >= 0 ? shownSlot : null,
    state: lift,
    colors: (mark) => {
      const ctx = context.current;
      if (!ctx) {
        return null;
      }
      const { measured, ink, fill } = markColors(
        model,
        mark,
        kind,
        ctx.skin,
        ctx.theme,
        fillOf(model, ctx.theme),
        valueLength
      );
      return { measured, ink, fill };
    },
    surface: () => context.current?.skin.layer ?? '',
  });
  const { onCursorMove } = useMarkHover({
    chart,
    series: SERIES.hover,
    band,
    axis: horizontal ? 'y' : 'x',
    columnAt: slotSpan,
    level,
    clock: glideClock,
    shown: shownSlot >= 0 ? shownSlot : null,
    onColumn,
  });

  const rule = width > 0 && !horizontal ? ruleX(model, width, geomFill) : null;
  const reference = model.reference;
  // The reference's label, clear of the rule's label, the status shapes and
  // bars where its line has room. The labels' widths are read off the page
  // once they are drawn.
  const limitRef = useRef<HTMLSpanElement>(null);
  const nowRef = useRef<HTMLSpanElement>(null);
  const [limitWidth, setLimitWidth] = useState(0);
  const [nowWidth, setNowWidth] = useState(0);
  const ruled = rule != null;
  useLayoutEffect(() => {
    setLimitWidth(limitRef.current?.offsetWidth ?? 0);
    // Only a reference's label needs the rule's.
    setNowWidth((limitRef.current && nowRef.current?.offsetWidth) || 0);
  }, [reference?.label, words.now, ruled, width, inner]);
  const limit =
    reference && inner > 0 && !horizontal
      ? clearLabel(
          rule != null ? rule - RULE_LABEL_GAP : width,
          PLOT_INSET.top + (1 - valueShare(model, reference.value)) * inner,
          limitWidth || (reference.label?.length ?? 0) * charPx,
          CHART_DESIGN.type.sm.captionLine,
          {
            width,
            floor: PLOT_INSET.top + inner,
            classic: plot.classic,
            // From the rule, so the two labels never read as one.
            now:
              rule != null
                ? {
                    x: rule,
                    y: 0,
                    width:
                      RULE_LABEL_GAP + (nowWidth || words.now.length * charPx),
                    height: CHART_DESIGN.type.sm.captionLine,
                  }
                : undefined,
          },
          statusBoxes(model, width, geomFill, inner, kind),
          barBoxes(model, width, geomFill, inner)
        )
      : null;

  const series = useMemo(
    () => model.series.map((s) => ({ id: s.id, label: nameOf(s, words) })),
    [model.series, words]
  );
  // The caller's name keeps the statuses: color is never the only signal.
  const said = label
    ? statusSentences(model, format, words, categories, kind)
    : [];
  const summary = said.length
    ? [`${label!.replace(/\.$/, '')}.`, ...said].join(' ')
    : label ||
      plotSummary(model, format, words, categories, kind) ||
      words.empty;

  return (
    <div
      ref={root}
      className={cx('cds-bar-chart__plot', className)}
      dir="ltr"
      data-orientation={model.orientation}
      data-gray={gray ? '' : undefined}>
      <span
        ref={band}
        className="cds-chart-hover__band cds-bar-chart__band"
        aria-hidden="true"
        style={horizontal ? undefined : { insetBlockEnd: PLOT_INSET.bottom }}
      />
      <div
        ref={plot.ref}
        className="cds-bar-chart__canvas"
        role="img"
        aria-label={summary}
        data-fill={plot.fillTier}
      />
      <div
        ref={labels}
        className="cds-bar-chart__labels"
        aria-hidden="true"
        style={{ letterSpacing: `${CHART_DESIGN.tracking.caption}em` }}>
        {rule != null ? (
          <span
            ref={nowRef}
            className="cds-bar-chart__label cds-bar-chart__label--rule"
            data-label="rule"
            data-reveal=""
            style={{ left: rule + RULE_LABEL_GAP }}>
            {words.now}
          </span>
        ) : null}
        {reference && limit ? (
          <span
            ref={limitRef}
            className={cx(
              'cds-bar-chart__label cds-bar-chart__label--reference',
              limit.backed && 'cds-bar-chart__label--backed'
            )}
            data-label="reference"
            data-line={limit.line}
            data-reveal=""
            style={{
              ...(limit.end == null
                ? { left: 0 }
                : { right: width - limit.end }),
              top: limit.top,
            }}>
            {reference.label}
          </span>
        ) : null}
        {horizontal && width > 0
          ? model.slots.map((x, i) => {
              const middle = axis.start + slots.offset + (i + 0.5) * slots.span;
              return (
                <span key={`row:${x}`}>
                  <span
                    className="cds-bar-chart__label cds-bar-chart__label--row"
                    data-label={`row:${x}`}
                    style={{
                      top: middle,
                      maxWidth: Math.max(0, column - LABEL_GAP),
                    }}>
                    {slotLabel(model, i, format, categories)}
                  </span>
                  {rowPlaces[i] ? (
                    <span
                      className="cds-bar-chart__label cds-bar-chart__label--value"
                      // A change of sign is a new label, and one that changes
                      // side fades in at its place: neither crosses the bar.
                      data-label={`value:${x}${totals[i].value < 0 ? ':below' : ''}`}
                      data-side={
                        rowPlaces[i].right !== undefined ? 'left' : 'right'
                      }
                      data-reveal=""
                      style={{ top: middle, ...rowPlaces[i] }}>
                      {valueText(totals[i].value, format)}
                    </span>
                  ) : null}
                </span>
              );
            })
          : null}
        {width > 0 && !horizontal
          ? printedSlots(model, width, geomFill, format, categories).map(
              (slot) => {
                const mark = model.marks.find((m) => m.slot === slot);
                const place = markPlace(model, width, geomFill, {
                  slot,
                  shape: mark?.shape ?? 'bar',
                });
                // The last label ends where its mark ends.
                const last = slot === model.slots.length - 1 && slot > 0;
                return (
                  <span
                    key={model.slots[slot]}
                    className="cds-bar-chart__label cds-bar-chart__label--x"
                    data-label={`x:${model.slots[slot]}`}
                    data-end={last ? '' : undefined}
                    style={{
                      left: last ? place.left + place.width : place.left,
                    }}>
                    {slotLabel(model, slot, format, categories)}
                  </span>
                );
              }
            )
          : null}
      </div>
      <ChartHoverLayer hover={hover} glide clock={glideClock} pips="still" />
      <MarkCursor
        label={summary}
        columns={model.slots.length}
        series={series}
        describe={({ index, seriesId }) =>
          describePosition(
            model,
            index,
            seriesId,
            format,
            words,
            categories,
            kind
          )
        }
        onMove={onCursorMove}
        legend={legend}
        // Rows: each option spans the plot; the band marks the row.
        columnAt={
          horizontal ? () => FULL_SPAN : (i) => slotShare(slots, i, width)
        }
      />
    </div>
  );
});

/** The rule's label sits this far after the rule, px; the reference's this far before it. */
const RULE_LABEL_GAP = 6;
/** A horizontal plot's category column at most, as a share of its width. */
const LABEL_MAX = 0.35;
/** The space after a category and before the bars, and around a value, px. */
const LABEL_GAP = 8;
/** A value sits this far past its bar's end, px. */
const VALUE_GAP = 8;
/** The share of a plot the bars keep at least, where rows go below zero. */
const BARS_MIN = 0.35;
/** A category column cut short still has this much, px. */
const COLUMN_MIN = 56;
/** Letters much wider than the caption's character, and by how much of it. */
const WIDE = /[MWmw%@]/g;
const WIDE_MORE = 0.6;
const FULL_SPAN = { start: 0, end: 1 };

/**
 * The room a horizontal plot with rows below zero gives each end, a row below
 * zero saying its value at the left one. The categories' column is cut short
 * first; then the longest values give up their room, until the bars keep
 * their share.
 *
 * @param width The plot's width, px.
 * @param wanted The category column the names ask for, px.
 * @param left The widths of the values said at the left end, px.
 * @param right The widths of those said at the right end, px.
 * @returns The category column, and the room at each end.
 */
function fitRows(
  width: number,
  wanted: number,
  left: number[],
  right: number[]
): RowRooms {
  const least = Math.min(wanted, COLUMN_MIN);
  const share = width * (1 - BARS_MIN);
  // Longest last.
  const below = [...left].sort((a, b) => a - b);
  const above = [...right].sort((a, b) => a - b);
  const room = (side: number[]) =>
    side.length ? side[side.length - 1] + LABEL_GAP : 0;
  const end = () => room(above) || LABEL_GAP;
  while (
    (below.length || above.length) &&
    least + room(below) + end() > share
  ) {
    (room(below) >= room(above) ? below : above).pop();
  }
  return {
    column: Math.max(least, Math.min(wanted, share - room(below) - end())),
    below: room(below),
    above: end(),
  };
}

/** A horizontal plot's category column, and the room for values at each end. */
interface RowRooms {
  column: number;
  below: number;
  above: number;
}

/** A row's value's place: from the plot's left edge, or from its right. */
type RowPlace =
  | { left: number; right?: undefined }
  | { right: number; left?: undefined };

/**
 * The rooms with every value past its row's right end, nothing kept for them
 * at the left. The categories are cut no shorter than room for the longest
 * value past the bars would ask; a value that starts inside the axis leaves
 * the bars the rest. Null where the bars would not keep their share.
 *
 * @param width The plot's width, px.
 * @param wanted The category column the names ask for, px.
 * @param values Each value's width, px, and how far along the axis its row's
 *   right end is, 0 to 1.
 * @returns The rooms, or null.
 */
function fitRight(
  width: number,
  wanted: number,
  values: { from: number; text: number }[]
): RowRooms | null {
  const least = Math.min(wanted, COLUMN_MIN);
  const bars = width * BARS_MIN;
  const longest = Math.max(0, ...values.map((v) => v.text));
  const column = Math.max(
    least,
    Math.min(wanted, width - bars - longest - LABEL_GAP)
  );
  const axis = Math.min(
    width - column - LABEL_GAP,
    ...values.map((v) =>
      v.from > 0 ? (width - column - VALUE_GAP - v.text) / v.from : Infinity
    )
  );
  return axis >= bars
    ? { column, below: 0, above: Math.ceil(width - column - axis) }
    : null;
}

/**
 * A value's place across a horizontal plot, px.
 *
 * @param model The model.
 * @param width The plot's width, px.
 * @param left The frame's left inset, px.
 * @param right Its right inset, px.
 * @returns The place of a value.
 */
function across(model: BarModel, width: number, left: number, right: number) {
  return (value: number) =>
    left + valueShare(model, value) * Math.max(0, width - left - right);
}

/**
 * Where each row's value goes: past its bars' right end, or past the left one
 * for a row below zero unless `atRight`. Either way it starts past any status
 * shape set beyond its bar.
 *
 * @param model The model.
 * @param rows The rows.
 * @param width The plot's width, px.
 * @param rooms The rooms.
 * @param atRight Whether every value goes past the right end.
 * @param kind The chart's kind.
 * @returns The places, by slot.
 */
function placeRows(
  model: BarModel,
  rows: RowValue[],
  width: number,
  rooms: RowRooms,
  atRight: boolean,
  kind?: ChartKind
): RowPlace[] {
  const toPx = across(
    model,
    width,
    Math.round(rooms.column + rooms.below),
    Math.round(rooms.above)
  );
  const ends = width > 0 ? statusEnds(model, toPx, kind) : [];
  const starts = width > 0 ? statusEnds(model, toPx, kind, -1) : [];
  return rows.map((row, slot) =>
    row.value < 0 && !atRight
      ? {
          right:
            width -
            Math.min(toPx(row.lo) - VALUE_GAP, starts[slot] ?? Infinity),
        }
      : { left: Math.max(toPx(row.hi) + VALUE_GAP, ends[slot] ?? 0) }
  );
}

/** A horizontal row: what its label says, and how far its bars reach each way. */
interface RowValue {
  value: number;
  lo: number;
  hi: number;
}

/**
 * Each slot's row. A stack says its total, the net one where its signs are
 * mixed; grouped rows say their largest positive total, else their largest
 * negative one. A range says its far end, from the point's own bounds, which
 * a given domain may cut off. A value written as zero is zero, not below it.
 *
 * @param model The model.
 * @param format The format.
 * @returns The rows, by slot.
 */
function rowValues(model: BarModel, format: ChartFormat): RowValue[] {
  const out: RowValue[] = [];
  const totals: Map<number, number>[] = [];
  const bounds: [number, number][] = [];
  for (const m of model.marks) {
    const { low = m.point.y, high = m.point.y } =
      m.shape === 'range' ? m.point : {};
    const [least, most] = bounds[m.slot] ?? [low, high];
    bounds[m.slot] = [Math.min(least, low), Math.max(most, high)];
    const row = (out[m.slot] ??= { value: 0, lo: m.lo, hi: m.hi });
    row.lo = Math.min(row.lo, m.lo);
    row.hi = Math.max(row.hi, m.hi);
    const stack = model.layout === 'grouped' ? m.series : 0;
    const own = (totals[m.slot] ??= new Map());
    own.set(stack, (own.get(stack) ?? 0) + m.value);
  }
  const zero = valueText(0, format);
  out.forEach((row, slot) => {
    if (model.projection === 'range') {
      const [least, most] = bounds[slot];
      row.value = most > 0 || least >= 0 ? most : least;
    } else {
      const sums = [...totals[slot].values()];
      const most = Math.max(...sums);
      row.value = most > 0 ? most : Math.min(...sums);
    }
    if (valueText(row.value, format) === zero) {
      row.value = 0;
    }
  });
  return out;
}

/**
 * Whether new data is a data change: anything the model reads differs.
 *
 * @param a The data shown.
 * @param b The data given.
 * @returns Whether it changed.
 */
function changed(a: BarChartData, b: BarChartData): boolean {
  return (
    a.series !== b.series ||
    a.now !== b.now ||
    a.reference !== b.reference ||
    a.domain !== b.domain ||
    a.ticks !== b.ticks ||
    a.layout !== b.layout ||
    a.otherValue !== b.otherValue ||
    a.orientation !== b.orientation ||
    a.projection !== b.projection ||
    a.target !== b.target ||
    a.categories !== b.categories ||
    a.seriesColors !== b.seriesColors
  );
}
