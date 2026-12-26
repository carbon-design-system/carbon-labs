/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React, { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ChartCard } from '@carbon-labs/react-charts';
import { StatusCard } from '@carbon-labs/react-status-card';
import { CardGrid, type CardGridProps } from '../index';
import mdx from './CardGrid.mdx';

// A card grid is layout: it has no motion, and reduced motion changes nothing.
export default {
  title: 'V12/CardGrid',
  component: CardGrid,
  tags: ['alpha'],
  parameters: {
    docs: {
      page: mdx,
    },
    v12: { motion: [], reduced: {}, states: ['rest'] },
  },
  argTypes: {
    minColumn: { control: 'text' },
    maxColumns: { control: { type: 'number', min: 1, max: 6 } },
    gap: {
      control: 'inline-radio',
      options: ['01', '02', '03', '04', '05', '06', '07', '08', '09'],
    },
    children: { control: false },
  },
  args: { minColumn: '16rem', maxColumns: 4, gap: '05' },
};

const BODY = [
  'Requests are up this week.',
  'Latency held within its limit across every region, with one short spike on Tuesday that cleared by the next reading.',
  'Errors fell.',
  'Storage is projected to cross its limit in eleven days at the current rate of growth.',
  'Spend is on budget.',
  'Two jobs are waiting for a worker.',
  'Nothing changed.',
  'The deploy finished, and the canary has been healthy for an hour with no change in error rate.',
  'Queue depth is normal.',
  'Cache hit rate is 91%.',
  'Three alerts were muted.',
  'Backups ran on schedule.',
];

const card: CSSProperties = {
  boxSizing: 'border-box',
  padding: 16,
  background: 'var(--cds-layer-01, #f4f4f4)',
  boxShadow: 'inset 0 0 0 1px var(--cds-border-subtle-01, #c6c6c6)',
  borderRadius: 8,
};

/** A card with a title and a sentence, a row's other cards as tall as the longest. */
function Plain({ index }: { index: number }) {
  return (
    <div style={card}>
      <strong>Card {index + 1}</strong>
      <p style={{ margin: '8px 0 0' }}>{BODY[index % BODY.length]}</p>
    </div>
  );
}

/** How many columns the grid has now, read from the grid itself. */
function Readout({ target }: { target: React.RefObject<HTMLElement | null> }) {
  const [text, setText] = useState('');
  useEffect(() => {
    const el = target.current;
    if (!el) {
      return;
    }
    const read = () =>
      setText(`${el.getAttribute('data-columns') ?? 'CSS'} columns`);
    read();
    const watch = new MutationObserver(read);
    watch.observe(el, { attributes: true, attributeFilter: ['data-columns'] });
    return () => watch.disconnect();
  }, [target]);
  return (
    <p style={{ margin: '0 0 8px', fontSize: 12 }} aria-live="off">
      {text}
    </p>
  );
}

/**
 * A grid in a column of a width the story sets, with its columns named.
 *
 * @param props The grid's props, and the count and width.
 * @returns The grid.
 */
function Demo({
  count,
  width,
  ...grid
}: CardGridProps & { count: number; width: number }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div style={{ inlineSize: width, maxInlineSize: '100%' }}>
      <Readout target={ref} />
      <CardGrid ref={ref} {...grid}>
        {Array.from({ length: count }, (_, i) => (
          <Plain key={i} index={i} />
        ))}
      </CardGrid>
    </div>
  );
}

type DemoArgs = CardGridProps & { count: number; width: number };

/** The columns come from the grid's own width: change the width, or the count of cards. */
export const Default = {
  args: { count: 6, width: 960 },
  argTypes: {
    count: { control: { type: 'range', min: 1, max: 12, step: 1 } },
    width: { control: { type: 'range', min: 240, max: 1400, step: 10 } },
  },
  render: (args: DemoArgs) => <Demo {...args} />,
};

/** Four cards are 2 + 2, not 3 + 1; five are 3 + 2; at two columns an odd count's last card spans the row. */
export const NoOrphan = {
  args: { minColumn: '16rem', maxColumns: 4 },
  render: (args: CardGridProps) => (
    // The track may shrink: an `auto` one takes the widest demo's own width,
    // so none narrows with the page.
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1fr)',
        gap: 32,
      }}>
      {[
        [4, 960, '4 cards, three columns fit'],
        [5, 1280, '5 cards, four columns fit'],
        [3, 560, '3 cards, two columns fit'],
        [7, 560, '7 cards, two columns fit'],
      ].map(([count, width, label]) => (
        <div key={label as string}>
          <p style={{ margin: '0 0 8px', fontWeight: 600 }}>{label}</p>
          <Demo {...args} count={count as number} width={width as number} />
        </div>
      ))}
    </div>
  ),
};

/** `data-span` takes columns: 2 here, a grid with fewer columns gives the card its row. */
export const Spans = {
  args: { width: 960 },
  argTypes: { width: { control: { type: 'range', min: 240, max: 1400 } } },
  render: ({ width, ...args }: CardGridProps & { width: number }) => (
    <div style={{ inlineSize: width, maxInlineSize: '100%' }}>
      <CardGrid {...args}>
        <div style={card} data-span="2">
          <strong>Wide card</strong>
          <p style={{ margin: '8px 0 0' }}>{BODY[1]}</p>
        </div>
        <Plain index={2} />
        <Plain index={3} />
        <Plain index={4} />
        <div style={card} data-span="2">
          <strong>Wide card</strong>
          <p style={{ margin: '8px 0 0' }}>{BODY[7]}</p>
        </div>
      </CardGrid>
    </div>
  ),
};

/** Chart and status cards that fill their columns (`width="fill"`), each as tall as its row. */
export const ChartCards = {
  args: { minColumn: '20rem', maxColumns: 3, width: 1200 },
  argTypes: { width: { control: { type: 'range', min: 320, max: 1600 } } },
  render: ({ width, ...args }: CardGridProps & { width: number }) => (
    <div style={{ inlineSize: width, maxInlineSize: '100%' }}>
      <CardGrid {...args}>
        <ChartCard
          title="Requests"
          width="fill"
          metric={{ value: 14750, unit: 'per hour' }}
          delta={{ value: 8.1, unit: '%', direction: 'up', kind: 'success' }}
          headline="Traffic is up this week">
          <svg
            width="100%"
            height="100%"
            role="img"
            aria-label="Requests over time"
          />
        </ChartCard>
        <StatusCard
          title="Error rate"
          width="fill"
          metric={{ value: 0.4, unit: '%' }}
          status={{ kind: 'success', label: 'Within limits' }}
          stamp="9:40 AM"
          headline="Errors fell to a third of last week's."
          description="Across every region; the limit is 1%."
        />
        <ChartCard
          title="Latency"
          width="fill"
          metric={{ value: 378, unit: 'ms p95' }}
          headline="Latency held within its limit"
          description="Across every region, with one short spike on Tuesday that cleared by the next reading.">
          <svg
            width="100%"
            height="100%"
            role="img"
            aria-label="Latency over time"
          />
        </ChartCard>
        <ChartCard
          title="Storage"
          width="fill"
          metric={{ value: 71, unit: '% used' }}>
          <svg
            width="100%"
            height="100%"
            role="img"
            aria-label="Storage over time"
          />
        </ChartCard>
      </CardGrid>
    </div>
  ),
};
