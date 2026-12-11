/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React, { useState } from 'react';
import type { ChartSize, ChartState } from '@carbon-labs/react-charts';
import {
  CHART_FIXTURES,
  type ChartFixtureSet,
  type RadialData,
} from '../../Charts/__fixtures__';
import { RadialChart, type RadialRing } from '../index';
import mdx from './RadialChart.mdx';

/** The radial datasets a story can show, by a name a control can show. */
const DATASETS: Record<string, ChartFixtureSet<RadialData>> = {
  [CHART_FIXTURES.radial.gauge.title]: CHART_FIXTURES.radial.gauge,
  [CHART_FIXTURES.radial.small.title]: CHART_FIXTURES.radial.small,
  [CHART_FIXTURES.radial.rings.title]: CHART_FIXTURES.radial.rings,
  [CHART_FIXTURES.radial.expand.title]: CHART_FIXTURES.radial.expand,
};
const NAMES = Object.keys(DATASETS);

interface Args {
  dataset: string;
  size: ChartSize;
  state: ChartState;
  theme: 'page' | 'light' | 'dark' | 'inverse';
  span: 'auto' | 'half' | 'full';
  live: boolean;
  expandable: boolean;
  /** Where the limit sits, as a share of each ring's range; the data's own when unset. */
  limitAt?: number;
  /** How many rings, drawn from the data's and then extra ones; the data's own when unset. */
  ringCount?: number;
  /** The first ring's value as a share of the limit, with a projection a little past it; the data's own when unset. */
  valueAt?: number;
  /** Whether the card has its limit; the data's own limit when true. */
  limit?: boolean;
}

/**
 * The data's rings, or `count` of them: the data's own and then more in the
 * same shape.
 *
 * @param rings The data's rings.
 * @param count How many to have.
 * @returns The rings.
 */
function ringsOf(rings: readonly RadialRing[], count?: number): RadialRing[] {
  if (!count || count === rings.length) {
    return [...rings];
  }
  return Array.from({ length: count }, (_, i) => {
    const base = rings[i % rings.length];
    return {
      ...base,
      label: i < rings.length ? base.label : `${base.label} ${i + 1}`,
      value: Math.max(5, base.value - 4 * Math.floor(i / rings.length)),
      projected:
        base.projected == null
          ? undefined
          : Math.max(5, base.projected - 4 * Math.floor(i / rings.length)),
    };
  });
}

/**
 * A dataset's radial card at a size: `md`, the summary card, takes the `sm`
 * text.
 *
 * @param args The story's args.
 * @returns The card.
 */
function RadialDemo({
  dataset,
  size,
  state,
  theme,
  span,
  live,
  expandable,
  limitAt,
  ringCount,
  valueAt,
  limit = true,
}: Args) {
  const set = DATASETS[dataset] ?? DATASETS[NAMES[0]];
  const [replays, setReplays] = useState(0);
  const [later, setLater] = useState(false);
  const [open, setOpen] = useState(false);
  // An open card has the large card's words.
  const fixture = (live || later ? set.next : set.sizes)[
    (expandable ? open : size === 'lg') ? 'lg' : 'sm'
  ];
  const { card, data, format } = fixture;
  const rings = ringsOf(data.rings, ringCount);
  if (valueAt != null && data.threshold && rings[0]) {
    const value = Math.round(data.threshold.value * valueAt * 10) / 10;
    rings[0] = {
      ...rings[0],
      value,
      projected: Math.min(rings[0].max, value + 12),
    };
  }
  const threshold = !limit
    ? undefined
    : limitAt != null && data.threshold
      ? { ...data.threshold, value: (rings[0]?.max ?? 100) * limitAt }
      : data.threshold;
  return (
    <RadialChart
      key={replays}
      title={card.eyebrow}
      metric={card.metric}
      delta={card.delta}
      format={format}
      headline={card.headline}
      description={card.body}
      status={card.status}
      rings={rings}
      threshold={threshold}
      span={span === 'auto' ? undefined : span}
      size={size}
      state={state}
      theme={theme}
      expanded={expandable ? open : undefined}
      onExpandedChange={expandable ? setOpen : undefined}
      actions={[
        // Both controls are the story's: a live update, and a new entrance.
        {
          label: later ? 'Previous reading' : 'Next reading',
          onClick: () => setLater(!later),
        },
        { label: 'Replay entrance', onClick: () => setReplays(replays + 1) },
      ]}
    />
  );
}

export default {
  title: 'V12/RadialChart',
  component: RadialChart,
  tags: ['alpha'],
  parameters: {
    docs: {
      page: mdx,
    },
    v12: {
      motion: [
        'chartReveal-front',
        'chartReveal-move',
        'chartReveal-phaseGap',
        'chartReveal-rule',
        'chartReveal-dissolve',
        'pattern-relayout-distance-steps',
        'series-focus-dim',
        'duration-moderate-02',
        'duration-slow-01',
        'duration-slow-02',
        'duration-fast-00',
        'duration-fast-01',
        'duration-fast-02',
      ],
      reduced: {
        'chartReveal-front': 'shorter-clock',
        'chartReveal-move': 'shorter-clock',
        'chartReveal-phaseGap': 'at-once',
        'chartReveal-rule': 'shorter-clock',
        'chartReveal-dissolve': 'shorter-clock',
        'pattern-relayout-distance-steps': 'shorter-clock',
        'series-focus-dim': 'shorter-clock',
        'duration-moderate-02': 'shorter-clock',
        'duration-slow-01': 'shorter-clock',
        'duration-slow-02': 'shorter-clock',
        'duration-fast-00': 'shorter-clock',
        'duration-fast-01': 'shorter-clock',
        'duration-fast-02': 'shorter-clock',
      },
      states: [
        'entrance',
        'rest',
        'live-update',
        'expand',
        'collapse',
        'ring-focus',
        'loading',
        'empty',
        'error',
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
    span: { control: 'inline-radio', options: ['auto', 'half', 'full'] },
    live: { control: 'boolean', name: 'live update' },
    expandable: { control: 'boolean' },
    valueAt: { control: 'number' },
    limit: { control: 'boolean' },
  },
  args: {
    dataset: CHART_FIXTURES.radial.gauge.title,
    size: 'md',
    state: 'ready',
    theme: 'page',
    span: 'auto',
    live: false,
    expandable: false,
  },
  render: (args: Args) => <RadialDemo {...args} />,
};

/** One ring against its limit: a gauge. */
export const Default = {};

/** The rings of a small card, full rather than half. */
export const Small = {
  args: {
    dataset: CHART_FIXTURES.radial.small.title,
    span: 'full',
    size: 'md',
  },
};

/** Three rings and their legend, on the large card. */
export const Rings = {
  args: { dataset: CHART_FIXTURES.radial.rings.title, size: 'lg' },
};

/** Four rings. */
export const FourRings = {
  args: { dataset: CHART_FIXTURES.radial.expand.title, size: 'lg' },
};

/** Four rings that open: a compact half ring, then full rings and the description. */
export const Expandable = {
  args: {
    dataset: CHART_FIXTURES.radial.expand.title,
    size: 'md',
    expandable: true,
  },
};

/** The small card. */
export const SizeSmall = { args: { size: 'sm' } };

/** The summary card. */
export const SizeMedium = { args: { size: 'md' } };

/** The large card. */
export const SizeLarge = { args: { size: 'lg' } };

/** The next reading, as a live update would bring it. */
export const LiveUpdate = { args: { live: true } };

/** A skeleton, while the data loads. */
export const Loading = { args: { state: 'loading' } };

/** No data to show. */
export const Empty = { args: { state: 'empty' } };

/** The data couldn't be read. */
export const ErrorState = { args: { state: 'error' } };

/** A gauge whose limit sits low on its range: the label stays on the card. */
export const LowLimit = { args: { limitAt: 0.1 } };

/** A ring well under its limit keeps its palette color. */
export const UnderLimit = { args: { valueAt: 0.5 } };

/** From 80% of the limit a ring turns the warning color: yellow, with an edge on the light theme. */
export const NearLimit = { args: { valueAt: 0.85 } };

/** At the limit a ring turns the error color. */
export const AtLimit = { args: { valueAt: 1 } };

/** Past the limit it stays so; the arc ends against the tick. */
export const PastLimit = { args: { valueAt: 1.1 } };

/** Three rings, one of them near the limit: one tick crosses them all. */
export const RingsNearLimit = {
  args: {
    dataset: CHART_FIXTURES.radial.rings.title,
    size: 'lg',
    valueAt: 0.85,
  },
};

/** More rings than a plot holds: the first six are drawn, with their gaps. */
export const NineRings = {
  args: {
    dataset: CHART_FIXTURES.radial.rings.title,
    size: 'lg',
    ringCount: 9,
  },
};

/** On the dark theme. */
export const Dark = { args: { theme: 'dark' } };
