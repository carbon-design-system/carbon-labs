/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React, { useRef, useState } from 'react';
import { Button } from '@carbon-labs/react-button';
import { usePrefersReducedMotion } from '@carbon-labs/v12-motion';
import { reflowKey, useListReflow } from '../index';
import mdx from './ListReflow.mdx';

export default {
  title: 'V12/ListReflow',
  tags: ['alpha'],
  parameters: {
    docs: {
      page: mdx,
    },
    v12: {
      motion: ['relayout'],
      reduced: { relayout: 'shorter-clock' },
      states: ['rest'],
    },
  },
};

const MODES = [
  { mode: 'sequence', note: 'out, then the moves, then in' },
  { mode: 'carry', note: 'one strip, traveling together' },
] as const;

/** One row of items in one mode. The items are the parent's, so both modes play the same change. */
function Row({
  mode,
  note,
  items,
}: {
  mode: 'sequence' | 'carry';
  note: string;
  items: string[];
}) {
  const root = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();
  useListReflow(root, { key: items.join(' '), mode, reduced });
  return (
    <div style={{ display: 'grid', gap: 8, alignContent: 'start' }}>
      <div>
        <strong>{mode}</strong>
        <span
          style={{ marginInlineStart: 8, color: 'var(--cds-text-secondary)' }}>
          {note}
        </span>
      </div>
      <div
        ref={root}
        style={{
          display: 'flex',
          gap: '0.5rem',
          minBlockSize: 40,
          alignItems: 'center',
        }}>
        {items.map((item) => (
          <span
            key={item}
            {...reflowKey(item)}
            style={{
              padding: '0.5rem 1rem',
              border: '1px solid var(--cds-border-subtle)',
              background: 'var(--cds-layer-01)',
            }}>
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Both modes play the same change: an item is added, removed or swapped. */
export const Default = {
  render: function ListReflowStory() {
    const [items, setItems] = useState(['1', '2', '3', '4']);
    const [next, setNext] = useState(5);
    const fresh = () => {
      setNext((n) => n + 1);
      return String(next);
    };
    return (
      <div style={{ display: 'grid', gap: 16 }}>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <Button
            size="sm"
            kind="secondary"
            onClick={() => setItems((list) => [fresh(), ...list])}>
            Add
          </Button>
          <Button
            size="sm"
            kind="secondary"
            disabled={items.length < 2}
            onClick={() => setItems((list) => list.slice(1))}>
            Remove
          </Button>
          <Button
            size="sm"
            kind="secondary"
            disabled={items.length < 2}
            onClick={() =>
              setItems((list) => [list[0] ?? '', fresh(), ...list.slice(2)])
            }>
            Swap
          </Button>
        </div>
        <div
          style={{
            display: 'grid',
            gap: 24,
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          }}>
          {MODES.map((m) => (
            <Row key={m.mode} {...m} items={items} />
          ))}
        </div>
      </div>
    );
  },
};
