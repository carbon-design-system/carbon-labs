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
import { DotMatrix, type DotMatrixHandle } from '../index';
import mdx from './DotMatrix.mdx';

const SET = CHART_FIXTURES.dotMatrix.dotMatrix;

interface MatrixArgs {
  size: ChartSize;
  state: ChartState;
  theme: 'page' | 'light' | 'dark' | 'inverse';
  /** One reading later. */
  live: boolean;
  /** Every column measured: no rule, no projected dots. */
  measured: boolean;
}

/**
 * The matrix in a chart card, with the card's two buttons: one replays the
 * entrance, one brings the next reading.
 *
 * @param args The story's args.
 * @param args.size The card's size.
 * @param args.state The card's state.
 * @param args.theme The theme zone the card sits in.
 * @param args.live Whether the next reading is showing.
 * @param args.measured Whether every column is measured.
 * @returns The card.
 */
function MatrixCard({ size, state, theme, live, measured }: MatrixArgs) {
  const plot = useRef<DotMatrixHandle>(null);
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
      <DotMatrix
        ref={plot}
        rows={data.rows}
        columns={data.columns}
        cells={data.cells}
        now={measured ? undefined : data.now}
        format={format}
        state={state}
        label={`${SET.title}: ${data.rows.length} days by ${data.columns.length} weeks`}
      />
    </ChartCard>
  );
}

export default {
  title: 'V12/DotMatrix',
  component: DotMatrix,
  tags: ['alpha'],
  parameters: {
    docs: {
      page: mdx,
    },
    v12: {
      motion: [
        'duration-slow-01',
        'duration-moderate-01',
        'duration-moderate-02',
        'easing-standard-productive',
        'easing-entrance-productive',
      ],
      reduced: {
        'duration-slow-01': 'shorter-clock',
        'duration-moderate-01': 'shorter-clock',
        'duration-moderate-02': 'shorter-clock',
        'easing-standard-productive': 'at-once',
        'easing-entrance-productive': 'at-once',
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
    measured: { control: 'boolean', name: 'every column measured' },
  },
  args: {
    size: 'sm',
    state: 'ready',
    theme: 'page',
    live: false,
    measured: false,
  },
  render: (args: MatrixArgs) => <MatrixCard {...args} />,
};

/** Sign-ins by weekday and week: four weeks measured, then two projected. Point at a cell, or Tab to the plot and use the arrow keys. */
export const Default = {};

/** The 405 summary card: the plot runs to the card's edges. */
export const Medium = { args: { size: 'md' } };

/** The 640 card: twelve weeks, seven of them measured. */
export const Large = { args: { size: 'lg' } };

/** One reading later: the rule moves on, and the week that was projected is measured. */
export const LiveUpdate = { args: { live: true } };

/** Every column measured: no rule, no projected dots. */
export const AllMeasured = { args: { measured: true } };

/** Loading: the lane's skeleton, the plot as a block. */
export const Loading = { args: { state: 'loading' } };

/** No data: a message in the plot's place. */
export const Empty = { args: { state: 'empty' } };

/** The data couldn't be read: a message in the plot's place. */
export const LoadError = { args: { state: 'error' } };

/** On the dark theme. */
export const Dark = { args: { theme: 'dark' } };
