/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/* ============================================================================
 * The weight band's glyphs: the words split into one box per letter, each
 * box as wide as the letter's advance in the words as they were laid out
 * whole (its kerning included), so the split words sit exactly where the
 * whole words did and nothing moves when a letter's weight changes: a
 * heavier letter grows inside its own box. One text layer, no copy: the band
 * is drawn on these same letters.
 *
 * Each letter carries where its center lies along the sweep (`along`), so
 * the stylesheet can weigh it by its distance from the band.
 * ========================================================================== */

/** IBM Plex Sans Variable (Latin 1): the weight band's face, one continuous weight axis. */
export const PLEX_VAR = 'IBM Plex Sans Var';

/** One letter's box: its text, its locked width (px) and its center along the sweep (px). */
export interface WeightGlyph {
  text: string;
  width: number;
  along: number;
}

/** A word: its letters, laid out together and never broken. */
export type WeightWord = WeightGlyph[];

/** The words and the spaces between them, in order: a space is a string. */
export type WeightRun = (WeightWord | string)[];

/**
 * Text shaped across letters (right-to-left scripts, combining marks, joined
 * emoji and other pairs of code units): splitting it into one box per unit
 * would change it, so it keeps the highlight.
 */
const SHAPED: [number, number][] = [
  [0x0300, 0x036f],
  [0x0590, 0x08ff],
  [0x200c, 0x200d],
  [0xd800, 0xdfff],
  [0xfb1d, 0xfdff],
  [0xfe00, 0xfe0f],
  [0xfe70, 0xfeff],
];

/** Whether the words can take the weight band. */
export function canWeigh(words: string): boolean {
  if (!words.trim()) {
    return false;
  }
  for (let i = 0; i < words.length; i++) {
    const c = words.charCodeAt(i);
    if (SHAPED.some(([a, b]) => c >= a && c <= b)) {
      return false;
    }
  }
  return true;
}

/**
 * Where a point lies along the sweep, px, as the band's gradient measures it:
 * from the start of the gradient line of a `w` × `h` box at `angleDeg` (CSS
 * gradient angle: 90 + the sweep's).
 */
export function alongSweep(
  x: number,
  y: number,
  w: number,
  h: number,
  angleDeg: number
): number {
  const a = (angleDeg * Math.PI) / 180;
  const dx = Math.sin(a);
  const dy = -Math.cos(a);
  const line = w * Math.abs(dx) + h * Math.abs(dy);
  return (x - w / 2) * dx + (y - h / 2) * dy + line / 2;
}

/**
 * The words' letters as laid out whole in `el` (its only content one text
 * node): each letter's width is from its own start to the next letter's in
 * the same word, so kerning is kept; a word's last letter takes its own
 * advance. `null` when there's nothing to measure.
 */
export function measureGlyphs(
  el: HTMLElement,
  angleDeg: number
): WeightRun | null {
  const node = el.firstChild;
  if (!(node instanceof Text) || !node.data) {
    return null;
  }
  const box = el.getBoundingClientRect();
  if (box.width <= 0 || box.height <= 0) {
    return null;
  }
  // Client rects are scaled by any CSS zoom round the label; the letters' widths are set in its
  // own px, so they're measured back into them.
  const k = el.offsetWidth > 0 ? el.offsetWidth / box.width : 1;
  const text = node.data;
  const range = document.createRange();
  const rectOf = (i: number) => {
    range.setStart(node, i);
    range.setEnd(node, i + 1);
    const rects = range.getClientRects();
    return rects[rects.length - 1] ?? range.getBoundingClientRect();
  };
  const run: WeightRun = [];
  let i = 0;
  while (i < text.length) {
    if (/\s/.test(text[i]!)) {
      let j = i;
      while (j < text.length && /\s/.test(text[j]!)) {
        j++;
      }
      run.push(text.slice(i, j));
      i = j;
      continue;
    }
    let j = i;
    while (j < text.length && !/\s/.test(text[j]!)) {
      j++;
    }
    const rects = Array.from({ length: j - i }, (_, k) => rectOf(i + k));
    run.push(
      rects.map((r, n) => {
        const next = rects[n + 1];
        const width = (next ? next.left - r.left : r.width) * k;
        return {
          text: text[i + n]!,
          width: Math.max(0, width),
          along: alongSweep(
            (r.left - box.left) * k + Math.max(0, width) / 2,
            (r.top - box.top + r.height / 2) * k,
            box.width * k,
            box.height * k,
            angleDeg
          ),
        };
      })
    );
    i = j;
  }
  return run;
}
