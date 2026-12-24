/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React, { useLayoutEffect, useRef, useState } from 'react';
import {
  CHART_DESIGN,
  CHART_THEMES,
  ChartCard,
  MarkCursor,
  PALETTE_NEUTRALS,
  SeriesLegend,
  chartColorVar,
  chartRoleOklch,
  formatChartNumber,
  formatChartX,
  oklchToHex,
  paletteColor,
  paletteRatios,
  paletteSeriesByMark,
  paletteSlots,
  paletteSmallSlot,
  paletteThemeOf,
  swatchSvg,
  useSeriesLegend,
  type ChartCardOverflowAction,
  type ChartColorRole,
  type ChartFormat,
  type ChartPoint,
  type ChartSeries,
  type ChartSize,
  type ChartWidth,
  type ChartState,
  type ChartTheme,
  type MarkCursorPosition,
  type PaletteColorName,
  type SeriesLegendMode,
} from '../index';
import {
  CHART_FIXTURES,
  type ChartFixture,
  type ChartFixtureSet,
} from '../__fixtures__';
import { REGIONS } from '../__fixtures__/data';
import mdx from './Charts.mdx';

/** Every dataset, by a name a control can show. */
const DATASETS = Object.fromEntries(
  Object.values(CHART_FIXTURES).flatMap((family) =>
    (Object.values(family) as ChartFixtureSet<unknown>[]).map((set) => [
      `${set.title} (${set.chart})`,
      set,
    ])
  )
) as Record<string, ChartFixtureSet<unknown>>;
const NAMES = Object.keys(DATASETS);

/** The bars' dataset: its large card has actions. */
const BARS = `${CHART_FIXTURES.bar.single.title} (${CHART_FIXTURES.bar.single.chart})`;

/** The overflow menu every story's card has. */
const OVERFLOW: ChartCardOverflowAction[] = [
  { id: 'export', itemText: 'Export data' },
  { id: 'hide', itemText: 'Hide card' },
];

/**
 * Every point in a dataset.
 *
 * @param data The data.
 * @returns The points.
 */
function pointsOf(data: unknown): ChartPoint[] {
  if (Array.isArray(data)) {
    return data.flatMap(pointsOf);
  }
  if (data && typeof data === 'object') {
    return 'x' in data && 'y' in data
      ? [data as ChartPoint]
      : Object.values(data).flatMap(pointsOf);
  }
  return [];
}

/**
 * Where the plot will be: the data's extent, until each family draws its
 * own.
 *
 * @param props The fixture.
 * @returns The stand-in.
 */
function PlotStandIn({ fixture }: { fixture: ChartFixture<unknown> }) {
  const { format } = fixture;
  const points = pointsOf(fixture.data);
  const measured = points.filter((p) => p.basis !== 'projected');
  const projected = points.filter((p) => p.basis === 'projected');
  const ys = points.map((p) => p.y);
  const n = (v: number) => formatChartNumber(v, format.value, format.locale);
  return (
    <dl
      style={{
        boxSizing: 'border-box',
        height: '100%',
        margin: 0,
        display: 'grid',
        gridTemplateColumns: 'auto 1fr',
        alignContent: 'center',
        gap: '4px 16px',
        fontSize: 'var(--cds-chart-stamp)',
        color: 'var(--cds-chart-color-stamp)',
        border: '1px dashed var(--cds-border-subtle-01)',
        paddingInline: 16,
      }}>
      <dt>Measured</dt>
      <dd style={{ margin: 0 }}>{measured.length} values</dd>
      <dt>Projected</dt>
      <dd style={{ margin: 0 }}>{projected.length} values</dd>
      {ys.length ? (
        <>
          <dt>From</dt>
          <dd style={{ margin: 0 }}>{n(Math.min(...ys))}</dd>
          <dt>To</dt>
          <dd style={{ margin: 0 }}>{n(Math.max(...ys))}</dd>
        </>
      ) : null}
    </dl>
  );
}

interface CardArgs {
  dataset: string;
  size: ChartSize;
  state: ChartState;
  theme: 'page' | 'light' | 'dark' | 'inverse';
  live: boolean;
  width?: ChartWidth;
}

/**
 * A dataset's card at a size: `md`, the summary card, takes the `sm` text.
 *
 * @param args The story's args.
 * @returns The card.
 */
function FixtureCard({ dataset, size, state, theme, live, width }: CardArgs) {
  const set = DATASETS[dataset] ?? DATASETS[NAMES[0]];
  const fixture = (live ? set.next : set.sizes)[size === 'lg' ? 'lg' : 'sm'];
  const { card, format } = fixture;
  return (
    <ChartCard
      title={card.eyebrow}
      metric={card.metric}
      delta={card.delta}
      format={format}
      headline={card.headline}
      description={card.body}
      status={card.status}
      actions={card.actions?.map((label) => ({ label }))}
      overflowActions={OVERFLOW}
      overflowAriaLabel={`${card.eyebrow} options`}
      size={size}
      state={state}
      theme={theme}
      width={width}>
      <PlotStandIn fixture={fixture} />
    </ChartCard>
  );
}

export default {
  title: 'V12/Charts',
  component: ChartCard,
  tags: ['alpha'],
  parameters: {
    docs: {
      page: mdx,
    },
    v12: {
      motion: [
        'duration-moderate-01',
        'easing-standard-productive',
        'easing-entrance-productive',
        'series-focus-dim',
        'series-focus-weight',
        'chip-hover',
        'cursor-move',
      ],
      // The card's value lands at once, and so do the cursor's indicator
      // and the chips' hover fill; the legend's focus dim and weight fade
      // on the shorter clock.
      reduced: {
        'duration-moderate-01': 'at-once',
        'easing-standard-productive': 'at-once',
        'easing-entrance-productive': 'at-once',
        'series-focus-dim': 'shorter-clock',
        'series-focus-weight': 'shorter-clock',
        'chip-hover': 'at-once',
        'cursor-move': 'at-once',
      },
      states: [
        'rest',
        'live-update',
        'loading',
        'empty',
        'error',
        'series-focus',
        'series-off',
        'cursor',
      ],
    },
  },
  argTypes: {
    dataset: { control: 'select', options: NAMES },
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] },
    state: {
      control: 'inline-radio',
      options: ['ready', 'loading', 'empty', 'error'],
    },
    theme: {
      control: 'inline-radio',
      options: ['page', 'light', 'dark', 'inverse'],
    },
    live: { control: 'boolean', name: 'live update' },
    width: { control: 'inline-radio', options: ['fixed', 'fill'] },
  },
  args: {
    dataset: NAMES[0],
    size: 'sm',
    state: 'ready',
    theme: 'page',
    live: false,
  },
  render: (args: CardArgs) => <FixtureCard {...args} />,
};

/** A dataset's card and the extent of its data; "live update" swaps in the next reading. */
export const Fixtures = {};

/** The 380 card. */
export const Small = { args: { size: 'sm' } };

/** The 405 summary card: its plot runs to the card's edges. */
export const Medium = { args: { size: 'md' } };

/** The 640 card: the delta follows the unit, the actions in its foot. */
export const Large = { args: { size: 'lg', dataset: BARS } };

/** `width="fill"`: the card takes its column, here 560px wide. The default, `fixed`, is the size's width. */
export const FillsItsColumn = {
  args: { width: 'fill' },
  decorators: [
    (Story: React.ComponentType) => (
      <div style={{ inlineSize: 560 }}>
        <Story />
      </div>
    ),
  ],
};

/** Loading: the kit's skeleton, the plot as a block. */
export const Loading = { args: { state: 'loading' } };

/** No data: a message in the plot's place. */
export const Empty = { args: { state: 'empty' } };

/** The data couldn't be read: a message in the plot's place. */
export const LoadError = { args: { state: 'error' } };

/** One swatch: its color, name and contrast against the page and the card. */
interface Swatch {
  name: string;
  color: string;
}

/**
 * A row of swatches, each with its ratio on the page and on the card.
 *
 * @param props The row's label, its swatches, the theme and the ratio they need.
 * @returns The row.
 */
function SwatchRow({
  label,
  swatches,
  theme,
  min,
}: {
  label: string;
  swatches: Swatch[];
  theme: ChartTheme;
  min: number;
}) {
  return (
    <section style={{ marginBlockEnd: 16 }}>
      <h4
        style={{
          margin: '0 0 8px',
          fontSize: 12,
          fontWeight: 400,
          color: 'var(--cds-text-secondary)',
        }}>
        {label} ({min}:1)
      </h4>
      <ul
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 12,
          margin: 0,
          padding: 0,
          listStyle: 'none',
        }}>
        {swatches.map(({ name, color }) => {
          const r = paletteRatios(color, theme);
          return (
            <li key={name} style={{ inlineSize: 88, fontSize: 11 }}>
              <span
                aria-hidden="true"
                style={{
                  display: 'block',
                  blockSize: 32,
                  borderRadius: 4,
                  background: color,
                }}
              />
              <span style={{ display: 'block', marginBlockStart: 4 }}>
                {name}
              </span>
              <span
                style={{
                  display: 'block',
                  color: 'var(--cds-text-secondary)',
                }}>
                {color}
              </span>
              <span
                style={{
                  display: 'block',
                  color:
                    r.min >= min
                      ? 'var(--cds-text-secondary)'
                      : 'var(--cds-support-error)',
                }}>
                {r.page.toFixed(2)} · {r.card.toFixed(2)}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const named = (names: readonly PaletteColorName[]): Swatch[] =>
  names.map((name) => ({ name, color: paletteColor(name) }));

const roles = (list: ChartColorRole[], theme: ChartTheme): Swatch[] =>
  list.map((name) => ({
    name,
    color: oklchToHex(chartRoleOklch(name, theme)),
  }));

/**
 * A theme's palette on its page, inside a card.
 *
 * @param props The theme.
 * @returns The panel.
 */
function PalettePanel({ theme }: { theme: ChartTheme }) {
  const slots = paletteSlots(theme, 10);
  const c = CHART_DESIGN.color;
  return (
    <div
      className={`cds--v12-${theme}`}
      style={{
        padding: 24,
        background: oklchToHex(chartRoleOklch('background', theme)),
        color: 'var(--cds-text-primary)',
      }}>
      <h3 style={{ margin: '0 0 16px', fontSize: 14, fontWeight: 600 }}>
        {theme === 'light' ? 'Light' : 'Dark'}: page · card
      </h3>
      <div
        style={{
          padding: 24,
          borderRadius: 16,
          background: oklchToHex(chartRoleOklch('surface', theme)),
        }}>
        <SwatchRow
          label="Series, large marks"
          swatches={named(slots.map((s) => s.token))}
          theme={theme}
          min={3}
        />
        <SwatchRow
          label="Series, small marks"
          swatches={named(slots.map((s) => paletteSmallSlot(s, theme).token))}
          theme={theme}
          min={4.5}
        />
        <SwatchRow
          label="Measured ramp"
          swatches={named(PALETTE_NEUTRALS[theme].measured)}
          theme={theme}
          min={3}
        />
        <SwatchRow
          label="Single series and status"
          swatches={roles(
            [c.measured, c.projected, c.danger, c.success, c.warning],
            theme
          )}
          theme={theme}
          min={3}
        />
        <SwatchRow
          label="Text"
          swatches={roles(['text-primary', 'text-secondary'], theme)}
          theme={theme}
          min={4.5}
        />
      </div>
    </div>
  );
}

/** The series palette, the measured ramp and the text on both v12 themes, each swatch with its ratio on the page and on the card. */
export const Palette = {
  argTypes: {
    dataset: { table: { disable: true } },
    size: { table: { disable: true } },
    state: { table: { disable: true } },
    theme: { table: { disable: true } },
    live: { table: { disable: true } },
  },
  render: function PaletteStory() {
    return (
      <div style={{ display: 'grid', gap: 16 }}>
        {CHART_THEMES.map((theme) => (
          <PalettePanel key={theme} theme={theme} />
        ))}
      </div>
    );
  },
};

/* ── the series legend and the keyboard cursor ────────────────────────── */

/** What a legend story shows: its series, how x and the values are written. */
interface LegendData {
  title: string;
  series: ChartSeries[];
  format: ChartFormat;
  /** A column's label. */
  xLabel: (index: number) => string;
  unit: string;
}

const AREA = CHART_FIXTURES.area.area.sizes.sm;
const STACKED = CHART_FIXTURES.bar.stacked.sizes.sm;

/** Three series by month. */
const BY_MONTH: LegendData = {
  title: STACKED.card.eyebrow,
  series: STACKED.data.series,
  format: STACKED.format,
  xLabel: (i) => STACKED.data.categories?.[i] ?? String(i + 1),
  unit: STACKED.card.metric.unit ?? '',
};

/** Two series by time. */
const BY_TIME: LegendData = {
  title: AREA.card.eyebrow,
  series: AREA.data.series,
  format: AREA.format,
  xLabel: (i) => formatChartX(AREA.data.series[0].points[i].x, AREA.format),
  unit: 'K requests',
};

/** Eight series: the first, at a smaller share for each region after it. */
const BY_REGION: LegendData = {
  ...BY_TIME,
  series: REGIONS.map((label, r) => ({
    id: `region-${r}`,
    label,
    points: AREA.data.series[0].points.map((p) => ({
      ...p,
      y: +(p.y * (1 - r * 0.11)).toFixed(1),
    })),
  })),
};

const LEGEND_DATA = {
  'by month': BY_MONTH,
  'by time': BY_TIME,
  'by region': BY_REGION,
};

interface LegendArgs {
  data: keyof typeof LEGEND_DATA;
  mode: SeriesLegendMode;
  values: boolean;
  hidden: string[];
  cursor: boolean;
  card: boolean;
  width: number;
}

const PLOT = { width: 320, height: 120, pad: 6 };
/** The stand-in's line, px. */
const LINE = 2;

/**
 * A plot's stand-in: one line per series, with what the legend and the
 * cursor ask of a plot. It reads the legend on the legend's frames, and
 * shows the cursor's column and its reading.
 *
 * @param props The data, the theme, and which parts to show.
 * @returns The legend, the stand-in and the cursor.
 */
function LegendDemo({
  data,
  mode,
  values,
  hidden,
  cursor,
  card,
  width,
  theme,
}: Omit<LegendArgs, 'data'> & { data: LegendData; theme: string }) {
  const { series, format } = data;
  const columns = series[0].points.length;
  const colors = paletteSeriesByMark(paletteThemeOf(theme), series.length);
  const top = Math.max(...series.flatMap((s) => s.points.map((p) => p.y)));
  const n = (v: number) => formatChartNumber(v, format.value, format.locale);

  const svg = useRef<SVGSVGElement>(null);
  const paint = useRef(() => {});
  const legend = useSeriesLegend({
    series,
    mode,
    defaultHidden: hidden,
    onFrame: () => paint.current(),
  });
  // Every paint: a hidden series is gone, the rest take the focus dim, and
  // the focused one its added weight.
  useLayoutEffect(() => {
    paint.current = () => {
      for (const s of series) {
        const line = svg.current?.querySelector<SVGElement>(
          `[data-series="${s.id}"]`
        );
        if (line) {
          line.style.opacity = String(legend.shown(s.id) * legend.dim(s.id));
          line.style.strokeWidth = `${LINE + legend.weight(s.id)}px`;
        }
      }
    };
    paint.current();
  });

  const [at, setAt] = useState<MarkCursorPosition | null>(null);
  const describe = ({ index, seriesId }: MarkCursorPosition) => {
    const s = series.find((one) => one.id === seriesId) ?? series[0];
    return `${data.xLabel(index)}, ${s.label}, ${n(s.points[index].y)} ${data.unit}`;
  };

  const x = (i: number) => ((i + 0.5) / columns) * PLOT.width;
  const y = (v: number) =>
    PLOT.height - PLOT.pad - (v / top) * (PLOT.height - 2 * PLOT.pad);

  const plot = (
    <div
      dir="ltr"
      style={{ position: 'relative', blockSize: card ? '100%' : 160 }}>
      <svg
        ref={svg}
        viewBox={`0 0 ${PLOT.width} ${PLOT.height}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        style={{ display: 'block', inlineSize: '100%', blockSize: '100%' }}>
        {at ? (
          <rect
            data-band=""
            x={(at.index / columns) * PLOT.width}
            width={PLOT.width / columns}
            height={PLOT.height}
            fill={chartColorVar(CHART_DESIGN.hover.washRole)}
            fillOpacity={CHART_DESIGN.hover.wash}
          />
        ) : null}
        <line
          x2={PLOT.width}
          y1={PLOT.height - 0.5}
          y2={PLOT.height - 0.5}
          stroke={chartColorVar(CHART_DESIGN.color.grid)}
          vectorEffect="non-scaling-stroke"
        />
        {series.map((s, i) => (
          <polyline
            key={s.id}
            data-series={s.id}
            points={s.points.map((p, k) => `${x(k)},${y(p.y)}`).join(' ')}
            fill="none"
            stroke={colors.small[i]}
            strokeWidth={LINE}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      {cursor ? (
        <MarkCursor
          label={`${data.title}, by position`}
          columns={columns}
          series={series}
          legend={legend}
          describe={describe}
          onMove={setAt}
        />
      ) : null}
    </div>
  );

  const key = (
    <SeriesLegend
      legend={legend}
      label={`${data.title}, series`}
      items={series.map((s, i) => ({
        id: s.id,
        label: s.label,
        value: values ? n(s.points[columns - 1].y) : undefined,
        swatch: swatchSvg('solid', colors.small[i]),
        color: colors.small[i],
      }))}
    />
  );

  // What a plot's tooltip will say, here as a line of text.
  const reading = cursor ? (
    <p
      data-reading=""
      aria-hidden="true"
      style={{
        margin: 0,
        minBlockSize: 16,
        fontSize: 12,
        color: 'var(--cds-text-secondary)',
      }}>
      {at ? describe(at) : 'Tab to the plot, then use the arrow keys.'}
    </p>
  ) : null;

  if (card) {
    return (
      <ChartCard
        title={data.title}
        metric={AREA.card.metric}
        delta={AREA.card.delta}
        format={format}
        headline={AREA.card.headline}
        status={AREA.card.status}
        footer={reading}
        legend={key}
        size="sm">
        {plot}
      </ChartCard>
    );
  }
  return (
    <div style={{ display: 'grid', gap: 12, maxInlineSize: width, padding: 8 }}>
      {plot}
      {key}
      {reading}
    </div>
  );
}

const CARD_ARGS_OFF = {
  dataset: { table: { disable: true } },
  size: { table: { disable: true } },
  state: { table: { disable: true } },
  theme: { table: { disable: true } },
  live: { table: { disable: true } },
};

const LEGEND_ARGS: LegendArgs = {
  data: 'by month',
  mode: 'chips',
  values: false,
  hidden: [],
  cursor: false,
  card: false,
  width: 420,
};

const legendStory = (args: Partial<LegendArgs> = {}) => ({
  argTypes: {
    ...CARD_ARGS_OFF,
    data: { control: 'inline-radio', options: Object.keys(LEGEND_DATA) },
    mode: { control: 'inline-radio', options: ['chips', 'static'] },
    values: { control: 'boolean' },
    cursor: { control: 'boolean', name: 'keyboard cursor' },
    hidden: { table: { disable: true } },
    card: { table: { disable: true } },
    width: { table: { disable: true } },
  },
  args: { ...LEGEND_ARGS, ...args },
  render: (
    { data, ...rest }: LegendArgs,
    { globals }: { globals: { theme?: string } }
  ) => (
    <LegendDemo
      // A new dataset or mode starts the demo's state again.
      key={`${data}-${rest.mode}`}
      data={LEGEND_DATA[data]}
      theme={globals.theme ?? 'v12-light'}
      {...rest}
    />
  ),
});

/** The series legend: point at a chip or move to it with the keyboard and the other series dim; click, Enter or Space hides its series at once. */
export const Legend = legendStory();

/** Each chip with its series' latest value. */
export const LegendWithValues = legendStory({ values: true });

/** One series off: its key is an outline, its content at the dim. */
export const LegendOneHidden = legendStory({ hidden: ['mobile'] });

/** The last visible series stays: its chip is disabled. */
export const LegendLastVisible = legendStory({ hidden: ['mobile', 'api'] });

/** Plain rows: nothing hides. */
export const LegendStatic = legendStory({ mode: 'static' });

/** Eight series, wrapping to a second line. */
export const LegendWrapping = legendStory({ data: 'by region', width: 300 });

/** The legend in the card's legend slot, under the plot. */
export const LegendInCard = legendStory({
  data: 'by time',
  card: true,
  cursor: true,
});

/** The keyboard's cursor over the plot: Tab to it, then Left and Right along x, Up and Down between series, Home and End, Escape. */
export const Cursor = legendStory({ cursor: true });

/** Right to left: the legend's order and its arrows mirror; the plot and the cursor's Left and Right do not. */
export const RightToLeft = {
  ...legendStory({ cursor: true, values: true }),
  globals: { dir: 'rtl' },
};
