/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Where everything sits: the grid of dots, the now rule and the labels, as
// one function of the plot's width. The marks, the labels, the hover and the
// keyboard cursor all read the same geometry, so they never drift apart.

import type { PlotMark } from '@carbon-labs/react-charts/plot';

/**
 * The matrix's own measures, px. Seven rows of 16px dots on a 20px pitch, a
 * band above the first row for the now label, and the column labels under the
 * rule, fit the card's 182px plot.
 */
export const MATRIX_GRID = {
  /** The row labels' column, at least. */
  labelWidth: 34,
  /** A row label's character, for a longer label's column. */
  labelChar: 7,
  /** The first row's top: the now label sits above it. */
  top: 20,
  /** The widest a column may be; fewer columns than fit leave the grid narrower. */
  maxPitchX: 44,
  /** The least clear space between two dots in a row, px. */
  minGap: 2,
  pitchY: 20,
  /** A measured dot's diameter, and a projected dot's at the data's largest. */
  cell: 16,
  /** The rule's reach past the last row. */
  ruleOverhang: 2,
  /** The gap from the rule to the column labels. */
  colLabelGap: 4,
  /** The now label's gap from the rule. */
  nowLabelGap: 4,
  /** A column label's character, to print only the labels that fit. */
  colLabelChar: 7.2,
  /** Clear space between two printed column labels. */
  colLabelClear: 6,
} as const;

/** What the geometry needs to know of the data. */
export interface MatrixShape {
  rows: readonly string[];
  columns: readonly string[];
  /** The last measured column; none when every column is measured. */
  now: number | null;
}

/** The grid at one plot width. */
export interface MatrixGeom {
  /** A column's center, px. */
  cx: (column: number) => number;
  /** A row's center, px. */
  cy: (row: number) => number;
  pitchX: number;
  pitchY: number;
  labelWidth: number;
  /** The rule's x, on the pixel grid, or null with no rule. */
  ruleX: number | null;
  ruleTop: number;
  ruleBottom: number;
  colLabelTop: number;
  /** Every how-many-th column prints its label. */
  printEvery: number;
}

/**
 * The rule's x on the pixel grid, so a 1px line draws crisp.
 *
 * @param x The x.
 * @param ruleWidth The rule's width, px.
 * @returns The x.
 */
function crispX(x: number, ruleWidth: number): number {
  return ruleWidth % 2 === 1 ? Math.round(x - 0.5) + 0.5 : Math.round(x);
}

/**
 * The grid for a data shape at a plot width. The column pitch shrinks when
 * the columns won't fit, down to a dot and its gap.
 *
 * @param shape The data's shape.
 * @param width The plot's width, px.
 * @param ruleWidth The rule's width, px.
 * @returns The geometry.
 */
export function matrixGeom(
  shape: MatrixShape,
  width: number,
  ruleWidth: number
): MatrixGeom {
  const g = MATRIX_GRID;
  const columns = Math.max(1, shape.columns.length);
  const longest = Math.max(0, ...shape.rows.map((r) => r.length));
  const labelWidth = Math.max(g.labelWidth, longest * g.labelChar + 10);
  // Never closer than a dot and its gap: at a width too narrow for every
  // column, the grid runs past the plot's edge before the dots overlap.
  const pitchX = Math.max(
    g.cell + g.minGap,
    Math.min(g.maxPitchX, (width - labelWidth) / columns)
  );
  const cx = (c: number) => labelWidth + g.cell / 2 + c * pitchX;
  const cy = (r: number) => g.top + g.cell / 2 + r * g.pitchY;
  const ruleBottom = g.top + shape.rows.length * g.pitchY + g.ruleOverhang;
  const widest = Math.max(0, ...shape.columns.map((c) => c.length));
  return {
    cx,
    cy,
    pitchX,
    pitchY: g.pitchY,
    labelWidth,
    ruleX:
      shape.now === null ? null : crispX(cx(shape.now) + pitchX / 2, ruleWidth),
    ruleTop: 0,
    ruleBottom,
    colLabelTop: ruleBottom + g.colLabelGap,
    printEvery: Math.max(
      1,
      Math.ceil((widest * g.colLabelChar + g.colLabelClear) / pitchX)
    ),
  };
}

/** One cell. */
export interface Cell {
  /** Its place, `row-column`: stable across a data change. */
  key: string;
  row: number;
  column: number;
  value: number;
}

/** The cells, by phase, in column-major order. */
export interface Cells {
  measured: Cell[];
  projected: Cell[];
}

/**
 * Splits the cells at the now column: those up to it are measured, those
 * after it projected.
 *
 * @param rows The row labels.
 * @param columns The column labels.
 * @param cells The values, `cells[row][column]`.
 * @param now The last measured column; every column is measured when null.
 * @returns The cells, by phase.
 */
export function cellsOf(
  rows: readonly string[],
  columns: readonly string[],
  cells: readonly (readonly number[])[],
  now: number | null
): Cells {
  const out: Cells = { measured: [], projected: [] };
  columns.forEach((_, column) => {
    rows.forEach((_row, row) => {
      const value = cells[row]?.[column];
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        return;
      }
      (now === null || column <= now ? out.measured : out.projected).push({
        key: `${row}-${column}`,
        row,
        column,
        value,
      });
    });
  });
  return out;
}

/**
 * The cell nearest a point, so the grid has no dead gaps. Nothing left of or
 * above the first cell's half, nor past the last row or column.
 *
 * @param geom The geometry.
 * @param shape The data's shape.
 * @param x The point's x.
 * @param y The point's y.
 * @returns The row and column, or null.
 */
export function cellNear(
  geom: MatrixGeom,
  shape: MatrixShape,
  x: number,
  y: number
): { row: number; column: number } | null {
  if (x < geom.cx(0) - geom.pitchX / 2 || y < geom.cy(0) - geom.pitchY / 2) {
    return null;
  }
  const column = Math.round((x - geom.cx(0)) / geom.pitchX);
  const row = Math.round((y - geom.cy(0)) / geom.pitchY);
  return column >= 0 &&
    column < shape.columns.length &&
    row >= 0 &&
    row < shape.rows.length
    ? { row, column }
    : null;
}

/**
 * A projected dot's diameter: its area follows its value over the data's
 * range, the largest as wide as a measured dot.
 *
 * @param value The value.
 * @param domain Zero and the data's highest value.
 * @returns The diameter, px.
 */
export function markDiameter(
  value: number,
  domain: readonly [number, number]
): number {
  const [low, high] = domain;
  const u = Math.max(0, (value - low) / Math.max(1e-9, high - low));
  return MATRIX_GRID.cell * Math.sqrt(u);
}

/**
 * The cells as the plot's marks. A mark's `x` is its place on the diagonal
 * sweep (its row plus its column), so every cell on a diagonal departs
 * together; `y` is its dot's size, which is how far a dot grows when it
 * enters.
 *
 * @param cells The cells, by phase.
 * @param domain Zero and the data's highest value, for a projected dot's size.
 * @returns The marks.
 */
export function marksOf(
  cells: Cells,
  domain: readonly [number, number]
): PlotMark[] {
  const all = [...cells.measured, ...cells.projected];
  const span = Math.max(1, ...all.map((c) => c.row + c.column));
  const mark = (c: Cell, basis: 'measured' | 'projected'): PlotMark => ({
    key: c.key,
    basis,
    x: (c.row + c.column) / span,
    y:
      basis === 'measured'
        ? 1
        : markDiameter(c.value, domain) / MATRIX_GRID.cell,
  });
  return [
    ...cells.measured.map((c) => mark(c, 'measured')),
    ...cells.projected.map((c) => mark(c, 'projected')),
  ];
}
