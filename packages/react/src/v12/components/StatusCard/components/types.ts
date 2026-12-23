/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// What a status card takes besides the chart card's own data: its health,
// how fresh its reading is, and the value against a target and a threshold,
// across its recent readings, and where its projection stands.

import type { ChartPoint, ChartReference } from '@carbon-labs/react-charts';

/** A health status. Each has a mark of its own shape, and its label. */
export type StatusCardKind = 'success' | 'warning' | 'danger';

/** The card's health: its kind and the words for it. */
export interface StatusCardStatus {
  kind: StatusCardKind;
  label: string;
}

/** How fresh the reading is. */
export type StatusCardFreshnessState = 'live' | 'stale' | 'failed' | 'paused';

/** The freshness pill at the card's top. */
export interface StatusCardFreshness {
  state: StatusCardFreshnessState;
  /** The pill's word. Default "Live", "Stale", "Failed" or "Paused". */
  label?: string;
  /** How old the last reading is, after the label: "14 min". */
  age?: string;
  /** A press on the pill; with it, the pill is a button. */
  onAction?: () => void;
  /** What a press does, for the button's name: "Pause updates". */
  actionLabel?: string;
}

/** Which way a threshold is passed: past a limit (`above`) or under a floor (`below`). */
export type StatusCardThresholdSide = 'above' | 'below';

/** The value against a target and a threshold, on one track. */
export interface StatusCardMeter {
  value: number;
  /** The track's start. Default 0. */
  min?: number;
  /** The track's end. Default 100. */
  max?: number;
  /** An objective: passing it is not an alarm. */
  target?: ChartReference;
  /** A boundary: passing it changes the status. The track past it is the warning band: after it for a limit, before it for a floor. */
  threshold?: ChartReference;
  /**
   * Which way the threshold is passed: `above` (a limit) or `below` (a floor).
   * Set, the value past the threshold draws in the warning color; unset, the
   * band is after the threshold and the bar stays in the ink.
   */
  thresholdSide?: StatusCardThresholdSide;
  /** The meter's name. Default the card's title. */
  label?: string;
}

/** The recent readings, one bar per slot, oldest first. */
export interface StatusCardReadings {
  values: readonly number[];
  /** The slots the strip keeps, so a new reading never moves the others. Default the readings and the overdue ones. */
  slots?: number;
  /** The value a full-height bar stands for. Default the largest reading. */
  max?: number;
  /** Readings due and not received, after the last one: a dashed outline at the held value. */
  overdue?: number;
  /** A boundary on the readings' scale: a reading past it draws in the warning color. */
  threshold?: number;
  /** Which way the threshold is passed. Default `above`. */
  thresholdSide?: StatusCardThresholdSide;
  /** The caption under the first slot. */
  startLabel?: string;
  /** The caption under the last slot. */
  endLabel?: string;
  /** The strip's text summary. Default "12 readings, the last 71.8; 2 overdue". */
  label?: string;
}

/** An earlier reading whose pip stays on the forecast plot's line. */
export interface StatusCardForecastMark {
  /** The reading's x. */
  x: number;
  /** The standing the projection had at that reading. */
  status: StatusCardStatus;
  /** What its surface says under the status. */
  detail?: string;
  /** The pip's name. Default "Warning: 84 at 11:50 AM". */
  label?: string;
}

/** Where the projection crosses the limit. */
export interface StatusCardForecastCrossing {
  /** Where on x it crosses. */
  x: number;
  /** What the tag says: "Crosses the limit". */
  label: string;
  /** When, under the label: "12:20 PM, in 30 min". */
  detail?: string;
}

/** Where the value is heading. With `points`, the card draws the forecast plot. */
export interface StatusCardForecast {
  /** The projection's standing: a kind, drawn as a mark of its own shape, and its label. */
  status: StatusCardStatus;
  /** When it gets there, as the card writes it: "Reaches the limit at 11:40 AM". */
  detail?: string;
  /**
   * The readings, then the projected points (`basis: 'projected'`), oldest
   * first. Keep the first and the last x between readings, so a new reading
   * extends the line and nothing rescales.
   */
  points?: readonly ChartPoint[];
  /** The limit, drawn across the plot with its label. */
  limit?: ChartReference;
  /** The last measured x. Default the last point that is not projected. */
  now?: number;
  /** The earlier readings whose pips stay on the line, each with the standing it had. */
  marks?: readonly StatusCardForecastMark[];
  /** Where the projection crosses the limit. */
  crossing?: StatusCardForecastCrossing;
  /** The value axis. Default the points' and the limit's extent, with room. */
  domain?: readonly [number, number];
  /** The x positions the axis labels. Default the first and the last. */
  ticks?: readonly number[];
  /** The latest reading's pip's name. Default "Warning: 84 at 11:50 AM". */
  markLabel?: string;
  /** The plot's text alternative. Default built from the readings, the limit, the standing and the crossing. */
  label?: string;
}
