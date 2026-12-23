/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import { useEffect, useRef } from 'react';
import {
  StatusIndicator,
  type StatusIndicatorKind,
} from '@carbon-labs/react-status-indicator';
import { ThemeZone } from '@carbon-labs/react-theme-zone';
import { cx, useLevelGetter } from '@carbon-labs/react-util';
import { attachRollover, useFeedbackMotion } from '@carbon-labs/v12-motion';
import type { StatusCardFreshness, StatusCardFreshnessState } from './types';

/* ============================================================================
 * The freshness pill: how recent the reading is, not its health.
 *
 *   surface   a pill in the theme opposite the card's (ThemeZone)
 *   content   the lane's StatusIndicator: each state its own mark (a check,
 *             a warning, an error, a pause) and its word, the reading's age
 *             after it
 *   control   with `onAction` it is a button on the rollover standard, named
 *             by its words and what a press does; without, plain text
 *   motion    a new state cuts to its mark, which pops once; the word leaves,
 *             then the new one comes in, in place; the pill's width follows
 *             with the in, by its travel. Reduced and none: at once
 *             (StatusIndicator's)
 * ========================================================================== */

/** Each state's mark. */
const MARK: Record<StatusCardFreshnessState, StatusIndicatorKind> = {
  live: 'success',
  stale: 'warning',
  failed: 'error',
  paused: 'paused',
};

/** Each state's word, unless the card gives its own. */
export const FRESHNESS_LABEL: Record<StatusCardFreshnessState, string> = {
  live: 'Live',
  stale: 'Stale',
  failed: 'Failed',
  paused: 'Paused',
};

/**
 * The freshness as one line of text: "Stale, 14 min".
 *
 * @param freshness The freshness.
 * @returns The line.
 */
export function freshnessText(freshness: StatusCardFreshness): string {
  const label = freshness.label ?? FRESHNESS_LABEL[freshness.state];
  return freshness.age ? `${label}, ${freshness.age}` : label;
}

/** The pill at the card's top: a mark and a word for how fresh the reading is. */
export function FreshnessPill({
  freshness,
}: {
  freshness: StatusCardFreshness;
}) {
  const { state, age, onAction, actionLabel } = freshness;
  const label = freshness.label ?? FRESHNESS_LABEL[state];
  const zoneRef = useRef<HTMLElement>(null);
  const { timeScale } = useFeedbackMotion();
  const level = useLevelGetter();
  const control = onAction != null;

  useEffect(() => {
    const zone = zoneRef.current;
    if (!zone || !control) {
      return;
    }
    return attachRollover(zone, {
      selector: '.cds-status-card__pill--control',
      timeScale,
      level: () => level(zone),
    });
  }, [control, timeScale, level]);

  const content = (
    <StatusIndicator
      kind={MARK[state]}
      label={age ? `${label} · ${age}` : label}
      size="sm"
      labelSwap="in-place"
    />
  );
  const className = cx(
    'cds-status-card__pill',
    control && 'cds-status-card__pill--control'
  );
  return (
    <ThemeZone
      ref={zoneRef}
      as="span"
      theme="inverse"
      className="cds-status-card__pill-zone">
      {control ? (
        <button
          type="button"
          className={className}
          data-freshness={state}
          aria-label={[freshnessText(freshness), actionLabel]
            .filter(Boolean)
            .join('. ')}
          onClick={onAction}>
          {content}
        </button>
      ) : (
        <span className={className} data-freshness={state}>
          {content}
        </span>
      )}
    </ThemeZone>
  );
}
