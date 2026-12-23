/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The data the plot draws, built once from the component's props: its cells
// split at the now column, the dots' size range, the shades and a way to
// find a cell by its key.

import {
  formatChartNumber,
  type ChartFormat,
  type ChartTheme,
} from '@carbon-labs/react-charts';
import { cellsOf, markDiameter, type Cell, type Cells } from './geometry';
import { shadeOf, type Shade } from './shade';

/** The series, by the order the plot draws them. */
export const MEASURED = 0;
export const PROJECTED = 1;

/** A cell, and where its element is in the chart. */
export interface CellAt {
  cell: Cell;
  series: typeof MEASURED | typeof PROJECTED;
  /** Its index in its series' data. */
  index: number;
}

/** What the plot draws. */
export interface MatrixModel {
  rows: readonly string[];
  columns: readonly string[];
  /** `cells[row][column]`. */
  cells: readonly (readonly number[])[];
  /** The last measured column; null when every column is measured. */
  now: number | null;
  /** The chart's format, read when a value is written. */
  format: () => ChartFormat;
  parts: Cells;
  /** From 0 to the highest value: a projected dot's area follows its value over it. */
  domain: readonly [number, number];
  shade: Shade;
  byKey: ReadonlyMap<string, CellAt>;
}

/**
 * The model for a set of props.
 *
 * @param input The props' data.
 * @returns The model.
 */
export function buildModel(input: {
  rows: readonly string[];
  columns: readonly string[];
  cells: readonly (readonly number[])[];
  now?: number;
  format?: () => ChartFormat;
}): MatrixModel {
  const { rows, columns, cells } = input;
  const format = input.format ?? (() => ({}));
  const now =
    input.now === undefined || input.now >= columns.length - 1
      ? null
      : Math.max(-1, Math.floor(input.now));
  const parts = cellsOf(rows, columns, cells, now);
  const every = [...parts.measured, ...parts.projected].map((c) => c.value);
  const byKey = new Map<string, CellAt>();
  parts.measured.forEach((cell, index) =>
    byKey.set(cell.key, { cell, series: MEASURED, index })
  );
  parts.projected.forEach((cell, index) =>
    byKey.set(cell.key, { cell, series: PROJECTED, index })
  );
  return {
    rows,
    columns,
    cells,
    now,
    format,
    parts,
    domain: [0, Math.max(...(every.length ? every : [1]))],
    shade: shadeOf(parts.measured.map((c) => c.value)),
    byKey,
  };
}

/**
 * A value as the chart's format writes it.
 *
 * @param model The model.
 * @param value The value.
 * @returns The text.
 */
export function writeValue(model: MatrixModel, value: number): string {
  const { value: format, locale } = model.format();
  return formatChartNumber(value, format, locale);
}

/**
 * A cell in words: its row and column.
 *
 * @param model The model.
 * @param cell The cell.
 * @returns The text, such as `Tue, Wk 3`.
 */
export function cellName(model: MatrixModel, cell: Cell): string {
  return `${model.rows[cell.row]}, ${model.columns[cell.column]}`;
}

/**
 * A cell's color as a measured dot in a theme.
 *
 * @param model The model.
 * @param cell The cell.
 * @param theme The theme.
 * @returns `#rrggbb`.
 */
export function measuredColor(
  model: MatrixModel,
  cell: Cell,
  theme: ChartTheme
): string {
  return model.shade.color(model.shade.stepOf(cell.value), theme);
}

/**
 * A projected dot's diameter in this model.
 *
 * @param model The model.
 * @param cell The cell.
 * @returns The diameter, px.
 */
export function diameterOf(model: MatrixModel, cell: Cell): number {
  return markDiameter(cell.value, model.domain);
}
