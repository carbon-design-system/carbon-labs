/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React from 'react';
import type {
  ChartSize,
  ChartState,
  ChartWidth,
} from '@carbon-labs/react-charts';
import {
  StatusCard,
  StatusCardGroup,
  type StatusCardFreshnessState,
} from '../index';
import {
  CRITICAL,
  PAUSED,
  STATUS_CARD_FEEDS,
  forecastPlot,
  type StatusCardFeed,
  type StatusCardFixture,
} from '../__fixtures__';
import mdx from './StatusCard.mdx';

const FEEDS = Object.keys(STATUS_CARD_FEEDS) as StatusCardFeed[];

/** The moment of a feed each freshness shows. */
const MOMENT: Record<Exclude<StatusCardFreshnessState, 'paused'>, number> = {
  live: 1,
  stale: 3,
  failed: 4,
};

/** A standing's words, for the story that changes it at the same reading. */
const STANDING = {
  success: { kind: 'success', label: 'Projected good' },
  warning: { kind: 'warning', label: 'Projected warning' },
  danger: { kind: 'danger', label: 'Projected critical' },
} as const;

interface CardArgs {
  feed: StatusCardFeed;
  /** The feed's moment, 0 to 5. */
  moment: number;
  /** One reading later. */
  live: boolean;
  size: ChartSize;
  state: ChartState;
  theme: 'page' | 'light' | 'dark' | 'inverse';
  actions: boolean;
  width?: ChartWidth;
  /** A fixture in the feed's place. */
  fixture?: StatusCardFixture;
  /** The forecast plot at this many readings, in the feed's place; one more appends a reading. */
  reading?: number;
  /** A standing in the forecast plot's own place, at the same reading. */
  standing?: 'success' | 'warning' | 'danger';
}

/**
 * A feed's card at a moment; "live update" shows the next moment, and the
 * pill pauses and resumes the feed.
 *
 * @param args The story's args.
 * @returns The card.
 */
function FeedCard({
  feed,
  moment,
  live,
  size,
  state,
  theme,
  actions,
  width,
  fixture: given,
  reading,
  standing,
}: CardArgs) {
  const [paused, setPaused] = React.useState(false);
  // Each reading the control has stepped through keeps its pip.
  const [seen, setSeen] = React.useState<number[]>([]);
  if (reading != null && !seen.includes(reading)) {
    setSeen([...seen, reading]);
  }
  const plot = reading == null ? null : forecastPlot(reading, seen);
  const fixture =
    plot && standing && plot.forecast
      ? {
          ...plot,
          forecast: {
            ...plot.forecast,
            status: STANDING[standing],
            crossing:
              standing === 'warning' ? plot.forecast.crossing : undefined,
          },
        }
      : (plot ?? given);
  const moments = STATUS_CARD_FEEDS[feed];
  const at = Math.min(moments.length - 1, moment + (live ? 1 : 0));
  const shown = fixture ?? moments[at];
  const freshness =
    paused && !fixture
      ? { ...PAUSED.freshness, onAction: () => setPaused(false) }
      : { ...shown.freshness, onAction: () => setPaused((p) => !p) };
  return (
    <StatusCard
      {...shown}
      freshness={freshness}
      size={size}
      state={state}
      theme={theme}
      width={width}
      overflowActions={[
        { id: 'export', itemText: 'Export data' },
        { id: 'hide', itemText: 'Hide card' },
      ]}
      actions={
        actions ? [{ label: 'Open details' }, { label: 'Mute' }] : undefined
      }
    />
  );
}

export default {
  title: 'V12/StatusCard',
  component: StatusCard,
  tags: ['alpha'],
  parameters: {
    docs: {
      page: mdx,
    },
    v12: {
      motion: [
        'duration-fast-01',
        'duration-fast-02',
        'duration-moderate-01',
        'duration-moderate-02',
        'easing-standard-productive',
        'easing-entrance-productive',
        'easing-exit-productive',
      ],
      reduced: {
        'duration-fast-01': 'at-once',
        'duration-fast-02': 'at-once',
        'duration-moderate-01': 'shorter-clock',
        'duration-moderate-02': 'shorter-clock',
        'easing-standard-productive': 'at-once',
        'easing-entrance-productive': 'at-once',
        'easing-exit-productive': 'at-once',
      },
      states: ['rest', 'live-update', 'loading', 'empty', 'error'],
    },
  },
  argTypes: {
    feed: { control: 'select', options: FEEDS },
    moment: { control: { type: 'range', min: 0, max: 5, step: 1 } },
    live: { control: 'boolean', name: 'live update' },
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] },
    state: {
      control: 'inline-radio',
      options: ['ready', 'loading', 'empty', 'error'],
    },
    theme: {
      control: 'inline-radio',
      options: ['page', 'light', 'dark', 'inverse'],
    },
    actions: { control: 'boolean' },
    width: { control: 'inline-radio', options: ['fixed', 'fill'] },
    fixture: { table: { disable: true } },
    reading: {
      control: { type: 'range', min: 4, max: 23, step: 1 },
      name: 'new reading',
    },
    standing: {
      control: 'inline-radio',
      options: ['success', 'warning', 'danger'],
    },
  },
  args: {
    feed: FEEDS[0],
    moment: 1,
    live: false,
    size: 'sm',
    state: 'ready',
    theme: 'page',
    actions: false,
  },
  render: (args: CardArgs) => <FeedCard {...args} />,
};

/** The error rate: its strip, its meter, its status and its freshness. "Live update" brings the next reading. */
export const Default = {};

/** Good: under the target. */
export const Success = { args: { moment: 0 } };

/** Warning: near the limit. */
export const Warning = { args: { moment: 2 } };

/** Critical: past the limit. */
export const Danger = { args: { fixture: CRITICAL } };

/** Live: readings arrive on time. */
export const Live = { args: { moment: MOMENT.live } };

/** Stale: the latest reading is late; its slots are outlined at the held value. */
export const Stale = { args: { moment: MOMENT.stale } };

/** Failed: the source stopped answering. */
export const Failed = { args: { moment: MOMENT.failed } };

/** Paused: updates are held. */
export const Paused = { args: { fixture: PAUSED } };

/** The 380 card. */
export const Small = { args: { size: 'sm' } };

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

/** The 405 summary card. */
export const Medium = { args: { size: 'md' } };

/** The 640 card, with its buttons. */
export const Large = { args: { size: 'lg', actions: true } };

/** Loading: the kit's skeleton. */
export const Loading = { args: { state: 'loading' } };

/** No data. */
export const Empty = { args: { state: 'empty' } };

/** The data couldn't be read. */
export const LoadError = { args: { state: 'error', moment: 4 } };

/** The value against a target and a limit, and where it is heading. */
export const WithMeter = { args: { feed: 'Storage used' } };

/** The projection's standing under the status line: it reaches the limit within the hour. */
export const WithForecast = { args: { feed: 'Storage used', moment: 5 } };

/** The forecast plot at Good: the readings, the projection under the limit, a pip per kept reading. "New reading" appends one. */
export const WithForecastPlot = { args: { reading: 9, size: 'lg' } };

/** Warning: the projection crosses the limit within the hour; the crossing says when. */
export const ForecastPlotWarning = { args: { reading: 15, size: 'lg' } };

/** Critical: over the limit. */
export const ForecastPlotCritical = { args: { reading: 21, size: 'lg' } };

/** A new standing at the same reading: the latest pip cuts to its shape and pops, the dots change color. */
export const ForecastPlotStandingChange = {
  args: { reading: 15, size: 'lg', standing: 'warning' },
};

/** The forecast plot on the 380 card. */
export const ForecastPlotSmall = { args: { reading: 15 } };

/** Right to left: the card mirrors; the plot reads left to right. */
export const ForecastPlotRightToLeft = {
  args: { reading: 15, size: 'lg' },
  render: (args: CardArgs) => (
    <div dir="rtl">
      <FeedCard {...args} />
    </div>
  ),
};

/** The recent readings in kept slots. */
export const WithStrip = { args: { feed: 'Queue depth' } };

/** A status, a number and its freshness, with no plot. */
export const Plain = { args: { feed: 'Requests per hour' } };

/** One reading later: the number rolls, the bars and the meter move from where they are, the status changes. */
export const LiveUpdate = { args: { moment: 1, live: true } };

/** Right to left: the card mirrors; the strip and the meter read left to right. */
export const RightToLeft = {
  render: (args: CardArgs) => (
    <div dir="rtl">
      <FeedCard {...args} />
    </div>
  ),
};

/** Several cards as one group, named by its legend (as v11's TileGroup). */
export const Group = {
  render: (args: CardArgs) => (
    <StatusCardGroup legend="Service health">
      <FeedCard {...args} feed="Requests per hour" />
      <FeedCard {...args} feed="Queue depth" moment={2} />
      <FeedCard {...args} feed="Storage used" moment={3} />
    </StatusCardGroup>
  ),
};
