/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The range in view and its zoom levels. A level is a bucket of time: three
// of the data's steps, one, a half and a tenth. The plot takes the finest
// level whose buckets keep a readable width at the range's width; the range
// selector snaps its ends to that level's buckets, the slots the pointer and
// the keyboard reach are its buckets, and a value between two points is read
// on the line that joins them. Pure.

import type { AreaRange } from './types';

/** Each level's bucket, as a share of the data's step, coarse to fine. */
const LEVEL_SHARES = [3, 1, 0.5, 0.1];
/** A bucket is at least this wide in the plot, px. */
export const MIN_BUCKET_PX = 10;
/** The data's points sit this far apart before a finer bucket is offered, px. */
const SPARSE_PX = 3 * MIN_BUCKET_PX;

/**
 * The zoom levels' buckets for data of a step, coarse to fine.
 *
 * @param step The data's step.
 * @returns The buckets.
 */
export function rangeLevels(step: number): number[] {
  return step > 0 ? LEVEL_SHARES.map((k) => step * k) : [];
}

/**
 * The bucket at a range's width: the finest whose buckets keep their least
 * width across the plot, and finer than the data only where its points sit
 * far apart.
 *
 * @param step The data's step.
 * @param span The range's width.
 * @param plotPx The plot's width, px.
 * @returns The bucket; the data's step when nothing fits.
 */
export function bucketFor(step: number, span: number, plotPx: number): number {
  const levels = rangeLevels(step);
  if (!levels.length || !(span > 0) || !(plotPx > 0)) {
    return step;
  }
  const px = (b: number) => (b / span) * plotPx;
  // Finer than the data only once its points sit far apart: the values
  // between them are read on the lines that join them.
  const sparse = px(step) >= SPARSE_PX;
  let pick = levels[0];
  for (const b of levels) {
    if (px(b) >= MIN_BUCKET_PX && (b >= step || sparse)) {
      pick = b;
    }
  }
  return pick;
}

/**
 * A time snapped to the nearest bucket edge from an origin.
 *
 * @param t The time.
 * @param origin Where the buckets start.
 * @param bucket The bucket.
 * @returns The time.
 */
export function snapTo(t: number, origin: number, bucket: number): number {
  return bucket > 0 ? origin + Math.round((t - origin) / bucket) * bucket : t;
}

/** The reach of an end's hit area, px: 24px across (WCAG 2.2's target size), centered on the end. */
export const HANDLE_HIT = 24;

/** Two ends closer than this, px, are one place: which one is held waits for the drag's direction. */
const HANDLE_TIE = 0.5;

/** The end a press or a hover takes. */
export interface EdgePick {
  edge: 'start' | 'end';
  /** The two ends sit on one spot, so either could be taken. */
  tie: boolean;
}

/**
 * The end a pointer is over: the end whose hit area holds it, the nearer
 * one where both do. The hit areas are `HANDLE_HIT` across and the strip's
 * whole height, so a press near an end is the end's, bigger than the end
 * looks.
 *
 * @param px The pointer, px from the strip's start.
 * @param left The start end, px.
 * @param right The end end, px.
 * @param reach How far from an end's center its hit area runs, each way, px.
 * @returns The end, or null where the pointer is over neither.
 */
export function edgeAt(
  px: number,
  left: number,
  right: number,
  reach = HANDLE_HIT / 2
): EdgePick | null {
  const dl = Math.abs(px - left);
  const dr = Math.abs(px - right);
  if (Math.min(dl, dr) > reach) {
    return null;
  }
  return {
    edge: dl < dr ? 'start' : 'end',
    tie: Math.abs(dl - dr) < HANDLE_TIE,
  };
}

/** What a range edit is held to. */
export interface RangeBounds {
  /** The data's first time to its last. */
  extent: readonly [number, number];
  /** The bucket the ends snap to. */
  bucket: number;
  /** The least width. */
  least: number;
}

/**
 * A range moved as a block: its width kept, held inside the extent, its
 * start on a bucket.
 *
 * @param range The range.
 * @param by How far, in time.
 * @param b The bounds.
 * @returns The range.
 */
export function moveRange(
  range: AreaRange,
  by: number,
  b: RangeBounds
): [number, number] {
  const [lo, hi] = b.extent;
  const width = Math.min(hi - lo, range[1] - range[0]);
  const start = snapTo(range[0] + by, lo, b.bucket);
  const a = Math.min(Math.max(lo, start), hi - width);
  return [a, a + width];
}

/**
 * A range with one end moved: on a bucket (or at an end of the extent), inside
 * the extent, at least the least width from the other end.
 *
 * @param range The range.
 * @param edge Which end.
 * @param to Where it goes, in time.
 * @param b The bounds.
 * @returns The range.
 */
export function setEdge(
  range: AreaRange,
  edge: 'start' | 'end',
  to: number,
  b: RangeBounds
): [number, number] {
  const [lo, hi] = b.extent;
  // The buckets run from the start, so the last one may stop short of the
  // data's end: a target within half a bucket of an end of the extent is
  // that end.
  const half = b.bucket / 2;
  const t =
    to >= hi - half
      ? hi
      : to <= lo + half
        ? lo
        : Math.min(hi, Math.max(lo, snapTo(to, lo, b.bucket)));
  if (edge === 'start') {
    return [Math.min(t, range[1] - b.least), range[1]].map((v) =>
      Math.max(lo, v)
    ) as [number, number];
  }
  return [range[0], Math.min(hi, Math.max(t, range[0] + b.least))];
}

/** A key's edit of the range. */
export type RangeKeyEdit =
  /** Move the whole range. */
  | { kind: 'move'; by: number }
  /** Widen or narrow it at its end. */
  | { kind: 'resize'; by: number }
  /** To the extent's start or end, its width kept. */
  | { kind: 'home' }
  | { kind: 'end' };

/**
 * What a key does to the range as a whole: the arrows move it a bucket,
 * Shift and the arrows widen or narrow it at its end, Page Up and Down move
 * it its own width, Home and End take it to the ends. The plot is left to
 * right in either direction, and so are the arrows.
 *
 * @param key The key.
 * @param shift Whether Shift is held.
 * @param bucket The bucket.
 * @param width The range's width.
 * @returns The edit, or null for a key it doesn't take.
 */
export function rangeKey(
  key: string,
  shift: boolean,
  bucket: number,
  width: number
): RangeKeyEdit | null {
  const sign =
    key === 'ArrowRight' || key === 'ArrowUp'
      ? 1
      : key === 'ArrowLeft' || key === 'ArrowDown'
        ? -1
        : 0;
  if (sign) {
    return shift
      ? { kind: 'resize', by: sign * bucket }
      : { kind: 'move', by: sign * bucket };
  }
  if (key === 'PageUp' || key === 'PageDown') {
    return { kind: 'move', by: (key === 'PageUp' ? 1 : -1) * width };
  }
  if (key === 'Home') {
    return { kind: 'home' };
  }
  if (key === 'End') {
    return { kind: 'end' };
  }
  return null;
}

/**
 * A key's edit applied to a range.
 *
 * @param range The range.
 * @param edit The edit.
 * @param b The bounds.
 * @returns The range.
 */
export function applyRangeKey(
  range: AreaRange,
  edit: RangeKeyEdit,
  b: RangeBounds
): [number, number] {
  const [lo, hi] = b.extent;
  const width = range[1] - range[0];
  switch (edit.kind) {
    case 'move':
      return moveRange(range, edit.by, b);
    case 'resize':
      return setEdge(range, 'end', range[1] + edit.by, b);
    case 'home':
      return [lo, Math.min(hi, lo + width)];
    case 'end':
      return [Math.max(lo, hi - width), hi];
  }
}

/**
 * What a key does to one end, as a slider's thumb does: the arrows move it a
 * bucket (Shift: ten), Page Up and Down ten, Home and End take it as far as
 * it goes.
 *
 * @param range The range.
 * @param edge Which end.
 * @param key The key.
 * @param shift Whether Shift is held.
 * @param b The bounds.
 * @returns The range, or null for a key it doesn't take.
 */
export function edgeKey(
  range: AreaRange,
  edge: 'start' | 'end',
  key: string,
  shift: boolean,
  b: RangeBounds
): [number, number] | null {
  const at = edge === 'start' ? range[0] : range[1];
  const step = shift ? b.bucket * 10 : b.bucket;
  const sign =
    key === 'ArrowRight' || key === 'ArrowUp'
      ? 1
      : key === 'ArrowLeft' || key === 'ArrowDown'
        ? -1
        : 0;
  if (sign) {
    return setEdge(range, edge, at + sign * step, b);
  }
  if (key === 'PageUp' || key === 'PageDown') {
    return setEdge(
      range,
      edge,
      at + (key === 'PageUp' ? 1 : -1) * b.bucket * 10,
      b
    );
  }
  if (key === 'Home') {
    return setEdge(range, edge, b.extent[0], b);
  }
  if (key === 'End') {
    return setEdge(range, edge, b.extent[1], b);
  }
  return null;
}
