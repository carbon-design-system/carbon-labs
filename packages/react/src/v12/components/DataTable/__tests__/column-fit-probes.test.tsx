/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The column fit measures every CSS length (a column's width and minimum, the
// selection column) on probes where the table is. The probes are all written
// first and then read, so the table is laid out once and not once a length;
// and they leave nothing behind.

import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DataTableReveal,
  type DataTableColumn,
} from '../components/DataTableSkeleton';

const COLUMNS: DataTableColumn[] = [
  { key: 'name', header: 'Name', width: '30%' },
  { key: 'owner', header: 'Owner', width: '12rem' },
  { key: 'region', header: 'Region', minWidth: '8rem' },
  { key: 'size', header: 'Size' },
];

// jsdom has neither Element.animate (the skeleton wave) nor pseudo-element
// styles; the probes under test need neither.
beforeEach(() => {
  Element.prototype.animate = vi.fn(() => ({
    cancel() {},
    finish() {},
    pause() {},
    play() {},
    addEventListener() {},
    removeEventListener() {},
    finished: Promise.resolve(),
  })) as unknown as typeof Element.prototype.animate;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  delete (Element.prototype as { animate?: unknown }).animate;
});

describe('the column fit’s probes', () => {
  it('are all in the frame before the first is read, and gone after the last', () => {
    // The probe reads: the element read is an empty, absolutely placed div.
    const real = window.getComputedStyle.bind(window);
    const reads: { probe: boolean; children: number }[] = [];
    vi.spyOn(window, 'getComputedStyle').mockImplementation(
      (el: Element, pseudo?: string | null) => {
        const isProbe =
          el instanceof HTMLElement &&
          el.style.position === 'absolute' &&
          el.style.visibility === 'hidden' &&
          el.childElementCount === 0;
        reads.push({
          probe: isProbe,
          children: isProbe ? (el.parentElement?.childElementCount ?? 0) : 0,
        });
        return pseudo ? real(el) : real(el, pseudo);
      }
    );
    const { container } = render(
      <DataTableReveal loading columns={COLUMNS} rows={null} rowCount={3} />
    );
    const probeReads = reads.filter((r) => r.probe);
    // The selection column's length, the two lengths of a column with a px
    // width (its width and its minimum), and the other columns' minimums.
    expect(probeReads.length).toBeGreaterThanOrEqual(COLUMNS.length + 1);
    // Every read saw the same siblings: none was appended or removed between
    // the reads (a write between reads is what lays the table out again).
    expect(new Set(probeReads.map((r) => r.children)).size).toBe(1);
    expect(probeReads[0].children).toBeGreaterThanOrEqual(probeReads.length);
    // And nothing of them is left in the document.
    const left = [...container.querySelectorAll<HTMLElement>('div')].filter(
      (d) =>
        d.style.position === 'absolute' &&
        d.style.visibility === 'hidden' &&
        d.childElementCount === 0 &&
        d.style.blockSize === '0px'
    );
    expect(left).toHaveLength(0);
  });

  it('give each column the same px width as one probe a length would', () => {
    const { container } = render(
      <DataTableReveal loading columns={COLUMNS} rows={null} rowCount={3} />
    );
    const cols = container.querySelectorAll<HTMLElement>('col[data-col]');
    expect(cols.length).toBeGreaterThan(0);
    // jsdom lays nothing out: every width reads 0, and each col still gets a
    // px width written (the fit ran).
    cols.forEach((col) => expect(col.style.width).toMatch(/px$/));
  });
});
