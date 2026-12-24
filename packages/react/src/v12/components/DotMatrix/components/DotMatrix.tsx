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
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type HTMLAttributes,
  type RefObject,
} from 'react';
import {
  CHART_DESIGN,
  MarkCursor,
  chartCurve,
  type ChartFormat,
  type ChartState,
  type MarkCursorColumn,
  type MarkCursorPosition,
} from '@carbon-labs/react-charts';
import {
  ChartHoverBand,
  ChartHoverLayer,
  registerMatrixPlot,
  useChartHover,
  usePlot,
  type ChartHoverTarget,
  type PlotContext,
} from '@carbon-labs/react-charts/plot';
import { cx } from '@carbon-labs/react-util';
import { chartRevealTokens } from '@carbon-labs/v12-motion';
import { chartMotionLevel } from '@carbon-labs/v12-motion/charts';
import { marksOf, matrixGeom, MATRIX_GRID, type MatrixGeom } from './geometry';
import { useMatrixHover, type MarkHoverHandler } from './hover';
import {
  MEASURED,
  buildModel,
  cellName,
  writeValue,
  type CellAt,
  type MatrixModel,
} from './model';
import { matrixFill, matrixOption, matrixTiming } from './option';
import { useSameData } from './shared/stable';
import { cellTip } from './tooltip';
import './dot-matrix.scss';

/* ============================================================================
 * DotMatrix: one value for each row and column, drawn as dots. It is a
 * ChartCard's plot: the card gives it its size and its states.
 *
 *   marks     measured columns (up to `now`) are dots of one size in a few
 *             shades; later columns are projected: a dot sized by its value,
 *             solid under a dotted ring. A dotted rule stands between them
 *   entrance  once: a sweep from the top left to the bottom right, the
 *             projected dots and the rule starting a beat after the measured
 *   data      new `cells` are a data change: projected dots travel to their
 *             new size, a dot whose column became measured enters as one
 *   hover     the cell nearest the pointer: the plot's hover layer shows a
 *             hairline ring round its dot and its tooltip (./hover). A tap
 *             pins the tooltip; Escape or a tap outside lets it go
 *   keyboard  a roving cursor over the cells: Left and Right along the
 *             columns, Up and Down along the rows, Home and End
 *   a11y      the plot is an image named by `label`; the cursor is a list
 *             box with one option per column, each read as its cell
 *   reduced   nothing moves: the plot fades in place; `none` lands at once
 *   direction the plot and its labels stay left to right
 * ========================================================================== */

export interface DotMatrixProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  'children' | 'aria-label' | 'role'
> {
  /** One label for each row, top to bottom. */
  rows: readonly string[];
  /** One label for each column, left to right. */
  columns: readonly string[];
  /** The values: `cells[row][column]`. */
  cells: readonly (readonly number[])[];
  /**
   * The last measured column. Columns after it are projected, and a rule
   * stands between them. Every column is measured when it is left out.
   */
  now?: number;
  /** The rule's label. Default "Now". */
  nowLabel?: string;
  /** How values are written in the tooltip, and in which locale. */
  format?: ChartFormat;
  /**
   * What the plot shows: `ready` draws the data. Any other state draws
   * nothing; a card shows it in its own words.
   */
  state?: ChartState;
  /** The plot's accessible name: say what the data shows. */
  label: string;
}

/** What a ref to a matrix gives. */
export interface DotMatrixHandle {
  /** Plays the entrance again. */
  replay(): void;
}

/** What the state says to assistive technology when there is nothing to draw. */
const MESSAGE: Record<Exclude<ChartState, 'ready'>, string> = {
  loading: 'Loading',
  empty: 'No data to show',
  error: 'The data couldn’t be loaded',
};

/**
 * A plot element's width, kept as state, so the labels sit where the marks
 * do. Falls back to the small card's plot before it is measured.
 *
 * @param ref The element.
 * @returns The width, px.
 */
function useElementWidth(ref: RefObject<HTMLElement | null>): number {
  const sm = CHART_DESIGN.layout.sm;
  const [width, setWidth] = useState(sm.width - 2 * sm.padX);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    const read = () => {
      if (el.clientWidth > 0) {
        setWidth(el.clientWidth);
      }
    };
    read();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

interface PlotProps {
  model: MatrixModel;
  label: string;
  nowLabel: string;
  className?: string;
  rest: HTMLAttributes<HTMLDivElement>;
}

/**
 * How a hovered dot is marked: a hairline ring round it (`ring`), or a quiet
 * filled disc behind it (`filled`), the wash the bars take.
 */
const HALO: 'filled' | 'ring' = 'ring';

/** A cell's target id, before its key. */
const CELL_ID = 'cell:';

/**
 * What the plot's hover shows for a cell: its ring, and its tooltip above
 * the dot.
 *
 * @param at The cell.
 * @param model The model.
 * @param geom The grid.
 * @param theme The card's theme, for the tooltip's key.
 * @param classic Whether the theme is a v11 one.
 * @returns The target.
 */
export function cellTarget(
  at: CellAt,
  model: MatrixModel,
  geom: MatrixGeom,
  theme: PlotContext['theme'],
  classic?: boolean
): ChartHoverTarget {
  const x = geom.cx(at.cell.column);
  const y = geom.cy(at.cell.row);
  const d = Math.min(CHART_DESIGN.hover.c3.halo, geom.pitchX, geom.pitchY);
  return {
    id: `${CELL_ID}${at.cell.key}`,
    anchor: { x, y: y - d / 2 },
    band: {
      left: x - d / 2,
      top: y - d / 2,
      width: d,
      height: d,
      round: true,
      ring: HALO === 'ring',
    },
    ...cellTip(at, model, theme, classic),
  };
}

/** The drawn matrix: the plot, its labels and its keyboard cursor. */
const MatrixPlot = forwardRef<DotMatrixHandle, PlotProps>(function MatrixPlot(
  { model, label, nowLabel, className, rest },
  ref
) {
  const box = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const nowEl = useRef<HTMLParagraphElement>(null);
  const width = useElementWidth(box);

  const marks = useCallback(
    (data: MatrixModel) => marksOf(data.parts, data.domain),
    []
  );
  const theme = useRef<PlotContext['theme']>('light');
  const classic = useRef(false);
  const option = useCallback((data: MatrixModel, ctx: PlotContext) => {
    theme.current = ctx.theme;
    classic.current = !!ctx.skin.classic;
    return matrixOption(data, ctx);
  }, []);
  const plot = usePlot({
    register: registerMatrixPlot,
    data: model,
    marks,
    option,
    fill: matrixFill,
    timing: matrixTiming,
  });
  const { reveal } = plot;

  const geom = useMemo(
    () => matrixGeom(model, width, CHART_DESIGN.boundary.ruleWidth),
    [model, width]
  );

  // The plot's hover layer: the cell's ring and tooltip, from the cell the
  // pointer or the cursor is on (see ./hover).
  const layer = useChartHover({
    plot: plot.ref,
    onDismiss: () => hover.show(null, 'pointer'),
  });
  const live = useRef({ model, geom });
  live.current = { model, geom };
  const onMarkHover = useCallback<MarkHoverHandler>(
    (at, source) =>
      layer.show(
        at
          ? cellTarget(
              at,
              live.current.model,
              live.current.geom,
              theme.current,
              classic.current
            )
          : null,
        source
      ),
    [layer]
  );
  const hover = useMatrixHover({
    chart: plot.chart,
    element: plot.ref,
    model,
    onMarkHover,
  });
  // New data or a new width: the hovered cell's tooltip says and points
  // anew; a cell gone from the data lets the hover go, a pinned one too.
  const shown = useRef(layer);
  shown.current = layer;
  useLayoutEffect(() => {
    const target = shown.current.target;
    if (target && !model.byKey.has(target.id.slice(CELL_ID.length))) {
      shown.current.clear();
    }
    hover.refresh();
  }, [hover, model, geom]);

  /* The labels: the now label follows the rule's draw; at the reduced level
     the labels fade in place with the plot. */
  const frame = useRef(0);
  const playLabels = useCallback(() => {
    cancelAnimationFrame(frame.current);
    const now = nowEl.current;
    if (reveal.timing.level === 'full') {
      if (!now) {
        return;
      }
      const tick = () => {
        const drawn = reveal.rule();
        now.style.opacity = String(drawn);
        if (drawn < 1 || reveal.running) {
          frame.current = requestAnimationFrame(tick);
        } else {
          now.style.opacity = '';
        }
      };
      tick();
      return;
    }
    if (now) {
      now.style.opacity = '';
    }
    const group = labels.current;
    const ms = reveal.timing.fade.durationMs;
    if (group && ms > 0 && typeof group.animate === 'function') {
      group.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: ms,
        easing: 'linear',
      });
    }
  }, [reveal]);
  useLayoutEffect(() => {
    if (plot.chart) {
      playLabels();
    }
    return () => cancelAnimationFrame(frame.current);
  }, [plot.chart, playLabels]);

  // A data change that moves the rule moves its label with it, on the same clock.
  const was = useRef<{ model: MatrixModel; x: number | null } | null>(null);
  useLayoutEffect(() => {
    const before = was.current;
    was.current = { model, x: geom.ruleX };
    const el = nowEl.current;
    if (
      !before ||
      before.model === model ||
      !el ||
      geom.ruleX === null ||
      before.x === null ||
      before.x === geom.ruleX ||
      typeof el.animate !== 'function' ||
      chartMotionLevel(el) !== 'full'
    ) {
      return;
    }
    const duration = reveal.travel().duration;
    if (duration > 0) {
      el.animate(
        [
          { transform: `translateX(${before.x - geom.ruleX}px)` },
          { transform: 'translateX(0)' },
        ],
        { duration, easing: chartCurve(chartRevealTokens.move.easing).css }
      );
    }
  }, [model, geom.ruleX, reveal]);

  useImperativeHandle(
    ref,
    () => ({
      replay() {
        plot.replay();
        playLabels();
      },
    }),
    [plot, playLabels]
  );

  /* The keyboard: a cursor over the columns, the rows as its series. */
  const series = useMemo(
    () => model.rows.map((row, i) => ({ id: String(i), label: row })),
    [model]
  );
  const describe = useCallback(
    ({ index, seriesId }: MarkCursorPosition) => {
      const at = model.byKey.get(`${seriesId}-${index}`);
      return at
        ? `${cellName(model, at.cell)}: ${writeValue(model, at.cell.value)}, ${
            at.series === MEASURED ? 'measured' : 'projected'
          }`
        : `${model.rows[Number(seriesId)]}, ${model.columns[index]}: no value`;
    },
    [model]
  );
  const onMove = useCallback(
    (position: MarkCursorPosition | null) =>
      hover.show(
        position
          ? { row: Number(position.seriesId), column: position.index }
          : null,
        'keyboard'
      ),
    [hover]
  );
  const columnAt = useCallback(
    (i: number): MarkCursorColumn => ({
      start: (geom.cx(i) - geom.pitchX / 2) / width,
      end: (geom.cx(i) + geom.pitchX / 2) / width,
    }),
    [geom, width]
  );

  return (
    <div {...rest} className={cx('cds-dot-matrix', className)}>
      <div ref={box} className="cds-dot-matrix__frame">
        <ChartHoverBand hover={layer} />
        <div
          ref={plot.ref}
          className="cds-dot-matrix__plot"
          dir="ltr"
          role="img"
          aria-label={label}
          data-fill={plot.fillTier}
        />
        <div
          ref={labels}
          className="cds-dot-matrix__labels"
          dir="ltr"
          aria-hidden="true">
          {model.rows.map((row, r) => (
            <p
              key={r}
              className="cds-dot-matrix__caption cds-dot-matrix__row"
              style={{ top: geom.cy(r) }}>
              {row}
            </p>
          ))}
          {geom.ruleX !== null ? (
            <p
              ref={nowEl}
              className="cds-dot-matrix__caption cds-dot-matrix__now"
              style={{ left: geom.ruleX + MATRIX_GRID.nowLabelGap }}>
              {nowLabel}
            </p>
          ) : null}
          {model.columns.map((column, c) =>
            c % geom.printEvery === 0 ? (
              <p
                key={c}
                className="cds-dot-matrix__caption cds-dot-matrix__column"
                style={{ left: geom.cx(c), top: geom.colLabelTop }}>
                {column}
              </p>
            ) : null
          )}
        </div>
        <ChartHoverLayer hover={layer} />
        <MarkCursor
          label={`${label}, by cell`}
          columns={model.columns.length}
          series={series}
          describe={describe}
          onMove={onMove}
          columnAt={columnAt}
        />
      </div>
    </div>
  );
});

/** One value for each row and column, drawn as dots: a ChartCard's plot. */
export const DotMatrix = forwardRef<DotMatrixHandle, DotMatrixProps>(
  function DotMatrix(
    {
      rows,
      columns,
      cells,
      now,
      nowLabel = 'Now',
      format,
      state = 'ready',
      label,
      className,
      ...rest
    },
    ref
  ) {
    const data = useSameData({ rows, columns, cells, now });
    const formatRef = useRef(format);
    formatRef.current = format;
    const model = useMemo(
      () => buildModel({ ...data, format: () => formatRef.current ?? {} }),
      [data]
    );
    const plot = useRef<DotMatrixHandle>(null);
    useImperativeHandle(
      ref,
      () => ({ replay: () => plot.current?.replay() }),
      []
    );

    const empty =
      model.parts.measured.length + model.parts.projected.length === 0;
    if (state !== 'ready' || empty) {
      const said = state === 'ready' ? 'empty' : state;
      return (
        <div
          {...rest}
          className={cx('cds-dot-matrix', className)}
          data-state={said}
          aria-busy={said === 'loading' || undefined}>
          <span className="cds-dot-matrix__message" role="status">
            {label}: {MESSAGE[said]}
          </span>
        </div>
      );
    }
    return (
      <MatrixPlot
        ref={plot}
        model={model}
        label={label}
        nowLabel={nowLabel}
        className={className}
        rest={rest}
      />
    );
  }
);
DotMatrix.displayName = 'DotMatrix';
