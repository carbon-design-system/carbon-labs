/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React, { useRef, useState } from 'react';
import {
  ChartCard,
  type ChartSize,
  type ChartState,
} from '@carbon-labs/react-charts';
import { CHART_FIXTURES } from '../../Charts/__fixtures__';
import { ConeChart, type ConeChartHandle } from '../index';
import mdx from './ConeChart.mdx';

const SET = CHART_FIXTURES.cone.cones;

interface ConeArgs {
  size: ChartSize;
  state: ChartState;
  theme: 'page' | 'light' | 'dark' | 'inverse';
  /** One reading later. */
  live: boolean;
}

/**
 * The cone chart in a chart card, with the card's two buttons: one replays
 * the entrance, one brings the next reading.
 *
 * @param args The story's args.
 * @returns The card.
 */
function ConeCard(args: ConeArgs) {
  const { size, state, theme, live } = args;
  const plot = useRef<ConeChartHandle>(null);
  const [next, setNext] = useState(false);
  // `md`, the summary card, takes the small card's data.
  const which = size === 'lg' ? 'lg' : 'sm';
  const fixture = (live || next ? SET.next : SET.sizes)[which];
  const { card, data, format } = fixture;
  return (
    <ChartCard
      title={card.eyebrow}
      metric={card.metric}
      delta={card.delta}
      format={format}
      headline={card.headline}
      description={card.body}
      status={card.status}
      actions={[
        { label: 'Replay entrance', onClick: () => plot.current?.replay() },
        {
          label: next ? 'Previous reading' : 'Next reading',
          onClick: () => setNext((v) => !v),
        },
      ]}
      overflowActions={[
        { id: 'export', itemText: 'Export data' },
        { id: 'hide', itemText: 'Hide card' },
      ]}
      overflowAriaLabel={`${card.eyebrow} options`}
      size={size}
      state={state}
      theme={theme}>
      <ConeChart
        ref={plot}
        multiples={data.multiples}
        now={data.now}
        domain={data.domain}
        format={{
          ...format,
          x: { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' },
        }}
        state={state}
        label={`${SET.title}: ${data.multiples.length} regions, each projected to a range`}
      />
    </ChartCard>
  );
}

export default {
  title: 'V12/ConeChart',
  component: ConeChart,
  tags: ['alpha'],
  parameters: {
    docs: {
      page: mdx,
    },
    v12: {
      motion: [
        'duration-slow-01',
        'duration-fast-01',
        'duration-moderate-01',
        'duration-moderate-02',
        'easing-standard-productive',
      ],
      reduced: {
        'duration-slow-01': 'shorter-clock',
        'duration-fast-01': 'shorter-clock',
        'duration-moderate-01': 'shorter-clock',
        'duration-moderate-02': 'shorter-clock',
        'easing-standard-productive': 'at-once',
      },
      states: [
        'entrance',
        'rest',
        'live-update',
        'tooltip',
        'cursor',
        'loading',
        'empty',
        'error',
      ],
    },
  },
  argTypes: {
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
  },
  args: {
    size: 'sm',
    state: 'ready',
    theme: 'page',
    live: false,
  },
  render: (args: ConeArgs) => <ConeCard {...args} />,
};

/** Headroom in six regions, each projected a few hours out. Point at a multiple, or Tab to the plot and use the arrow keys. */
export const Default = {};

/** The 405 summary card: the plot runs to the card's edges. */
export const Medium = { args: { size: 'md' } };

/** The 640 card: longer windows and a longer horizon. */
export const Large = { args: { size: 'lg' } };

/** One reading later: the window slides on, and every cone is re-seated at the new reading. */
export const LiveUpdate = { args: { live: true } };

/** Loading: the lane's skeleton, the plot as a block. */
export const Loading = { args: { state: 'loading' } };

/** No data: a message in the plot's place. */
export const Empty = { args: { state: 'empty' } };

/** The data couldn't be read: a message in the plot's place. */
export const LoadError = { args: { state: 'error' } };

/** On the dark theme. */
export const Dark = { args: { theme: 'dark' } };
