/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Where the dots, the rule and the labels sit, and how the cells split.

import { describe, expect, it } from 'vitest';
import {
  MATRIX_GRID,
  cellNear,
  cellsOf,
  markDiameter,
  marksOf,
  matrixGeom,
} from '../components/geometry';
import { buildModel } from '../components/model';
import { CHART_FIXTURES } from '../../Charts/__fixtures__';

const { sizes, next } = CHART_FIXTURES.dotMatrix.dotMatrix;
const small = sizes.sm.data;
const large = sizes.lg.data;

describe('matrixGeom', () => {
  const shape = { rows: small.rows, columns: small.columns, now: small.now };

  it('places the rows on the pitch, under the now label’s band', () => {
    const geom = matrixGeom(shape, 328, 1);
    expect(geom.cy(0)).toBe(MATRIX_GRID.top + MATRIX_GRID.cell / 2);
    expect(geom.cy(1) - geom.cy(0)).toBe(MATRIX_GRID.pitchY);
  });

  it('fits the small card’s 182px plot, labels included', () => {
    const geom = matrixGeom(shape, 328, 1);
    expect(geom.colLabelTop).toBeGreaterThan(geom.ruleBottom);
    expect(geom.colLabelTop + 11).toBeLessThanOrEqual(182);
  });

  it('puts the rule between the last measured column and the first projected', () => {
    const geom = matrixGeom(shape, 328, 1);
    expect(geom.ruleX).not.toBeNull();
    expect(geom.ruleX!).toBeGreaterThan(geom.cx(small.now));
    expect(geom.ruleX!).toBeLessThan(geom.cx(small.now + 1));
    // A 1px rule sits on the middle of a pixel.
    expect(geom.ruleX! % 1).toBe(0.5);
  });

  it('has no rule when every column is measured', () => {
    expect(matrixGeom({ ...shape, now: null }, 328, 1).ruleX).toBeNull();
  });

  it('shrinks the column pitch to fit, and caps it when there is room', () => {
    const wide = matrixGeom(
      { rows: large.rows, columns: large.columns, now: large.now },
      2000,
      1
    );
    expect(wide.pitchX).toBe(MATRIX_GRID.maxPitchX);
    const narrow = matrixGeom(
      { rows: large.rows, columns: large.columns, now: large.now },
      260,
      1
    );
    expect(narrow.pitchX).toBeLessThan(MATRIX_GRID.maxPitchX);
    expect(narrow.cx(large.columns.length - 1)).toBeLessThanOrEqual(260);
  });

  it('never packs the dots closer than a dot and its gap, however narrow', () => {
    const wide = { rows: large.rows, columns: large.columns, now: large.now };
    for (const width of [0, 40, 120, 200]) {
      const geom = matrixGeom(wide, width, 1);
      expect(geom.pitchX).toBeGreaterThanOrEqual(
        MATRIX_GRID.cell + MATRIX_GRID.minGap
      );
      // Neighboring dots stay clear of each other.
      expect(geom.cx(1) - geom.cx(0) - MATRIX_GRID.cell).toBeGreaterThanOrEqual(
        MATRIX_GRID.minGap
      );
    }
  });

  it('prints every column label that fits, and every other when they would touch', () => {
    const roomy = matrixGeom(shape, 328, 1);
    expect(roomy.printEvery).toBe(1);
    const tight = matrixGeom(
      { rows: large.rows, columns: large.columns, now: large.now },
      240,
      1
    );
    expect(tight.printEvery).toBeGreaterThan(1);
  });

  it('gives a long row label its own column', () => {
    const geom = matrixGeom(
      { rows: ['Wednesday evening'], columns: ['a'], now: null },
      328,
      1
    );
    expect(geom.labelWidth).toBeGreaterThan(MATRIX_GRID.labelWidth);
  });
});

describe('cellsOf', () => {
  it('splits at the now column, in column-major order', () => {
    const { measured, projected } = cellsOf(
      small.rows,
      small.columns,
      small.cells,
      small.now
    );
    expect(measured).toHaveLength(small.rows.length * (small.now + 1));
    expect(projected).toHaveLength(
      small.rows.length * (small.columns.length - small.now - 1)
    );
    expect(measured[0]).toMatchObject({ key: '0-0', row: 0, column: 0 });
    expect(measured[1]).toMatchObject({ key: '1-0', row: 1, column: 0 });
    expect(projected[0].column).toBe(small.now + 1);
  });

  it('keys a cell by its place, so a column that turns measured keeps its keys', () => {
    const before = cellsOf(small.rows, small.columns, small.cells, small.now);
    const after = cellsOf(
      small.rows,
      small.columns,
      small.cells,
      small.now + 1
    );
    expect(after.measured.at(-1)!.key).toBe(
      before.projected[small.rows.length - 1].key
    );
  });

  it('measures every column with no now, and skips a missing value', () => {
    const all = cellsOf(['a', 'b'], ['x', 'y'], [[1, 2], [3]], null);
    expect(all.projected).toEqual([]);
    expect(all.measured.map((c) => c.key)).toEqual(['0-0', '1-0', '0-1']);
  });
});

describe('cellNear', () => {
  const shape = { rows: small.rows, columns: small.columns, now: small.now };
  const geom = matrixGeom(shape, 328, 1);

  it('finds the nearest cell, with no dead gap between two', () => {
    expect(cellNear(geom, shape, geom.cx(2), geom.cy(3))).toEqual({
      row: 3,
      column: 2,
    });
    expect(
      cellNear(geom, shape, geom.cx(2) + geom.pitchX * 0.49, geom.cy(3))
    ).toEqual({ row: 3, column: 2 });
    expect(
      cellNear(geom, shape, geom.cx(2) + geom.pitchX * 0.51, geom.cy(3))
    ).toEqual({ row: 3, column: 3 });
  });

  it('finds nothing in the labels, the band above, or past the grid', () => {
    expect(cellNear(geom, shape, 4, geom.cy(0))).toBeNull();
    expect(cellNear(geom, shape, geom.cx(0), 2)).toBeNull();
    expect(
      cellNear(
        geom,
        shape,
        geom.cx(small.columns.length - 1) + geom.pitchX,
        geom.cy(0)
      )
    ).toBeNull();
    expect(
      cellNear(geom, shape, geom.cx(0), geom.cy(small.rows.length) + 2)
    ).toBeNull();
  });
});

describe('the dots’ sizes', () => {
  it('sizes a projected dot by area, the largest as wide as a measured one', () => {
    expect(markDiameter(10, [0, 10])).toBe(MATRIX_GRID.cell);
    expect(markDiameter(0, [0, 10])).toBe(0);
    // A quarter of the value is a quarter of the area: half the width.
    expect(markDiameter(2.5, [0, 10])).toBeCloseTo(MATRIX_GRID.cell / 2, 9);
  });

  it('takes the domain from zero to the data’s highest value', () => {
    const model = buildModel(small);
    expect(model.domain[0]).toBe(0);
    expect(model.domain[1]).toBe(Math.max(...small.cells.flat()));
  });
});

describe('the marks for the entrance', () => {
  const model = buildModel(small);
  const marks = marksOf(model.parts, model.domain);

  it('has one mark for each cell, measured or projected', () => {
    expect(marks).toHaveLength(small.rows.length * small.columns.length);
    expect(marks.filter((m) => m.basis === 'projected')).toHaveLength(
      model.parts.projected.length
    );
  });

  it('puts every cell on a diagonal at the same place', () => {
    const at = (key: string) => marks.find((m) => m.key === key)!.x;
    expect(at('1-0')).toBe(at('0-1'));
    expect(at('0-0')).toBe(0);
    expect(at(`${small.rows.length - 1}-${small.columns.length - 1}`)).toBe(1);
  });

  it('gives a measured mark a full dot and a projected one its own', () => {
    expect(marks.find((m) => m.basis === 'measured')!.y).toBe(1);
    const projected = marks.filter((m) => m.basis === 'projected');
    expect(Math.max(...projected.map((m) => m.y!))).toBeLessThanOrEqual(1);
  });

  it('moves a column from projected to measured with the next reading', () => {
    const later = buildModel(next.sm.data);
    expect(later.parts.measured.length).toBeGreaterThan(
      model.parts.measured.length
    );
  });
});
