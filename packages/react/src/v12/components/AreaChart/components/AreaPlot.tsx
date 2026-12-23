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
  type RefObject,
} from 'react';
import {
  CHART_DESIGN,
  LINE_WIDTH,
  MarkCursor,
  chartKeyColor,
  resolveChartMotion,
  type ChartFormat,
  type ChartSkin,
  type ChartTheme,
  type MarkCursorColumn,
  type SeriesLegendState,
} from '@carbon-labs/react-charts';
import {
  ChartHoverLayer,
  ChartHoverRules,
  registerAreaPlot,
  useChartClock,
  useChartHover,
  usePlot,
  type ChartHoverTarget,
  type ChartPipMotion,
  type PlotContext,
  type PlotHandle,
} from '@carbon-labs/react-charts/plot';
import { cx } from '@carbon-labs/react-util';
import {
  createFrameDriver,
  useChartMotionLevel,
  type FrameDriver,
} from '@carbon-labs/v12-motion/charts';
import type { MotionLevel } from '@carbon-labs/v12-motion';
import { dataStep, slotsInView, timeTicks } from './axis';
import { areaTiming, entrancePlan, ruleDraw } from './entrance';
import { useSlotHover, type MarkHoverHandler } from './hover';
import { inLook, plotMarks, valuesAt, type AreaModel } from './model';
import {
  PLOT_PAD,
  SERIES,
  areaOption,
  hoverSpan,
  plotBox,
  plotScale,
} from './option';
import { bucketFor } from './range';
import { fitRegionLabel } from './regionLabel';
import { useLabelTravel } from './shared/labelTravel';
import { dimSeriesItems } from './shared/seriesDim';
import { useSameData } from './shared/stable';
import {
  areaLabels,
  describePosition,
  nameOf,
  plotSummary,
  seriesInk,
  timeText,
  tooltipFor,
  valueText,
} from './text';
import type { AreaChartData } from './types';

/* ============================================================================
 * AreaPlot: the area chart's plot, as its card's child.
 *
 *   marks      each series measured up to now as a line over a wash of its
 *              hue, and projected after it as a dotted line over a solid of
 *              its hue at a low alpha, down to the baseline; where projected
 *              areas overlap the solids show through each other
 *   rule       at now, labeled with `labels.now` above the plot; regions as
 *              quiet bands behind the areas, each labeled above the plot on
 *              that line, from its start
 *   entrance   each series rises behind one front from the left edge
 *              through now into the projection, a stagger apart (the
 *              stagger compresses as series are added, the largest area
 *              first); the projected dots come in a column at a time on the
 *              front; the rule draws as the first front crosses now
 *              (entrance.ts)
 *   data       a data change moves every vertex from where it is; the rule
 *              and its label travel with it
 *   range      the plot shows `view`; a new range redraws at once
 *   hover      the plot's hover layer: a hairline at the slot, a pip on
 *              each shown series' reading there (hollow when projected), and
 *              the tooltip naming the slot and every shown value (hover.ts)
 *   keyboard   one tab stop over the plot (MarkCursor): Left and Right along
 *              the slots, Up and Down between the series
 *   direction  the plot stays left to right in a right-to-left page
 * ========================================================================== */

export interface AreaPlotProps extends Pick<
  AreaChartData,
  'format' | 'labels' | 'fill'
> {
  /** The data as lines: built once by the chart, for the plot and the range selector. */
  model: AreaModel;
  /** The range in view. */
  view: readonly [number, number];
  /** How far in from the plot's left edge the data starts, px (`labelInset`): the value labels fit before it. */
  inset?: number;
  /** The series legend's state: hidden series leave the plot, and the focus dims the rest. */
  legend?: SeriesLegendState;
  /** Hands the owner of the legend the plot's repaint, for the legend's frames. */
  onLegendFrame?: (repaint: () => void) => void;
  /** The theme the plot resolved, and whether it is a v11 one, for the legend's keys. */
  onTheme?: (theme: ChartTheme, classic: boolean) => void;
  /** Where the shared hover layer plugs in. */
  onMarkHover?: MarkHoverHandler;
  /** The plot's accessible name. By default, a summary of the data. */
  label?: string;
  className?: string;
}

const NO_FORMAT: ChartFormat = {};
/** The rule's label sits this far after the rule, px. */
const RULE_LABEL_GAP = 6;
/**
 * How the hover's pips move: they pop in as a run opens, and between readings
 * slide with the hairline and the tooltip, on the glide's one clock and
 * curve, so the hairline stays on them every frame. Still pips jumped ahead
 * of the gliding hairline and it trailed them.
 */
const PIP_MOTION: ChartPipMotion = 'slide';
/** A value label sits this far above its gridline, px. */
const VALUE_LABEL_GAP = 2;
/** A region's label ends this far before the rule's label, px. */
const REGION_LABEL_GAP = 4;

/**
 * An element's size, kept as state, for the layers laid over the plot.
 *
 * @param ref The element.
 * @returns Its width and height, px.
 */
function useElementSize(ref: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    const measure = () =>
      setSize((was) =>
        was.width === el.clientWidth && was.height === el.clientHeight
          ? was
          : { width: el.clientWidth, height: el.clientHeight }
      );
    measure();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

/** An area chart's plot. */
export const AreaPlot = forwardRef<PlotHandle, AreaPlotProps>(function AreaPlot(
  {
    model,
    format = NO_FORMAT,
    labels,
    view,
    inset = 0,
    fill,
    legend,
    onLegendFrame,
    onTheme,
    onMarkHover,
    label,
    className,
  },
  ref
) {
  const words = useMemo(() => areaLabels(labels), [labels]);
  const drawn = model.lines.length;
  const plan = useMemo(() => entrancePlan(drawn), [drawn]);
  const timing = useCallback(
    (level: MotionLevel) => areaTiming(level, drawn),
    [drawn]
  );

  const root = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const nowLabel = useRef<HTMLSpanElement>(null);
  const regionProbe = useRef<HTMLSpanElement>(null);
  const { width, height } = useElementSize(root);
  const level = useChartMotionLevel(root);
  const range = useSameData([view[0], view[1]] as const);
  // The zoom level: the finest bucket that keeps its width at this range.
  const bucket = bucketFor(
    dataStep(model),
    range[1] - range[0],
    plotBox(width, height, inset).w
  );
  const hoverSlots = useMemo(
    () => slotsInView(model, range, width > 0 ? bucket : undefined),
    [model, range, bucket, width]
  );

  // The plot's context, for the entrance's frames; the theme goes up, for
  // the legend's keys.
  const context = useRef<PlotContext | null>(null);
  const seen = useRef<ChartSkin | null>(null);
  const latestOnTheme = useRef(onTheme);
  latestOnTheme.current = onTheme;
  // A new range redraws at once; a data change travels.
  const drawnView = useRef(range);
  const option = useCallback(
    (m: AreaModel, ctx: PlotContext) => {
      context.current = ctx;
      if (seen.current !== ctx.skin) {
        seen.current = ctx.skin;
        latestOnTheme.current?.(ctx.theme, !!ctx.skin.classic);
      }
      const instant = drawnView.current !== range;
      drawnView.current = range;
      return areaOption(inLook(m, ctx.skin.classic), ctx, {
        view: range,
        plan,
        hoverSlots,
        instant,
        inset,
        fill,
      });
    },
    [range, plan, hoverSlots, inset, fill]
  );

  const plot = usePlot({
    register: registerAreaPlot,
    data: model,
    marks: plotMarks,
    option,
    timing,
  });
  const { chart, reveal } = plot;

  // The entrance: the option on every frame while the reveal runs, each
  // series risen to where its front has brought it; then once more at
  // rest. The rule's label follows the rule's draw.
  const live = useRef({ model, range, hoverSlots, inset, fill });
  live.current = { model, range, hoverSlots, inset, fill };
  const driver = useRef<FrameDriver | null>(null);
  const runEntrance = useCallback(() => {
    driver.current?.stop();
    driver.current = null;
    const label = nowLabel.current;
    if (!chart || chart.isDisposed() || reveal.level !== 'full') {
      if (label) {
        label.style.opacity = '';
      }
      return;
    }
    const draw = () => {
      const ctx = context.current;
      if (!ctx || chart.isDisposed()) {
        return;
      }
      const { model: m, range: v, hoverSlots: h } = live.current;
      chart.setOption({
        ...areaOption(inLook(m, ctx.skin.classic), ctx, {
          view: v,
          plan,
          hoverSlots: h,
          instant: true,
          inset: live.current.inset,
          fill: live.current.fill,
        }),
        animation: false,
      });
      const el = nowLabel.current;
      if (el) {
        const s = plotScale(
          m,
          v,
          chart.getWidth(),
          chart.getHeight(),
          live.current.inset
        );
        const t = reveal.t;
        el.style.opacity = Number.isFinite(t)
          ? String(ruleDraw(plan, s.box, t, s.xNow))
          : '';
      }
    };
    const frames = createFrameDriver(chart, () => {
      draw();
      if (!Number.isFinite(reveal.t)) {
        frames.stop();
      }
    });
    driver.current = frames;
    draw();
    frames.start();
  }, [chart, reveal, plan]);
  useEffect(
    () => () => {
      driver.current?.stop();
      driver.current = null;
    },
    []
  );

  // Off the full level the labels come in with the plot: a fade on the
  // reduced clock, at once at none.
  const playLabels = useCallback(() => {
    const el = labelsRef.current;
    const ms = reveal.timing.fade.durationMs;
    if (
      el &&
      reveal.level === 'reduced' &&
      ms > 0 &&
      typeof el.animate === 'function'
    ) {
      el.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: ms,
        easing: resolveChartMotion('reduced').fade.css,
      });
    }
  }, [reveal]);

  // The entrance plays when the plot first draws: start its frames then.
  const plays = useRef(0);
  useLayoutEffect(() => {
    if (reveal.plays !== plays.current) {
      plays.current = reveal.plays;
      runEntrance();
      playLabels();
    }
  });
  const replay = useCallback(() => {
    plot.replay();
    plays.current = reveal.plays;
    runEntrance();
    playLabels();
  }, [plot, reveal, runEntrance, playLabels]);
  useImperativeHandle(ref, () => ({ replay }), [replay]);

  // On a data change the labels travel with the marks.
  useLabelTravel(labelsRef, model, level, () => reveal.travel());

  // The card's headline rolls on the same clock: a data change is one event.
  // Given in the commit that draws the change, after the plot has set its
  // clock, for the card to read before it paints.
  const giveClock = useChartClock();
  const clocked = useRef(model);
  useLayoutEffect(() => {
    if (clocked.current === model) {
      return;
    }
    clocked.current = model;
    const { duration } = reveal.travel();
    giveClock(duration > 0 ? duration : undefined);
  });

  // The legend's focus dims the other series and adds weight to the
  // focused line: on each of its frames, and after every option.
  const dimmed = useRef(false);
  const paintFocus = useCallback(() => {
    if (!legend || (!legend.focus && !legend.busy() && !dimmed.current)) {
      return;
    }
    dimmed.current = !!legend.focus || legend.busy();
    const idOf = (i: number) => model.lines[i]?.id ?? '';
    dimSeriesItems(chart, SERIES.washes, (i) => legend.dim(idOf(i)));
    dimSeriesItems(
      chart,
      SERIES.projected,
      (i) => legend.dim(idOf(i)),
      (i) => LINE_WIDTH + legend.weight(idOf(i))
    );
    dimSeriesItems(
      chart,
      SERIES.lines,
      (i) => legend.dim(idOf(i)),
      (i) => LINE_WIDTH + legend.weight(idOf(i))
    );
  }, [legend, chart, model]);
  useLayoutEffect(paintFocus);
  useLayoutEffect(
    () => onLegendFrame?.(paintFocus),
    [onLegendFrame, paintFocus]
  );

  const s = plotScale(model, range, width, height, inset);

  // The plot's hover layer, from the slot the pointer or the cursor is on;
  // the stories' seam hears of it too.
  const hover = useChartHover({ plot: root });
  const targetAt = (slot: number): ChartHoverTarget | null => {
    const x = hoverSlots[slot];
    const theme = context.current?.theme ?? 'light';
    const skin = context.current?.skin;
    const drawnAs = inLook(model, skin?.classic);
    if (x == null || width <= 0 || height <= 0) {
      return null;
    }
    const at = s.x(x);
    const projected = x > model.now;
    const count = model.series.length;
    const pips = valuesAt(model, x).map(({ line, value }) => ({
      x: at,
      y: s.y(value),
      color: seriesInk(
        theme,
        count,
        line.index,
        !!line.grouped,
        drawnAs.category
      ).line,
      projected,
    }));
    const top = Math.min(...pips.map((p) => p.y), s.baseY);
    return {
      id: `slot:${x}`,
      anchor: { x: at, y: top },
      rules: [{ x: at, top: s.box.y, bottom: s.box.y + s.box.h }],
      pips,
      ...tooltipFor(
        drawnAs,
        x,
        format,
        words,
        theme,
        skin && ((color) => chartKeyColor(theme, skin, color))
      ),
    };
  };
  const latestTarget = useRef(targetAt);
  latestTarget.current = targetAt;
  const seam = useRef(onMarkHover);
  seam.current = onMarkHover;
  const onSlot = useCallback<MarkHoverHandler>(
    (mark, source) => {
      hover.show(mark ? latestTarget.current(mark.slot) : null, source);
      seam.current?.(mark, source);
    },
    [hover]
  );
  const { onCursorMove } = useSlotHover({
    chart,
    series: SERIES.hover,
    onMarkHover: onSlot,
  });
  // New data, a new range or a new size: the slot in hover says and points
  // anew, or goes when it left the view, a pinned tooltip too.
  const shownSlot = hover.target
    ? hoverSlots.findIndex((x) => `slot:${x}` === hover.target?.id)
    : -1;
  useLayoutEffect(() => {
    const next = shownSlot >= 0 ? latestTarget.current(shownSlot) : null;
    if (next) {
      hover.update(next);
    } else if (hover.target) {
      hover.clear();
    }
    // Only when what the target reads changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, hoverSlots, width, height]);
  const right = s.box.x + s.box.w;
  const sized = width > 0 && height > 0;
  const columnAt = useCallback(
    (i: number): MarkCursorColumn => {
      const span = width > 0 ? hoverSpan(hoverSlots, i, s) : null;
      return span
        ? { start: span.start / width, end: span.end / width }
        : {
            start: i / Math.max(1, hoverSlots.length),
            end: (i + 1) / Math.max(1, hoverSlots.length),
          };
    },
    // The scale is read through the size and the range.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hoverSlots, width, height, range, model]
  );
  const cursorSeries = useMemo(
    () => model.lines.map((l) => ({ id: l.id, label: nameOf(l, words) })),
    [model.lines, words]
  );
  const summary = label || plotSummary(model, format, words) || words.empty;
  const showsRule =
    sized && model.projects && s.xNow >= s.box.x && s.xNow <= right;

  // Each region's label is written above the plot, on the rule's line, from
  // its band's start. Its room is what that line leaves: to the plot's right
  // edge, and short of the rule's label when that sits to its right. Both are
  // measured as the plot writes them, on a probe with the label's own style.
  const nowAt = showsRule ? s.xNow + RULE_LABEL_GAP : null;
  const bands = sized
    ? model.regions.flatMap((r) => {
        const a = Math.max(s.box.x, s.x(r.from));
        // A band out of the range in view has no label.
        return Math.min(right, s.x(r.to)) > a
          ? [{ r, a, id: `${r.from}:${r.to}` }]
          : [];
      })
    : [];
  const fitKey = [
    Math.round(right * 4),
    nowAt == null ? '-' : `${Math.round(nowAt * 4)}:${words.now}`,
    ...bands.map(({ r, id, a }) => `${id}:${r.label}:${Math.round(a * 4)}`),
  ].join('|');
  const [fits, setFits] = useState<ReadonlyMap<string, string | null>>(
    () => new Map()
  );
  useLayoutEffect(() => {
    const probe = regionProbe.current;
    if (!probe) {
      return;
    }
    const measure = () => {
      const width = (text: string) => {
        probe.textContent = text;
        return probe.getBoundingClientRect().width;
      };
      const nowEnd = nowAt == null ? 0 : nowAt + width(words.now);
      // The rule's label wins a place both need.
      const roomAt = (a: number) =>
        nowAt == null
          ? right - a
          : a < nowAt
            ? nowAt - a - REGION_LABEL_GAP
            : a >= nowEnd + REGION_LABEL_GAP
              ? right - a
              : 0;
      const next = new Map(
        bands.map(({ r, id, a }) => {
          const room = roomAt(a);
          return [id, room > 0 ? fitRegionLabel(r.label, room, width) : null];
        })
      );
      probe.textContent = '';
      setFits((was) =>
        was.size === next.size && [...next].every(([k, v]) => was.get(k) === v)
          ? was
          : next
      );
    };
    measure();
    // The label's font may land after the first measure.
    let live = true;
    document.fonts?.ready.then(() => live && measure());
    return () => {
      live = false;
    };
    // `bands`, `nowAt` and `right` are read through the key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);

  return (
    <div ref={root} className={cx('cds-area-chart__plot', className)} dir="ltr">
      <ChartHoverRules hover={hover} />
      <div
        ref={plot.ref}
        className="cds-area-chart__canvas"
        role="img"
        aria-label={summary}
        data-fill={plot.fillTier}
      />
      <div
        ref={labelsRef}
        className="cds-area-chart__labels"
        aria-hidden="true"
        style={{ letterSpacing: `${CHART_DESIGN.tracking.caption}em` }}>
        {sized
          ? model.ticks.map((v) => (
              <span
                key={`y:${v}`}
                data-label={`y:${v}`}
                className="cds-area-chart__label cds-area-chart__label--y"
                style={{ left: PLOT_PAD.left, top: s.y(v) - VALUE_LABEL_GAP }}>
                {valueText(v, format)}
              </span>
            ))
          : null}
        {sized
          ? timeTicks(
              model,
              range,
              s.box,
              Math.max(bucket, dataStep(model) / 2)
            ).map((t) => (
              <span
                key={`x:${t}`}
                data-label={`x:${t}`}
                className="cds-area-chart__label cds-area-chart__label--x"
                style={{ left: s.x(t), top: s.box.y + s.box.h + 5 }}>
                {timeText(t, format)}
              </span>
            ))
          : null}
        {sized
          ? bands.map(({ id, a }) => {
              const text = fits.get(id);
              return text ? (
                <span
                  key={`region:${id}`}
                  data-label-still=""
                  className="cds-area-chart__label cds-area-chart__label--region"
                  style={{ left: a, top: s.box.y - 3 }}>
                  {text}
                </span>
              ) : null;
            })
          : null}
        <span
          ref={regionProbe}
          className="cds-area-chart__label cds-area-chart__label--probe"
          aria-hidden="true"
        />
        {showsRule ? (
          <span
            ref={nowLabel}
            className="cds-area-chart__label cds-area-chart__label--now"
            data-label="now"
            style={{ left: s.xNow + RULE_LABEL_GAP, top: s.box.y - 3 }}>
            {words.now}
          </span>
        ) : null}
      </div>
      <ChartHoverLayer hover={hover} rules={false} glide pips={PIP_MOTION} />
      <MarkCursor
        label={summary}
        columns={hoverSlots.length}
        series={cursorSeries}
        describe={({ index, seriesId }) =>
          describePosition(
            model,
            hoverSlots[index] ?? model.now,
            seriesId,
            format,
            words
          )
        }
        onMove={onCursorMove}
        legend={legend}
        columnAt={columnAt}
      />
    </div>
  );
});
