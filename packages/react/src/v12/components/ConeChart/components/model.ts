/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The data the plot draws, built once from the component's props: each
// multiple's measured readings, the point its range opens from, the range at
// the horizon and the time window and value domain it is drawn in.

import {
  formatChartNumber,
  formatChartX,
  type ChartFormat,
  type ChartKind,
  type ChartPoint,
} from '@carbon-labs/react-charts';

/** The range a multiple is projected to. */
export interface ConeRange {
  /** The bottom of the range at the horizon. */
  low: number;
  /** The top of the range at the horizon. */
  high: number;
  /**
   * The projection itself at the horizon. The range's middle by default; give
   * it where the range is cut at the domain's floor.
   */
  mid?: number;
  /**
   * The horizon's time, in the points' own unit. One reading step past the
   * last measured point by default.
   */
  at?: number;
}

/** One small multiple: a measured line, and the range it is projected to. */
export interface ConeMultiple {
  /** Names the multiple: its label, and its key through data changes. */
  label: string;
  /** The measured readings, by time. */
  points: readonly ChartPoint[];
  cone: ConeRange;
  /**
   * The multiple's status, as the data says it: `danger` marks the one that
   * needs attention, `warning` and `success` the others a status is known of.
   */
  kind?: ChartKind;
}

/** A time and a value. */
export interface Reading {
  t: number;
  v: number;
}

/** One multiple, as the plot draws it. */
export interface Region {
  /** Unique, and kept through data changes. */
  key: string;
  label: string;
  kind: ChartKind;
  /** The measured readings, up to the point the range opens from. */
  measured: readonly Reading[];
  /** The last measured reading: the range opens from it. */
  now: Reading;
  /** The range at the horizon. */
  horizon: { t: number; low: number; mid: number; high: number };
}

/** What the plot draws. */
export interface ConeModel {
  regions: readonly Region[];
  /** The lowest and highest value, shared by every multiple. */
  domain: readonly [number, number];
  /** The chart's format, read when a value or a time is written. */
  format: () => ChartFormat;
  /** The chart's words, read when they are said. */
  words: () => ConeWords;
  byKey: ReadonlyMap<string, number>;
}

/**
 * What the lines remember between data changes, so a reading that has left
 * the window slides out under the plot's clip and a new one extends out of
 * the last, instead of the line's points being replaced. It holds only what
 * the next change still needs: the readings of the window before.
 */
export interface LineMemory {
  seen: Map<string, Map<number, number>>;
  /** Each multiple's last line: the region it was drawn for, and its points. */
  last: Map<string, { region: Region; points: Reading[] }>;
}

/**
 * A new memory.
 *
 * @returns An empty one.
 */
export const newLineMemory = (): LineMemory => ({
  seen: new Map(),
  last: new Map(),
});

/**
 * Forgets the multiples that are gone.
 *
 * @param memory What the lines remember.
 * @param keys The keys still drawn.
 */
export function keepLines(memory: LineMemory, keys: ReadonlySet<string>): void {
  for (const map of [memory.seen, memory.last]) {
    for (const key of [...map.keys()]) {
      if (!keys.has(key)) {
        map.delete(key);
      }
    }
  }
}

/**
 * The words the chart says that aren't data, for a locale to translate.
 */
export interface ConeWords {
  /** Said of a multiple that needs attention: `kind` danger. */
  attention: string;
  /** Said of a multiple in warning. */
  warning?: string;
  /** Said of a multiple that is doing well: `kind` success. */
  success?: string;
  /** A reading. */
  measured: string;
  /** A time in the range. */
  projected: string;
}

/** The words by default. */
export const DEFAULT_WORDS: ConeWords = {
  attention: 'Needs attention',
  warning: 'Warning',
  success: 'Good',
  measured: 'Measured',
  projected: 'Projected',
};

/** What a model is built from. */
export interface ConeInput {
  multiples: readonly ConeMultiple[];
  /** The last measured time. Every reading counts when it is left out. */
  now?: number;
  domain?: readonly [number, number];
  format?: () => ChartFormat;
  words?: () => ConeWords;
}

/** Whether a value is a finite number. */
const finite = (n: unknown): n is number =>
  typeof n === 'number' && Number.isFinite(n);

/**
 * The spacing of a multiple's readings: the median step.
 *
 * @param readings The readings, by time.
 * @returns The step, or 1 for fewer than two readings.
 */
function stepOf(readings: readonly Reading[]): number {
  const steps = readings
    .slice(1)
    .map((r, i) => r.t - readings[i].t)
    .filter((s) => s > 0)
    .sort((a, b) => a - b);
  return steps.length ? steps[Math.floor(steps.length / 2)] : 1;
}

/**
 * The model for a set of props.
 *
 * @param input The props' data.
 * @returns The model.
 */
export function buildModel(input: ConeInput): ConeModel {
  const format = input.format ?? (() => ({}));
  const words = input.words ?? (() => DEFAULT_WORDS);
  const used = new Map<string, number>();
  const regions: Region[] = [];
  for (const m of input.multiples) {
    const all = m.points
      .filter((p) => p.basis !== 'projected' && finite(p?.x) && finite(p.y))
      .map((p) => ({ t: p.x, v: p.y }))
      .sort((a, b) => a.t - b.t);
    const measured =
      input.now === undefined ? all : all.filter((r) => r.t <= input.now!);
    if (!measured.length) {
      continue;
    }
    const n = used.get(m.label) ?? 0;
    used.set(m.label, n + 1);
    const now = measured[measured.length - 1];
    const step = stepOf(measured);
    const at =
      finite(m.cone.at) && m.cone.at > now.t ? m.cone.at : now.t + step;
    // A bound that isn't a finite number takes the other; with neither, the
    // range closes on the last reading.
    const ends = [m.cone.low, m.cone.high].filter(finite);
    const low = ends.length ? Math.min(...ends) : now.v;
    const high = ends.length ? Math.max(...ends) : now.v;
    regions.push({
      key: n ? `${m.label}#${n}` : m.label,
      label: m.label,
      kind: m.kind ?? 'default',
      measured,
      now,
      horizon: {
        t: at,
        low,
        high,
        mid: finite(m.cone.mid) ? m.cone.mid : (low + high) / 2,
      },
    });
  }
  const values = regions.flatMap((r) => [
    ...r.measured.map((p) => p.v),
    r.horizon.low,
    r.horizon.high,
  ]);
  return {
    regions,
    domain:
      input.domain && finite(input.domain[0]) && finite(input.domain[1])
        ? input.domain
        : defaultDomain(values),
    format,
    words,
    byKey: new Map(regions.map((r, i) => [r.key, i])),
  };
}

/**
 * A domain from zero, or from the lowest value when that is lower, to a
 * round number over the highest.
 *
 * @param values Every value drawn.
 * @returns The lowest and highest.
 */
export function defaultDomain(values: readonly number[]): [number, number] {
  if (!values.length) {
    return [0, 1];
  }
  const low = Math.min(0, Math.min(...values));
  const high = Math.max(...values);
  const unit = 10 ** Math.floor(Math.log10(Math.max(high - low, 1)));
  const top = Math.ceil(high / unit) * unit;
  return [low, top > low ? top : low + 1];
}

/**
 * The points a multiple's line draws, keyed on time across data changes: a
 * reading that has left the window stays in the list, left of the plot and
 * clipped, so it slides out with the tween; a spare slot past the latest
 * reading holds the last point, so a new reading extends out of it.
 *
 * The list holds only what the change still needs: the readings that were in
 * the window before this change (the line is drawn from them), none older.
 * `dropped` is how many points the previous list has that this one doesn't,
 * all at its start and all left of the plot: take them off the drawn line
 * before it moves, and each point that stays keeps its place in the list, so
 * the tween slides it. With the same region again (a redraw, not a change)
 * the list is the one before and nothing is dropped.
 *
 * @param region The multiple.
 * @param memory What the lines remember.
 * @returns The line's points, and how many of the last list's start are gone.
 */
export function linePoints(
  region: Region,
  memory: LineMemory
): { points: Reading[]; dropped: number } {
  const last = memory.last.get(region.key);
  if (last?.region === region) {
    return { points: last.points, dropped: 0 };
  }
  let seen = memory.seen.get(region.key);
  if (!seen) {
    seen = new Map();
    memory.seen.set(region.key, seen);
  }
  for (const p of region.measured) {
    seen.set(p.t, p.v);
  }
  const first = region.measured[0].t;
  const keepFrom = Math.min(first, last?.region.measured[0].t ?? first);
  for (const t of [...seen.keys()]) {
    if (t < keepFrom) {
      seen.delete(t);
    }
  }
  const out: Reading[] = [];
  for (const t of [...seen.keys()].sort((a, b) => a - b)) {
    if (t < first) {
      out.push({ t, v: seen.get(t) as number });
    } else if (t > region.now.t) {
      out.push(region.now);
    } else {
      out.push({
        t,
        v: region.measured.find((p) => p.t === t)?.v ?? (seen.get(t) as number),
      });
    }
  }
  // Readings past the last one only linger while it moves back.
  for (const t of [...seen.keys()]) {
    if (t > region.now.t) {
      seen.delete(t);
    }
  }
  const dropped = last ? last.points.filter((p) => p.t < keepFrom).length : 0;
  // One spare slot, so the first later reading has a point to grow from; and
  // never fewer than the last list had left after the drop, so the chart
  // library never pads the old list with a new value.
  const length = Math.max(
    out.length + 1,
    last ? last.points.length - dropped : 0
  );
  while (out.length < length) {
    out.push(region.now);
  }
  memory.last.set(region.key, { region, points: out });
  return { points: out, dropped };
}

/**
 * The range at a time between the last reading and the horizon: straight
 * lines from the reading to the range's ends.
 *
 * @param region The multiple.
 * @param t The time.
 * @returns The range there.
 */
export function coneAt(
  region: Region,
  t: number
): { low: number; mid: number; high: number } {
  const { now, horizon } = region;
  const u =
    horizon.t > now.t
      ? Math.min(1, Math.max(0, (t - now.t) / (horizon.t - now.t)))
      : 1;
  const at = (v: number) => now.v + (v - now.v) * u;
  return { low: at(horizon.low), mid: at(horizon.mid), high: at(horizon.high) };
}

/**
 * A value as the chart's format writes it.
 *
 * @param model The model.
 * @param value The value.
 * @returns The text.
 */
export function writeValue(model: ConeModel, value: number): string {
  const { value: format, locale } = model.format();
  return formatChartNumber(value, format, locale);
}

/**
 * A time as the chart's format writes it.
 *
 * @param model The model.
 * @param t The time.
 * @returns The text.
 */
export function writeTime(model: ConeModel, t: number): string {
  return formatChartX(t, model.format());
}

/**
 * A range as text: `low to high`, each in the chart's format.
 *
 * @param model The model.
 * @param low The bottom.
 * @param high The top.
 * @returns The text.
 */
export function writeRange(
  model: ConeModel,
  low: number,
  high: number
): string {
  return `${writeValue(model, low)} to ${writeValue(model, high)}`;
}

/**
 * The kind a multiple is drawn in. A v11 theme marks `danger` alone, as
 * before.
 *
 * @param kind The multiple's kind.
 * @param classic Whether the theme is a v11 one.
 * @returns The kind to draw.
 */
export const shownKind = (kind: ChartKind, classic?: boolean): ChartKind =>
  classic && kind !== 'danger' ? 'default' : kind;

/**
 * What a multiple's status is said as; none for one with no status.
 *
 * @param kind The multiple's kind.
 * @param words The words.
 * @returns The word, or undefined.
 */
export const statusWord = (
  kind: ChartKind,
  words: ConeWords
): string | undefined =>
  kind === 'danger'
    ? words.attention
    : kind === 'default'
      ? undefined
      : words[kind];

/**
 * A time on a multiple in words: its name and the time, the reading or the
 * range there, whether it is measured or projected, and the status it is
 * drawn with, if any.
 *
 * @param model The model.
 * @param region The multiple.
 * @param t The time.
 * @param classic Whether the theme is a v11 one.
 * @returns The text, such as `Region A, 9:30 AM: 43%, Measured`.
 */
export function describeAt(
  model: ConeModel,
  region: Region,
  t: number,
  classic?: boolean
): string {
  const words = model.words();
  const when = `${region.label}, ${writeTime(model, t)}`;
  const status = statusWord(shownKind(region.kind, classic), words);
  const flag = status ? `, ${status}` : '';
  if (t <= region.now.t) {
    const reading = region.measured.find((r) => r.t === t) ?? region.now;
    return `${when}: ${writeValue(model, reading.v)}, ${words.measured}${flag}`;
  }
  const range = coneAt(region, t);
  return `${when}: ${writeRange(model, range.low, range.high)}, ${words.projected}${flag}`;
}

/**
 * What the multiples show, for the plot's description: each one's last
 * reading and its range at the horizon.
 *
 * @param model The model.
 * @param classic Whether the theme is a v11 one.
 * @returns The text.
 */
export function summaryOf(model: ConeModel, classic?: boolean): string {
  return model.regions
    .map(
      (r) =>
        `${describeAt(model, r, r.now.t, classic)}; ${describeAt(model, r, r.horizon.t, classic)}.`
    )
    .join(' ');
}
