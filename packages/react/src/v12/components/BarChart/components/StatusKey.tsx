/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import type React from 'react';

import { chartKindColor } from '@carbon-labs/react-charts';
import { statusShape, type BarStatus } from './status';
import type { BarLabels } from './types';

/** Each status on the plot: its shape, its color and its word. */
export function StatusKey({
  statuses,
  words,
  edge,
}: {
  statuses: readonly BarStatus[];
  words: BarLabels;
  /** Each status's outline, where its color alone is faint. */
  edge: (status: BarStatus) => string | undefined;
}) {
  return (
    <ul className="cds-bar-chart__statuses" aria-label={words.status}>
      {statuses.map((status) => {
        const { shape } = statusShape(status, 4, 4, 3) as {
          shape: { points?: number[][]; r?: number };
        };
        // A property, not a fill, so forced colors can take the shape over.
        const style = {
          '--cds-bar-status-color': chartKindColor(status),
          '--cds-bar-status-edge': edge(status),
        } as React.CSSProperties;
        return (
          <li key={status} data-status={status} style={style}>
            <svg width="8" height="8" aria-hidden="true" overflow="visible">
              {shape.points ? (
                <polygon points={shape.points.join(' ')} />
              ) : (
                <circle cx="4" cy="4" r={shape.r} />
              )}
            </svg>
            {words[status]}
          </li>
        );
      })}
    </ul>
  );
}
