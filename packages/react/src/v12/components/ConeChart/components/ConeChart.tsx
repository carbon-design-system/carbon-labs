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
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
} from 'react';
import {
  MarkCursor,
  chartKindColor,
  type ChartFormat,
  type ChartState,
  type MarkCursorColumn,
  type MarkCursorPosition,
} from '@carbon-labs/react-charts';
import {
  ChartHoverLayer,
  registerConePlot,
  useChartHover,
  usePlot,
  type ChartHoverPip,
  type ChartHoverRule,
  type ChartHoverTarget,
  type PlotChart,
  type PlotContext,
} from '@carbon-labs/react-charts/plot';
import { cx } from '@carbon-labs/react-util';
import {
  createFrameDriver,
  type FrameDriver,
} from '@carbon-labs/v12-motion/charts';
import { useChartMotionLevel } from '@carbon-labs/v12-motion/charts';
import { driveMultiples, liveGroup, type Chain } from './draw';
import {
  CONE_GRID,
  labelPlace,
  panelBox,
  panelScale,
  panelShare,
} from './geometry';
import {
  markPoint,
  useConeHover,
  type ConeMark,
  type HoverAt,
  type MarkHoverHandler,
} from './hover';
import {
  DEFAULT_WORDS,
  buildModel,
  describeAt,
  newLineMemory,
  summaryOf,
  type ConeModel,
  type ConeMultiple,
  type ConeWords,
} from './model';
import { coneOption, coneTiming, marksOf, seriesId } from './option';
import { useLabelTravel } from './shared/labelTravel';
import { useSameData } from './shared/stable';
import { coneTip, regionInks } from './tooltip';
import './cone-chart.scss';

/** Each status's mark after a multiple's name: a shape of its own. */
const STATUS_GLYPH = { danger: '!', warning: '\u25b2', success: '\u2713' };

/* ============================================================================
 * ConeChart: small multiples, each a measured line and the range it is
 * projected to. It is a ChartCard's plot: the card gives it its size and its
 * states.
 *
 *   marks     per multiple: its label, a zero baseline, the measured line,
 *             a dotted rule at the last reading (now), and from that
 *             reading to the horizon the range as a cone: a solid under two
 *             dotted edges. Three multiples across
 *   entrance  once, each multiple on one eased timeline a beat after the one
 *             before: the line draws to the rule, then the cone opens and
 *             the rule draws down
 *   data      new `multiples` are a data change: the window slides, the
 *             readings and the cones travel to where it puts them
 *   hover     the plot's hover layer: one hairline at the time across every
 *             multiple, a pip on each multiple's reading, and the tooltip of
 *             the multiple under the pointer at the reading
 *             nearest it, or at a time in its range; the shared hover layer
 *             plugs in at `onMarkHover` (./hover)
 *   keyboard  a roving cursor: Left and Right along a multiple's readings and
 *             on to its horizon, Up and Down between multiples: the one
 *             under it, then on to the next column
 *   a11y      the plot is an image named by `label` and described by a
 *             summary of every multiple; the cursor is a list box with one
 *             option for each position, read as its reading. A multiple
 *             that needs attention (`kind` danger) says so in its option
 *             names, its tooltip and the summary, and its label carries a
 *             circled mark, so it isn't color alone
 *   reduced   nothing moves: the plot fades in place; `none` lands at once
 *   direction the plot and its labels stay left to right
 * ========================================================================== */

export interface ConeChartProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  'children' | 'aria-label' | 'role'
> {
  /** One small multiple each, three across. */
  multiples: readonly ConeMultiple[];
  /**
   * The last measured time, in the points' unit. The range opens from the
   * last reading at or before it. Every point counts when it is left out.
   */
  now?: number;
  /** The lowest and highest value, shared by every multiple. Fitted to the data by default. */
  domain?: readonly [number, number];
  /** How values and times are written in the tooltip, and in which locale. */
  format?: ChartFormat;
  /**
   * What the plot shows: `ready` draws the data. Any other state draws
   * nothing; a card shows it in its own words.
   */
  state?: ChartState;
  /** The plot's accessible name: say what the data shows. */
  label: string;
  /**
   * The words the chart says that aren't data, for a locale to translate:
   * what a multiple that needs attention is called, and the words for a
   * reading and for the range.
   */
  labels?: Partial<ConeWords>;
}

/** What a ref to a cone chart gives. */
export interface ConeChartHandle {
  /** Plays the entrance again. */
  replay(): void;
}

/** What the state says to assistive technology when there is nothing to draw. */
const MESSAGE: Record<Exclude<ChartState, 'ready'>, string> = {
  loading: 'Loading',
  empty: 'No data to show',
  error: 'The data couldn’t be loaded',
};

interface PlotProps {
  model: ConeModel;
  label: string;
  className?: string;
  rest: HTMLAttributes<HTMLDivElement>;
}

/** The drawn chart: the plot, its labels and its keyboard cursor. */
const ConePlot = forwardRef<ConeChartHandle, PlotProps>(function ConePlot(
  { model, label, className, rest },
  ref
) {
  const labels = useRef<HTMLDivElement>(null);
  const summaryId = useId();
  const labelEls = useRef(new Map<string, HTMLElement>());
  const shared = useMemo(
    () => ({
      chains: new Map<string, Chain>(),
      hovered: { current: null as HoverAt | null },
      memory: newLineMemory(),
      chart: { current: null as PlotChart | null },
    }),
    []
  );

  const marks = useCallback((data: ConeModel) => marksOf(data), []);
  const theme = useRef<PlotContext['theme']>('light');
  const classic = useRef(false);
  const option = useCallback(
    (data: ConeModel, ctx: PlotContext) => {
      theme.current = ctx.theme;
      classic.current = !!ctx.skin.classic;
      return coneOption(data, ctx, shared);
    },
    [shared]
  );
  const plot = usePlot({
    register: registerConePlot,
    data: model,
    marks,
    option,
    timing: coneTiming,
  });
  const { reveal, chart } = plot;
  // A data change takes the readings that left off the drawn lines first.
  shared.chart.current = chart;
  const level = useChartMotionLevel(plot.ref);
  useLabelTravel(labels, model, level, reveal.travel);

  // The plot's hover layer: the rule, the pips and the tooltip at the time
  // the pointer or the cursor is on (see ./hover).
  const layer = useChartHover({
    plot: plot.ref,
    onDismiss: () => hover.show(null, 'pointer'),
  });
  const latest = useRef({ model, chart });
  latest.current = { model, chart };
  const onMarkHover = useCallback<MarkHoverHandler>(
    (mark, source) => {
      const { model: m, chart: c } = latest.current;
      layer.show(
        mark && c && !c.isDisposed()
          ? coneTarget(
              m,
              mark,
              c.getWidth(),
              c.getHeight(),
              theme.current,
              classic.current
            )
          : null,
        source
      );
    },
    [layer]
  );
  const hover = useConeHover({
    chart,
    element: plot.ref,
    model,
    hovered: shared.hovered,
    onMarkHover,
  });
  // New data: the hovered time's tooltip says the new values; a multiple or
  // a time gone from the data lets the hover go, a pinned one too.
  const shown = useRef(layer);
  shown.current = layer;
  useLayoutEffect(() => {
    const target = shown.current.target;
    if (target && !holdsTarget(model, target.id)) {
      shown.current.clear();
    }
    hover.refresh();
  }, [hover, model]);

  /* The entrance, frame by frame: the reveal's clock turns into each
     multiple's geometry, set on the live elements (./draw). */
  const driven = useRef(new Set<string>());
  const driver = useRef<FrameDriver | null>(null);
  const drive = useCallback(() => {
    if (!chart || chart.isDisposed()) {
      return;
    }
    driveMultiples(
      model.regions.map((r) => ({
        key: r.key,
        chain: shared.chains.get(r.key),
        group: liveGroup(chart, seriesId(r.key)),
      })),
      reveal,
      driven.current,
      (key) => labelEls.current.get(key) ?? null
    );
  }, [chart, model, reveal, shared]);
  const kick = useCallback(() => {
    driver.current?.stop();
    driver.current = null;
    drive();
    if (!chart || !reveal.running) {
      return;
    }
    const frames = createFrameDriver(chart, () => {
      drive();
      if (!reveal.running) {
        frames.stop();
        drive();
      }
    });
    driver.current = frames;
    frames.start();
  }, [chart, drive, reveal]);
  useLayoutEffect(() => {
    if (chart) {
      kick();
    }
    return () => driver.current?.stop();
  }, [chart, kick]);

  /* Reduced: the labels fade in place with the plot. */
  const playLabels = useCallback(() => {
    const group = labels.current;
    const ms = reveal.timing.fade.durationMs;
    if (
      reveal.timing.level !== 'full' &&
      group &&
      ms > 0 &&
      typeof group.animate === 'function'
    ) {
      group.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: ms,
        easing: 'linear',
      });
    }
  }, [reveal]);
  useLayoutEffect(() => {
    if (chart) {
      playLabels();
    }
  }, [chart, playLabels]);

  useImperativeHandle(
    ref,
    () => ({
      replay() {
        driven.current.clear();
        plot.replay();
        kick();
        playLabels();
      },
    }),
    [plot, kick, playLabels]
  );

  /* The keyboard: a cursor over a multiple's readings and its horizon, the
     multiples as its series. Its layer sits over the multiple it is on. */
  const [cursorKey, setCursorKey] = useState('');
  const cursorIndex = Math.max(0, model.byKey.get(cursorKey) ?? 0);
  const columns =
    Math.max(0, ...model.regions.map((r) => r.measured.length)) + 1;
  // Down is the next multiple in the series' order: ordered by column, so
  // from a multiple it goes to the one under it, and past the last row on
  // to the next column.
  const series = useMemo(
    () =>
      model.regions
        .map((r, i) => ({ id: r.key, label: r.label, i }))
        .sort(
          (a, b) =>
            (a.i % CONE_GRID.columns) - (b.i % CONE_GRID.columns) || a.i - b.i
        )
        .map(({ id, label }) => ({ id, label })),
    [model]
  );
  const timeAt = useCallback(
    (key: string, index: number) => {
      const region = model.regions[model.byKey.get(key) ?? 0];
      return region && index < region.measured.length
        ? region.measured[index].t
        : region?.horizon.t;
    },
    [model]
  );
  const describe = useCallback(
    ({ index, seriesId: key }: MarkCursorPosition) => {
      const region = model.regions[model.byKey.get(key) ?? -1];
      const t = timeAt(key, index);
      return region && t !== undefined
        ? describeAt(model, region, t, plot.classic)
        : '';
    },
    [model, timeAt, plot.classic]
  );
  const onMove = useCallback(
    (position: MarkCursorPosition | null) => {
      if (!position) {
        hover.show(null, 'keyboard');
        return;
      }
      setCursorKey(position.seriesId);
      const t = timeAt(position.seriesId, position.index);
      hover.show(
        t === undefined ? null : { key: position.seriesId, t },
        'keyboard'
      );
    },
    [hover, timeAt, setCursorKey]
  );
  const columnAt = useCallback(
    (i: number): MarkCursorColumn => {
      const region = model.regions[cursorIndex];
      if (!region) {
        return { start: 0, end: 1 };
      }
      const start = region.measured[0].t;
      const span = region.horizon.t - start || 1;
      const share = (t: number) => Math.min(1, Math.max(0, (t - start) / span));
      const step =
        region.measured.length > 1
          ? (region.now.t - start) / (region.measured.length - 1)
          : span;
      if (i < region.measured.length) {
        const t = region.measured[i].t;
        return {
          start: share(t - step / 2),
          end: share(Math.min(t + step / 2, region.now.t)),
        };
      }
      return { start: share(region.now.t), end: 1 };
    },
    [model, cursorIndex]
  );
  const cell = panelShare(cursorIndex, model.regions.length);
  const cursorStyle: CSSProperties = {
    inset: 'auto',
    left: cell.left,
    top: cell.top,
    width: cell.width,
    height: cell.height,
  };

  return (
    <div {...rest} className={cx('cds-cone-chart', className)}>
      <div className="cds-cone-chart__frame">
        <div
          ref={plot.ref}
          className="cds-cone-chart__plot"
          dir="ltr"
          role="img"
          aria-label={label}
          aria-describedby={summaryId}
        />
        <p id={summaryId} className="cds-cone-chart__summary">
          {summaryOf(model, plot.classic)}
        </p>
        <div
          ref={labels}
          className="cds-cone-chart__labels"
          dir="ltr"
          aria-hidden="true">
          {model.regions.map((r, i) => (
            <p
              key={r.key}
              ref={(el) => {
                if (el) {
                  labelEls.current.set(r.key, el);
                } else {
                  labelEls.current.delete(r.key);
                }
              }}
              className="cds-cone-chart__label"
              data-label={r.key}
              style={{
                ...labelPlace(i, model.regions.length),
                color:
                  r.kind === 'danger' ? chartKindColor('danger') : undefined,
              }}>
              {r.label}
              {r.kind !== 'default' ? (
                <span
                  className="cds-cone-chart__flag"
                  data-status={r.kind}
                  style={{
                    // Warning's color is too light for a mark: the ink.
                    color:
                      r.kind === 'warning' ? undefined : chartKindColor(r.kind),
                  }}>
                  {STATUS_GLYPH[r.kind]}
                </span>
              ) : null}
            </p>
          ))}
        </div>
        <ChartHoverLayer hover={layer} />
        <MarkCursor
          label={`${label}, by reading`}
          columns={columns}
          series={series}
          describe={describe}
          onMove={onMove}
          columnAt={columnAt}
          style={cursorStyle}
        />
      </div>
    </div>
  );
});

/**
 * A time's target id on a multiple.
 *
 * @param key The multiple's key.
 * @param t The time.
 * @returns The id.
 */
const targetId = (key: string, t: number) => `${key}@${t}`;

/**
 * Whether the data still holds a target: its multiple, and its time in that
 * multiple's window.
 *
 * @param model The model.
 * @param id The target's id.
 * @returns Whether it holds.
 */
export function holdsTarget(model: ConeModel, id: string): boolean {
  const at = id.lastIndexOf('@');
  const index = model.byKey.get(id.slice(0, at)) ?? -1;
  const region = model.regions[index];
  const t = Number(id.slice(at + 1));
  return !!region && t >= region.measured[0].t && t <= region.horizon.t;
}

/**
 * What the plot's hover shows at a time: one hairline at that time down
 * every multiple whose window holds it, a pip on each multiple's reading
 * there (none past now, where there is no line), and the tooltip of the
 * multiple under the pointer, at its reading or in the middle of its range.
 *
 * @param model The model.
 * @param mark The multiple and the time in hover.
 * @param width The chart's width, px.
 * @param height The chart's height, px.
 * @param theme The card's theme.
 * @param classic Whether the theme is a v11 one.
 * @returns The target, or null.
 */
export function coneTarget(
  model: ConeModel,
  mark: ConeMark,
  width: number,
  height: number,
  theme: PlotContext['theme'],
  classic?: boolean
): ChartHoverTarget | null {
  const tip = coneTip(model, mark.index, mark.t, theme, classic);
  if (!tip) {
    return null;
  }
  const count = model.regions.length;
  const rules: ChartHoverRule[] = [];
  const pips: ChartHoverPip[] = [];
  model.regions.forEach((region, i) => {
    const start = region.measured[0].t;
    if (mark.t < start || mark.t > region.horizon.t) {
      return;
    }
    const box = panelBox(i, width, height, count);
    const scale = panelScale(box, [start, region.horizon.t], model.domain);
    rules.push({ x: scale.x(mark.t), top: box.top, bottom: box.bottom });
    const reading = region.measured.find((r) => r.t === mark.t);
    if (reading) {
      pips.push({
        x: scale.x(mark.t),
        y: scale.y(reading.v),
        color: regionInks(region.kind, theme, classic).line,
      });
    }
  });
  return {
    id: targetId(mark.region.key, mark.t),
    anchor: markPoint(model, mark.index, mark.t, width, height),
    rules,
    pips,
    ...tip,
  };
}

/** One small multiple each, three across: a chart card's plot. */
export const ConeChart = forwardRef<ConeChartHandle, ConeChartProps>(
  function ConeChart(
    {
      multiples,
      now,
      domain,
      format,
      state = 'ready',
      label,
      labels,
      className,
      ...rest
    },
    ref
  ) {
    const data = useSameData({ multiples, now, domain });
    const formatRef = useRef(format);
    formatRef.current = format;
    const wordsRef = useRef(labels);
    wordsRef.current = labels;
    const model = useMemo(
      () =>
        buildModel({
          ...data,
          format: () => formatRef.current ?? {},
          words: () => ({ ...DEFAULT_WORDS, ...wordsRef.current }),
        }),
      [data]
    );
    const plot = useRef<ConeChartHandle>(null);
    useImperativeHandle(
      ref,
      () => ({ replay: () => plot.current?.replay() }),
      []
    );

    if (state !== 'ready' || !model.regions.length) {
      const said = state === 'ready' ? 'empty' : state;
      return (
        <div
          {...rest}
          className={cx('cds-cone-chart', className)}
          data-state={said}
          aria-busy={said === 'loading' || undefined}>
          <span className="cds-cone-chart__message" role="status">
            {label}: {MESSAGE[said]}
          </span>
        </div>
      );
    }
    return (
      <ConePlot
        ref={plot}
        model={model}
        label={label}
        className={className}
        rest={rest}
      />
    );
  }
);
ConeChart.displayName = 'ConeChart';
