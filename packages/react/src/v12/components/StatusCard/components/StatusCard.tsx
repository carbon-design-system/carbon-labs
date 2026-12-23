/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import {
  forwardRef,
  useEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from 'react';
import {
  CHART_DESIGN,
  ChartCard,
  chartColorVar,
  type ChartCardProps,
} from '@carbon-labs/react-charts';
import { SkeletonRun, SwapSlot } from '@carbon-labs/react-feedback';
import { StatusIndicator } from '@carbon-labs/react-status-indicator';
import { cx, useAnnouncer } from '@carbon-labs/react-util';
import { ForecastPlot, STANDING_MARK } from './ForecastPlot';
import { FreshnessPill, freshnessText } from './FreshnessPill';
import { ReceiptStrip } from './ReceiptStrip';
import { ThresholdMeter } from './ThresholdMeter';
import type {
  StatusCardForecast,
  StatusCardFreshness,
  StatusCardMeter,
  StatusCardReadings,
  StatusCardStatus,
} from './types';
import './status-card.scss';

/* ============================================================================
 * StatusCard: a reading, its health, how fresh it is and where it stands,
 * on the chart family's card (ChartCard).
 *
 *   card       ChartCard's: the title, the metric and its delta, the
 *              headline and description, the buttons, the overflow menu,
 *              the sizes, the theme, and the loading, empty and error states
 *   status     the health, in the card's status line: a mark of the kind's
 *              own shape, its label, and `stamp`, when the data was read
 *   freshness  a pill at the header's end, after the overflow menu (the
 *              card's `headerActions`): live, stale, failed or paused
 *   readings   the receipt strip: the recent readings in kept slots
 *   meter      the value against a target and a threshold
 *   forecast   where the value is heading. With `points`, the forecast
 *              plot: the readings, their projection, the limit and a pip
 *              per reading. Without, a row under the status line: the
 *              projection's standing as a mark and a label, and when
 *   direction  the card mirrors; the plot, the strip and the meter read left
 *              to right
 *   motion     the number rolls (ChartCard); the status mark cuts and pops,
 *              the pill's word and the card's sentences leave, then the new
 *              ones come in; the meter's bar and the strip's bars move from
 *              where they are. Reduced: fades in place on the reduced clock,
 *              or at once. None: at once
 *   a11y       a group named by its title; a new freshness is announced
 *              politely, once per state
 * ========================================================================== */

/** The parts' heights and the gap between them, px. */
const PART = {
  plot: 160,
  plotLarge: 236,
  strip: 76,
  meter: 62,
  gap: 16,
  message: 76,
} as const;

export interface StatusCardProps extends Omit<
  ChartCardProps,
  'status' | 'footer' | 'children' | 'headerActions'
> {
  /** The health: a kind, drawn as a mark of its own shape, and its label. */
  status?: StatusCardStatus;
  /** When the data was read, as the status line shows it. */
  stamp?: string;
  /** How fresh the reading is: the pill at the header's end. */
  freshness?: StatusCardFreshness;
  /** The recent readings, one bar per slot. */
  readings?: StatusCardReadings;
  /** The value against a target and a threshold. */
  meter?: StatusCardMeter;
  /** Where the value is heading: the projection's standing, and when. */
  forecast?: StatusCardForecast;
}

/**
 * A sentence that changes in place: the old one leaves, then the new one
 * comes in.
 *
 * @param text The sentence.
 * @param swap Whether to swap it; a skeleton takes the text as it is.
 * @returns The node.
 */
function swapping(text: ReactNode, swap: boolean): ReactNode {
  return swap && typeof text === 'string' ? (
    <SwapSlot swapKey={text} fit="fill" distance={0}>
      {text}
    </SwapSlot>
  ) : (
    text
  );
}

/** A card for one reading: its health, its freshness, and the value against its limits. */
export const StatusCard = forwardRef<HTMLDivElement, StatusCardProps>(
  function StatusCard(
    {
      title,
      status,
      stamp,
      freshness,
      readings,
      meter,
      forecast,
      metric,
      format,
      headline,
      description,
      overflowActions,
      size = 'sm',
      state = 'ready',
      className,
      style,
      ...rest
    },
    ref
  ) {
    const ready = state === 'ready';
    const { announce, regions } = useAnnouncer();

    // A new freshness is said once: not as the card mounts, not as its age ticks.
    const said = useRef(freshness?.state);
    useEffect(() => {
      const was = said.current;
      said.current = freshness?.state;
      if (freshness && was !== undefined && was !== freshness.state) {
        announce(freshnessText(freshness));
      }
      // Only a new state is announced.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [freshness?.state]);

    const plotted = !!forecast?.points?.length;
    const parts = [
      plotted ? (size === 'lg' ? PART.plotLarge : PART.plot) : 0,
      readings ? PART.strip : 0,
      meter ? PART.meter : 0,
    ].filter((h) => h > 0);
    const partsHeight =
      parts.reduce((sum, h) => sum + h, 0) +
      PART.gap * Math.max(0, parts.length - 1);
    const plotHeight =
      state === 'empty' || state === 'error'
        ? Math.max(partsHeight, PART.message)
        : partsHeight;
    const c = CHART_DESIGN.color;

    return (
      <ChartCard
        {...rest}
        ref={ref}
        title={title}
        metric={metric}
        format={format}
        size={size}
        state={state}
        overflowActions={overflowActions}
        headline={swapping(headline, ready)}
        description={swapping(description, ready)}
        status={
          status
            ? { ...status, stamp }
            : stamp
              ? { kind: 'default', label: stamp }
              : undefined
        }
        className={cx(
          'cds-status-card',
          parts.length === 0 && 'cds-status-card--plain',
          !status && 'cds-status-card--stamp',
          status?.kind === 'danger' && 'cds-status-card--danger',
          className
        )}
        style={
          {
            '--cds-chart-plot-height': `${plotHeight}px`,
            '--cds-status-card-ink': chartColorVar(c.measured),
            '--cds-status-card-grid': chartColorVar(c.grid),
            '--cds-status-card-rule': chartColorVar(c.rule),
            '--cds-status-card-reference': chartColorVar(c.reference),
            '--cds-status-card-success': chartColorVar(c.success),
            '--cds-status-card-warning': chartColorVar(c.warning),
            '--cds-status-card-danger': chartColorVar(c.danger),
            '--cds-status-card-surface': chartColorVar('surface'),
            ...style,
          } as CSSProperties
        }
        headerActions={
          freshness ? <FreshnessPill freshness={freshness} /> : undefined
        }
        footer={
          <>
            {forecast && !plotted ? (
              <p className="cds-status-card__forecast">
                {state === 'loading' ? (
                  <SkeletonRun>
                    {[forecast.status.label, forecast.detail]
                      .filter(Boolean)
                      .join(' ')}
                  </SkeletonRun>
                ) : (
                  <>
                    <StatusIndicator
                      kind={STANDING_MARK[forecast.status.kind]}
                      label={forecast.status.label}
                      size="sm"
                      labelSwap="in-place"
                    />
                    {forecast.detail ? (
                      <span className="cds-status-card__forecast-detail">
                        {swapping(forecast.detail, true)}
                      </span>
                    ) : null}
                  </>
                )}
              </p>
            ) : null}
            {regions}
          </>
        }>
        <div className="cds-status-card__parts">
          {forecast && plotted ? (
            <ForecastPlot
              forecast={forecast}
              format={format}
              name={title}
              unit={metric?.unit}
            />
          ) : null}
          {readings ? (
            <ReceiptStrip readings={readings} format={format} />
          ) : null}
          {meter ? (
            <ThresholdMeter meter={meter} format={format} name={title} />
          ) : null}
        </div>
      </ChartCard>
    );
  }
);
StatusCard.displayName = 'StatusCard';
