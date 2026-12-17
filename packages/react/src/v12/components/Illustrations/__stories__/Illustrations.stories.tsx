/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React from 'react';
import {
  HiddenLines,
  box,
  closed,
  hull,
  isoAt,
  keyhole,
  prism,
  ring,
  type Layer,
  type Pt,
} from '../index';
import mdx from './Illustrations.mdx';

export default {
  title: 'V12/Illustrations',
  tags: ['alpha'],
  parameters: {
    docs: {
      page: mdx,
    },
    v12: {
      motion: [],
      reduced: {},
      states: ['rest'],
    },
  },
};

const iso = isoAt(60, 78);

type Kind = 'stack' | 'prism' | 'drum' | 'keyhole';

/** The drawings, one per kind: what each builder makes. */
const KINDS: { kind: Kind; label: string; parts: string }[] = [
  { kind: 'stack', label: 'Stack', parts: 'box' },
  { kind: 'prism', label: 'Tag', parts: 'prism, ring' },
  { kind: 'drum', label: 'Drum', parts: 'ring, closed, hull' },
  { kind: 'keyhole', label: 'Lock', parts: 'box, keyhole' },
];

/** A tag's flat outline, its point toward the front-right. */
const TAG: Pt[] = [
  [-30, -22],
  [6, -22],
  [30, 0],
  [6, 22],
  [-30, 22],
];

/** The layers of each kind, back to front; a later layer hides the earlier. */
const draw = (kind: Kind): Layer[] => {
  switch (kind) {
    case 'stack':
      return [
        box(iso, [-30, 30], [-30, 30], [0, 20]),
        box(iso, [-15, 15], [-15, 15], [20, 45]),
      ];
    case 'prism': {
      const hole = ring(32, (t) =>
        iso(13 + 5 * Math.cos(t), 5 * Math.sin(t), 6)
      );
      return [...prism(iso, TAG, [0, 6]), { lines: [hole] }];
    }
    case 'drum': {
      const at = (z: number) => (t: number) =>
        iso(28 * Math.cos(t), 28 * Math.sin(t), z);
      // The near half of the foot, and the two edges where the sides turn away.
      const foot = ring(16, at(0), (-3 * Math.PI) / 4, Math.PI / 4);
      const top = ring(32, at(38));
      return [
        {
          lines: [
            foot,
            [foot[0]!, top[20]!],
            [foot[foot.length - 1]!, top[4]!],
          ],
          hides: [hull([...foot, ...top])],
        },
        { lines: [closed(top)], hides: [top] },
      ];
    }
    case 'keyhole': {
      const at = (u: number, v: number): Pt => iso(25, u, v);
      return [
        box(iso, [-25, 25], [-25, 25], [0, 40]),
        { lines: [keyhole(at, 26, 7, 17, 2.5, 4.5)] },
      ];
    }
  }
};

/** Four line drawings, each from its own builders; a later layer hides the lines behind it. */
export const Default = {
  render: () => (
    <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
      {KINDS.map(({ kind, label, parts }) => (
        <figure key={kind} style={{ margin: 0, textAlign: 'center' }}>
          <svg
            viewBox="0 0 120 120"
            width={140}
            height={140}
            fill="none"
            stroke="currentColor"
            strokeWidth={1}
            aria-label={label}
            role="img">
            <HiddenLines draw={draw} kind={kind} />
          </svg>
          <figcaption style={{ fontSize: 12 }}>
            {label}
            <br />
            <span style={{ color: 'var(--cds-text-secondary)' }}>{parts}</span>
          </figcaption>
        </figure>
      ))}
    </div>
  ),
};
