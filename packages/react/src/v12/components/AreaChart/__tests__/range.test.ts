/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The range's zoom levels, its snapping and its keys.

import { describe, expect, it } from 'vitest';
import {
  applyRangeKey,
  HANDLE_HIT,
  bucketFor,
  edgeAt,
  edgeKey,
  moveRange,
  rangeKey,
  rangeLevels,
  setEdge,
  snapTo,
  type RangeBounds,
} from '../components/range';

const b: RangeBounds = { extent: [0, 100], bucket: 5, least: 10 };

describe('the zoom levels', () => {
  it('step from three of the data’s steps to a tenth', () => {
    expect(rangeLevels(10)).toEqual([30, 10, 5, 1]);
  });

  it('take the finest bucket that keeps its width, finer than the data only where it is sparse', () => {
    // 10 per 20px: the data's step fits; a half wouldn't be offered.
    expect(bucketFor(10, 200, 400)).toBe(10);
    // Zoomed in, 10 per 100px: halves and tenths fit.
    expect(bucketFor(10, 40, 400)).toBe(1);
    // Zoomed out, 10 per 4px: three steps.
    expect(bucketFor(10, 1000, 400)).toBe(30);
  });
});

describe('the range edits', () => {
  it('snap to the bucket from the start', () => {
    expect(snapTo(12, 0, 5)).toBe(10);
    expect(snapTo(13, 0, 5)).toBe(15);
  });

  it('move as a block inside the extent', () => {
    expect(moveRange([20, 40], 7, b)).toEqual([25, 45]);
    expect(moveRange([20, 40], 100, b)).toEqual([80, 100]);
    expect(moveRange([20, 40], -100, b)).toEqual([0, 20]);
  });

  it('move one end, keeping the least width', () => {
    expect(setEdge([20, 40], 'end', 61, b)).toEqual([20, 60]);
    expect(setEdge([20, 40], 'end', 21, b)).toEqual([20, 30]);
    expect(setEdge([20, 40], 'start', 39, b)).toEqual([30, 40]);
  });

  describe('where the span is not a whole number of buckets', () => {
    // 100 steps, 3 to a bucket: the last bucket edge is 99.
    const odd: RangeBounds = { extent: [0, 100], bucket: 3, least: 1 };

    it('takes an end target within half a bucket of the extent’s end as that end', () => {
      expect(setEdge([20, 60], 'end', 100, odd)).toEqual([20, 100]);
      expect(setEdge([20, 60], 'end', 99, odd)).toEqual([20, 100]);
      expect(setEdge([20, 60], 'end', 98.5, odd)).toEqual([20, 100]);
      // Past the edge of the plot, a drag's target.
      expect(setEdge([20, 60], 'end', 140, odd)).toEqual([20, 100]);
      // Outside half a bucket it snaps to the grid as before.
      expect(setEdge([20, 60], 'end', 98.4, odd)).toEqual([20, 99]);
      expect(setEdge([20, 60], 'end', 50, odd)).toEqual([20, 51]);
    });

    it('takes a start target within half a bucket of the extent’s start as that start', () => {
      expect(setEdge([20, 60], 'start', 0, odd)).toEqual([0, 60]);
      expect(setEdge([20, 60], 'start', 1.4, odd)).toEqual([0, 60]);
      expect(setEdge([20, 60], 'start', -30, odd)).toEqual([0, 60]);
      expect(setEdge([20, 60], 'start', 1.6, odd)).toEqual([3, 60]);
    });

    it('takes an end’s End key to the data’s end, and its Home to the start', () => {
      expect(edgeKey([20, 60], 'end', 'End', false, odd)).toEqual([20, 100]);
      expect(edgeKey([20, 60], 'start', 'Home', false, odd)).toEqual([0, 60]);
      // A bucket from the end, back and forth, reaches it again.
      const back = edgeKey([20, 100], 'end', 'ArrowLeft', false, odd)!;
      expect(back[1]).toBe(96);
      expect(edgeKey(back, 'end', 'ArrowRight', false, odd)).toEqual([20, 100]);
    });

    it('takes the window’s End key to the data’s end, its width kept', () => {
      expect(applyRangeKey([20, 60], { kind: 'end' }, odd)).toEqual([60, 100]);
      expect(applyRangeKey([20, 60], { kind: 'home' }, odd)).toEqual([0, 40]);
    });

    it('holds for 101 hourly points on a 300px strip', () => {
      const hour = 3_600_000;
      const extent: [number, number] = [0, 100 * hour];
      const bucket = bucketFor(hour, extent[1] - extent[0], 300);
      expect(bucket).toBe(3 * hour);
      const bounds: RangeBounds = { extent, bucket, least: hour };
      expect(setEdge([0, 50 * hour], 'end', extent[1], bounds)[1]).toBe(
        extent[1]
      );
      expect(setEdge([0, 50 * hour], 'end', 99.7 * hour, bounds)[1]).toBe(
        extent[1]
      );
    });
  });

  it('read the keys: arrows move, Shift resizes, pages, Home and End', () => {
    expect(rangeKey('ArrowRight', false, 5, 20)).toEqual({
      kind: 'move',
      by: 5,
    });
    expect(rangeKey('ArrowLeft', true, 5, 20)).toEqual({
      kind: 'resize',
      by: -5,
    });
    expect(rangeKey('PageDown', false, 5, 20)).toEqual({
      kind: 'move',
      by: -20,
    });
    expect(rangeKey('Home', false, 5, 20)).toEqual({ kind: 'home' });
    expect(rangeKey('a', false, 5, 20)).toBeNull();
    expect(applyRangeKey([20, 40], { kind: 'resize', by: 5 }, b)).toEqual([
      20, 45,
    ]);
    expect(applyRangeKey([20, 40], { kind: 'end' }, b)).toEqual([80, 100]);
    expect(edgeKey([20, 40], 'start', 'Home', false, b)).toEqual([0, 40]);
    expect(edgeKey([20, 40], 'end', 'ArrowRight', true, b)).toEqual([20, 90]);
    expect(edgeKey([20, 40], 'end', 'Tab', false, b)).toBeNull();
  });
});

describe('the ends, as a slider’s thumbs', () => {
  it('step with the arrows, ten with Shift or a page, and to the ends with Home and End', () => {
    expect(edgeKey([20, 60], 'end', 'ArrowRight', false, b)).toEqual([20, 65]);
    expect(edgeKey([20, 60], 'end', 'ArrowUp', false, b)).toEqual([20, 65]);
    expect(edgeKey([20, 60], 'start', 'ArrowLeft', false, b)).toEqual([15, 60]);
    expect(edgeKey([20, 60], 'start', 'ArrowDown', false, b)).toEqual([15, 60]);
    expect(edgeKey([20, 60], 'start', 'ArrowLeft', true, b)).toEqual([0, 60]);
    expect(edgeKey([20, 60], 'end', 'PageUp', false, b)).toEqual([20, 100]);
    expect(edgeKey([20, 90], 'end', 'PageDown', false, b)).toEqual([20, 40]);
    expect(edgeKey([20, 60], 'start', 'PageUp', false, b)).toEqual([50, 60]);
    expect(edgeKey([20, 60], 'end', 'End', false, b)).toEqual([20, 100]);
  });

  it('never cross each other or leave the extent, by key or by target', () => {
    // The start stops the least width short of the end, the end the least width past the start.
    expect(edgeKey([20, 60], 'start', 'End', false, b)).toEqual([50, 60]);
    expect(edgeKey([20, 60], 'end', 'Home', false, b)).toEqual([20, 30]);
    expect(setEdge([20, 60], 'start', 200, b)).toEqual([50, 60]);
    expect(setEdge([20, 60], 'end', -200, b)).toEqual([20, 30]);
    expect(edgeKey([0, 60], 'start', 'ArrowLeft', false, b)).toEqual([0, 60]);
    expect(edgeKey([20, 100], 'end', 'ArrowRight', false, b)).toEqual([
      20, 100,
    ]);
  });
});

describe('an end’s hit area', () => {
  it('is 24px across: 12px each way from the end', () => {
    expect(HANDLE_HIT).toBeGreaterThanOrEqual(24);
    expect(edgeAt(100, 100, 300)).toEqual({ edge: 'start', tie: false });
    expect(edgeAt(88, 100, 300)).toEqual({ edge: 'start', tie: false });
    expect(edgeAt(112, 100, 300)).toEqual({ edge: 'start', tie: false });
    expect(edgeAt(87.9, 100, 300)).toBeNull();
    expect(edgeAt(112.1, 100, 300)).toBeNull();
    expect(edgeAt(288, 100, 300)).toEqual({ edge: 'end', tie: false });
    expect(edgeAt(312, 100, 300)).toEqual({ edge: 'end', tie: false });
    expect(edgeAt(200, 100, 300)).toBeNull();
  });

  it('goes to the nearer end where two areas meet, and calls two ends on one spot a tie', () => {
    expect(edgeAt(104, 100, 110)).toEqual({ edge: 'start', tie: false });
    expect(edgeAt(106, 100, 110)).toEqual({ edge: 'end', tie: false });
    expect(edgeAt(105, 100, 110)).toMatchObject({ tie: true });
    expect(edgeAt(100, 100, 100.2)).toMatchObject({ tie: true });
  });
});
