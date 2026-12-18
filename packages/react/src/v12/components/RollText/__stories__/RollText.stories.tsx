/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@carbon-labs/react-button';
import { RollText } from '../index';
import mdx from './RollText.mdx';

export default {
  title: 'V12/RollText',
  component: RollText,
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
      ],
      reduced: {
        'duration-moderate-01': 'at-once',
        'easing-standard-productive': 'at-once',
        'easing-entrance-productive': 'at-once',
      },
      states: ['rest'],
    },
  },
};

const CELLS: {
  label: string;
  text: (n: number) => string;
  props: Record<string, unknown>;
}[] = [
  { label: 'vertical', text: String, props: {} },
  { label: 'horizontal', text: String, props: { direction: 'horizontal' } },
  { label: 'continuous', text: String, props: { continuous: true } },
  {
    label: 'a count and its label',
    text: (n) => `${n} ${n === 1 ? 'item' : 'items'}`,
    props: {},
  },
  { label: 'tone="ai"', text: String, props: { tone: 'ai' } },
];

/** One count drives every cell. Down and Up step it; Run steps it eight times in a burst, which only `continuous` rolls as one motion. */
function Counters() {
  const [n, setN] = useState(12);
  const run = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (run.current != null) window.clearInterval(run.current);
    },
    []
  );
  const burst = () => {
    if (run.current != null) window.clearInterval(run.current);
    let left = 8;
    run.current = window.setInterval(() => {
      setN((v) => v + 1);
      left -= 1;
      if (left === 0 && run.current != null) {
        window.clearInterval(run.current);
        run.current = null;
      }
    }, 70);
  };
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div style={{ display: 'flex', gap: 8 }}>
        <Button kind="secondary" size="sm" onClick={() => setN((v) => v - 1)}>
          Down
        </Button>
        <Button kind="secondary" size="sm" onClick={() => setN((v) => v + 1)}>
          Up
        </Button>
        <Button kind="secondary" size="sm" onClick={burst}>
          Run
        </Button>
      </div>
      <div
        style={{
          display: 'grid',
          gap: 16,
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
        }}>
        {CELLS.map((c) => (
          <div key={c.label} style={{ display: 'grid', gap: 4 }}>
            <code style={{ fontSize: 12 }}>{c.label}</code>
            <span style={{ fontSize: '1.75rem' }}>
              <RollText text={c.text(n)} order={n} {...c.props} />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** A count that rolls up or down a step at a time, in each way the text can roll. */
export const Default = {
  render: () => <Counters />,
};
