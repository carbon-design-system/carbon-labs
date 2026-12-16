/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Demo data for the status card: a reading every 10 minutes from a fixed
// clock, so it is the same on every run. Each feed is a list of moments, one
// after another, for a story to step through.

import type {
  ChartDelta,
  ChartFormat,
  ChartMetric,
} from '@carbon-labs/react-charts';
import type {
  StatusCardForecast,
  StatusCardFreshness,
  StatusCardMeter,
  StatusCardReadings,
  StatusCardStatus,
} from '../components/types';

/** What a status card shows at one moment. */
export interface StatusCardFixture {
  title: string;
  metric: ChartMetric;
  delta?: ChartDelta;
  format: ChartFormat;
  status: StatusCardStatus;
  stamp: string;
  freshness: StatusCardFreshness;
  headline: string;
  description: string;
  readings?: StatusCardReadings;
  meter?: StatusCardMeter;
  forecast?: StatusCardForecast;
}

const MINUTE = 60_000;
const CADENCE = 10 * MINUTE;
/** Monday, January 12, 2026, 09:00 UTC. */
const ORIGIN = Date.UTC(2026, 0, 12, 9);
const SLOTS = 18;

const CLOCK = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'UTC',
});

/**
 * The time of reading `i`, as a card writes it.
 *
 * @param i The reading.
 * @returns The time.
 */
const clock = (i: number): string => CLOCK.format(ORIGIN + i * CADENCE);

/**
 * A number to one decimal.
 *
 * @param n The number.
 * @returns It, rounded.
 */
const round = (n: number): number => Math.round(n * 10) / 10;

/** What each health says on a card. */
const HEALTH: Record<StatusCardStatus['kind'], StatusCardStatus> = {
  success: { kind: 'success', label: 'Good' },
  warning: { kind: 'warning', label: 'Warning' },
  danger: { kind: 'danger', label: 'Critical' },
};

/** A feed's arrival: how many readings are in, and how late the next one is. */
interface Arrival {
  count: number;
  overdue: number;
  paused?: boolean;
}

/** A measure a feed reads: its values, its limits and its words. */
interface Measure {
  title: string;
  unit: string;
  format: ChartFormat;
  decimals?: number;
  valueAt: (i: number) => number;
  /** The strip's full height. */
  max?: number;
  target?: number;
  limit?: number;
  meterMax?: number;
  /** The climb per reading, which the projection follows. */
  trend?: number;
  rising: string;
  steady: string;
}

/**
 * The freshness for an arrival.
 *
 * @param arrival The arrival.
 * @returns The pill's data.
 */
function freshnessOf({ overdue, paused }: Arrival): StatusCardFreshness {
  if (paused) {
    return { state: 'paused', actionLabel: 'Resume updates' };
  }
  if (overdue >= 4) {
    return { state: 'failed', actionLabel: 'Retry now' };
  }
  if (overdue > 0) {
    return {
      state: 'stale',
      age: `${overdue * 10 + 5} min`,
      actionLabel: 'Pause updates',
    };
  }
  return { state: 'live', actionLabel: 'Pause updates' };
}

/**
 * Where a value is heading at its trend: over the limit, reaching it within
 * the hour, or clear of it.
 *
 * @param measure The measure.
 * @param last The last reading.
 * @param count How many readings are in.
 * @returns The forecast, or none for a measure with no limit.
 */
function forecastOf(
  measure: Measure,
  last: number,
  count: number
): StatusCardForecast | undefined {
  if (measure.limit == null || measure.trend == null) {
    return undefined;
  }
  if (last >= measure.limit) {
    return {
      status: { kind: 'danger', label: 'Projected critical' },
      detail: 'Over the limit now',
    };
  }
  const steps = Math.ceil((measure.limit - last) / measure.trend);
  return steps <= 6
    ? {
        status: { kind: 'warning', label: 'Projected warning' },
        detail: `Reaches the limit at ${clock(count - 1 + steps)}`,
      }
    : {
        status: { kind: 'success', label: 'Projected good' },
        detail: 'Under the limit for the next hour',
      };
}

/** What each freshness says under the headline. */
const FRESHNESS_TEXT: Record<StatusCardFreshness['state'], string> = {
  live: 'A reading arrives every 10 minutes.',
  stale: 'The latest reading is late. The card shows the last one received.',
  failed: 'The source stopped answering. The value is the last one received.',
  paused: 'Updates are paused. The value is the last one received.',
};

/**
 * One moment of a feed.
 *
 * @param measure What the feed reads.
 * @param arrival How many readings are in.
 * @param parts Which parts the card shows.
 * @returns The card's data.
 */
function moment(
  measure: Measure,
  arrival: Arrival,
  parts: { readings: boolean; meter: boolean; forecast?: boolean }
): StatusCardFixture {
  const values = Array.from({ length: arrival.count }, (_, i) =>
    measure.valueAt(i)
  );
  const last = values[values.length - 1];
  const before = values[values.length - 2];
  const change = round(((last - before) / before) * 100);
  const kind: StatusCardStatus['kind'] =
    measure.limit == null || last < measure.limit * 0.85
      ? 'success'
      : last < measure.limit
        ? 'warning'
        : 'danger';
  const freshness = freshnessOf(arrival);
  return {
    title: measure.title,
    metric: { value: last, unit: measure.unit, decimals: measure.decimals },
    delta: {
      value: Math.abs(change),
      unit: '%',
      direction: change >= 0 ? 'up' : 'down',
      kind: kind === 'success' ? 'default' : kind,
    },
    format: measure.format,
    status: HEALTH[kind],
    stamp: `Last reading ${clock(arrival.count - 1)}`,
    freshness,
    headline: kind === 'success' ? measure.steady : measure.rising,
    description: FRESHNESS_TEXT[freshness.state],
    readings: parts.readings
      ? {
          values,
          slots: SLOTS,
          max: measure.max,
          overdue: arrival.overdue,
          startLabel: clock(0),
          endLabel: clock(SLOTS - 1),
        }
      : undefined,
    forecast: parts.forecast
      ? forecastOf(measure, last, arrival.count)
      : undefined,
    meter:
      parts.meter && measure.limit != null
        ? {
            value: last,
            max: measure.meterMax,
            target:
              measure.target == null
                ? undefined
                : { value: measure.target, label: 'Target' },
            threshold: { value: measure.limit, label: 'Limit' },
          }
        : undefined,
  };
}

const ERROR_RATE: Measure = {
  title: 'Error rate',
  unit: 'per 1,000 requests',
  format: { value: { maximumFractionDigits: 1 }, locale: 'en-US' },
  decimals: 1,
  valueAt: (i) => round(52 + i * 1.8 + Math.sin(i) * 1.2),
  max: 100,
  target: 60,
  limit: 85,
  meterMax: 100,
  trend: 1.8,
  rising: 'Errors are climbing toward the limit',
  steady: 'Errors are under the target',
};

const STORAGE: Measure = {
  title: 'Storage used',
  unit: '%',
  format: { value: { maximumFractionDigits: 0 }, locale: 'en-US' },
  valueAt: (i) => Math.round(40 + i * 2.6),
  max: 100,
  target: 60,
  limit: 90,
  meterMax: 100,
  trend: 2.6,
  rising: 'Storage is filling faster than planned',
  steady: 'Storage has room to spare',
};

const QUEUE: Measure = {
  title: 'Queue depth',
  unit: 'jobs',
  format: { value: { maximumFractionDigits: 0 }, locale: 'en-US' },
  valueAt: (i) => Math.round(180 + Math.sin(i / 2) * 60 + i * 4),
  max: 320,
  rising: 'The queue is growing',
  steady: 'The queue is keeping up',
};

const REQUESTS: Measure = {
  title: 'Requests per hour',
  unit: 'requests',
  format: {
    value: { notation: 'compact', maximumFractionDigits: 1 },
    locale: 'en-US',
  },
  valueAt: (i) => Math.round(12400 + i * 310 + Math.cos(i) * 420),
  rising: 'Traffic is up on the hour',
  steady: 'Traffic is steady',
};

/** A feed as it goes: live, a reading later, late, stopped, then back with the missed readings. */
const ARRIVALS: Arrival[] = [
  { count: 6, overdue: 0 },
  { count: 12, overdue: 0 },
  { count: 13, overdue: 0 },
  { count: 13, overdue: 2 },
  { count: 13, overdue: 4 },
  { count: 18, overdue: 0 },
];

/**
 * A measure's moments, in order.
 *
 * @param measure The measure.
 * @param parts Which parts its card shows.
 * @returns The moments.
 */
const feed = (
  measure: Measure,
  parts: { readings: boolean; meter: boolean; forecast?: boolean }
): StatusCardFixture[] => ARRIVALS.map((a) => moment(measure, a, parts));

/** Every feed, by what it reads. Step through a feed for a live update. */
export const STATUS_CARD_FEEDS = {
  'Error rate': feed(ERROR_RATE, { readings: true, meter: true }),
  'Storage used': feed(STORAGE, {
    readings: false,
    meter: true,
    forecast: true,
  }),
  'Queue depth': feed(QUEUE, { readings: true, meter: false }),
  'Requests per hour': feed(REQUESTS, { readings: false, meter: false }),
} as const;

/** A feed's name. */
export type StatusCardFeed = keyof typeof STATUS_CARD_FEEDS;

/** The error rate with its updates paused. */
export const PAUSED: StatusCardFixture = moment(
  ERROR_RATE,
  { count: 12, overdue: 0, paused: true },
  { readings: true, meter: true }
);

/** Storage past its limit. */
export const CRITICAL: StatusCardFixture = moment(
  STORAGE,
  { count: 21, overdue: 0 },
  { readings: false, meter: true, forecast: true }
);

/** The forecast plot's window: readings 0 to 24, 9:00 AM to 1:00 PM. */
const WINDOW = 24;
/** The readings whose pips the plot keeps, by their count. */
const KEPT = [6, 10, 14, 17, 20];

/**
 * The error rate with its forecast plot, at a count of readings: the
 * readings, the projection at the recent trend to the window's end, the
 * limit, the kept readings' pips and, at warning, the crossing.
 *
 * @param count How many readings are in, 2 to 24.
 * @param kept More readings whose pips stay, by their count: the ones a
 *   story has stepped through.
 * @returns The card's data.
 */
export function forecastPlot(
  count: number,
  kept: readonly number[] = []
): StatusCardFixture {
  const base = moment(
    ERROR_RATE,
    { count, overdue: 0 },
    { readings: false, meter: false, forecast: true }
  );
  const limit = ERROR_RATE.limit ?? 0;
  const trend = ERROR_RATE.trend ?? 0;
  const at = (i: number) => ORIGIN + i * CADENCE;
  const last = base.metric.value;
  const toLimit = (limit - last) / trend;
  const forecast = base.forecast as StatusCardForecast;
  return {
    ...base,
    format: { ...base.format, x: (x: number) => CLOCK.format(x) },
    forecast: {
      ...forecast,
      points: [
        ...Array.from({ length: count }, (_, i) => ({
          x: at(i),
          y: ERROR_RATE.valueAt(i),
        })),
        ...Array.from({ length: WINDOW - count + 1 }, (_, k) => ({
          x: at(count + k),
          y: round(last + trend * (k + 1)),
          basis: 'projected' as const,
        })),
      ],
      now: at(count - 1),
      limit: { value: limit, label: 'Limit' },
      domain: [45, 100],
      marks: [...new Set([...KEPT, ...kept])]
        .filter((n) => n < count)
        .sort((a, b) => a - b)
        .map((n) => {
          const then = forecastOf(
            ERROR_RATE,
            ERROR_RATE.valueAt(n - 1),
            n
          ) as StatusCardForecast;
          return { x: at(n - 1), status: then.status, detail: then.detail };
        }),
      crossing:
        forecast.status.kind === 'warning'
          ? {
              x: at(count - 1 + toLimit),
              label: `Crosses limit ${limit}`,
              detail: `in ${Math.round(toLimit * 10)} min`,
            }
          : undefined,
      ticks: [0, 6, 12, 18, 24].map(at),
    },
  };
}
