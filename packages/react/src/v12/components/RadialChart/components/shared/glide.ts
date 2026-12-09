/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The pieces of a card that grows and shrinks in place: the geometry and the
// keyframes of a glide. A piece that exists at both sizes (the big number,
// the headline's first line, a legend row) rides from where it was to where
// it is, as a translate and an even scale by its font size.
//
//   glyph on glyph   a text piece is anchored on its first glyph, not its
//                    box, so a line height out of the font's ratio can't move
//                    the glyphs; an ink that differs by size runs with the
//                    glide
//   leaving copies   a still copy of a piece that re-wraps keeps its own type
//                    and ink, rides first glyph onto the new text's first
//                    glyph, and is out by halfway
//   one size only    a piece with no twin rides its anchor's glide, showing
//                    from `ARRIVE_AT` of the move
//
// The caller owns the choreography: which pieces glide, and on what clock.
// These are the measuring and the keyframes.

/**
 * Where a piece of one size only shows on its anchor's glide, as a share of
 * the move: a keyframe offset on the anchor's own clock, not a clock of its
 * own.
 */
export const ARRIVE_AT = 0.4;

/** A gliding piece, measured: its border box, its content box's corner, its font size, its first glyph and its ink. */
export interface GlideBox {
  rect: DOMRect;
  padLeft: number;
  padTop: number;
  font: number;
  /** The first glyph's top left, or its left edge on its baseline, in the viewport. */
  anchor?: { x: number; y: number };
  color: string;
}

/** A glide's first frame and where the piece rests. */
export interface Flip {
  dx: number;
  dy: number;
  s: number;
  at: DOMRect;
}

/** Text that is on screen but not read: it takes no part in anchoring. */
const HIDDEN = '.cds-chart-card__spoken, .cds--visually-hidden';

/** How far below a glyph's content-area top its baseline sits, by font, measured once. */
const ascents = new Map<string, number>();

/**
 * How far below a glyph's content-area top its baseline sits, as laid out:
 * the font's ascent at that size, which the browser rounds to a whole pixel
 * per size, so the content area's top is not in proportion between two sizes.
 * Measured once per font on a hidden probe: a zero-size inline block sits on
 * the baseline.
 *
 * @param cs The element's computed style.
 * @returns The ascent, px.
 */
function layoutAscent(cs: CSSStyleDeclaration): number {
  const key = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const hit = ascents.get(key);
  if (hit !== undefined) {
    return hit;
  }
  const probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  Object.assign(probe.style, {
    position: 'absolute',
    left: '-10000px',
    top: '0',
    visibility: 'hidden',
    whiteSpace: 'nowrap',
    fontFamily: cs.fontFamily,
    fontSize: cs.fontSize,
    fontWeight: cs.fontWeight,
    fontStyle: cs.fontStyle,
    lineHeight: 'normal',
  });
  const text = document.createTextNode('H');
  const mark = document.createElement('span');
  mark.style.cssText =
    'display: inline-block; width: 0; height: 0; vertical-align: baseline';
  probe.append(text, mark);
  document.body.appendChild(probe);
  const range = document.createRange();
  range.setStart(text, 0);
  range.setEnd(text, 1);
  const ascent =
    mark.getBoundingClientRect().bottom - range.getBoundingClientRect().top;
  probe.remove();
  // A font still loading measures its fallback's: not kept.
  if (document.fonts?.status === 'loaded') {
    ascents.set(key, ascent);
  }
  return ascent;
}

/**
 * The first visible glyph's box in an element, and its font size; null
 * without text.
 *
 * @param el The element.
 * @param onBaseline Anchor on the baseline rather than the content-area top.
 * @returns The glyph's top left and the font size, or null.
 */
export function textAnchor(
  el: HTMLElement,
  onBaseline = false
): { x: number; y: number; font: number } | null {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) =>
      n.parentElement?.closest(HIDDEN) || !/\S/.test(n.nodeValue ?? '')
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT,
  });
  const node = walk.nextNode() as Text | null;
  if (!node || !node.parentElement) {
    return null;
  }
  const at = (node.nodeValue ?? '').search(/\S/);
  const range = document.createRange();
  range.setStart(node, at);
  range.setEnd(node, at + 1);
  // A range with no box to measure (a test document): the piece's own.
  if (typeof range.getBoundingClientRect !== 'function') {
    return null;
  }
  const r = range.getBoundingClientRect();
  const cs = getComputedStyle(node.parentElement);
  return {
    x: r.left,
    y: r.top + (onBaseline ? layoutAscent(cs) : 0),
    font: Number.parseFloat(cs.fontSize) || 0,
  };
}

/** Where a text piece is anchored: its first glyph's content-area top, or its baseline. */
export type GlideAnchor = 'text' | 'baseline';

/**
 * An element measured for a glide.
 *
 * @param el The element.
 * @param anchor Anchor on the first glyph (`text`) or its baseline.
 * @returns The measure.
 */
export function glideBox(el: HTMLElement, anchor?: GlideAnchor): GlideBox {
  const cs = getComputedStyle(el);
  const px = (v: string) => Number.parseFloat(v) || 0;
  const rect = el.getBoundingClientRect();
  const text = anchor ? textAnchor(el, anchor === 'baseline') : null;
  const font = text?.font ?? px(cs.fontSize);
  return {
    rect,
    padLeft: px(cs.paddingLeft),
    padTop: px(cs.paddingTop),
    font,
    anchor: text ?? undefined,
    color: cs.color,
  };
}

/**
 * The glide's first frame for an element now at `now` that was at `was`: the
 * translate (about its top left) and the even scale that put it back where
 * it was, glyph on glyph when both are anchored, else content box on content
 * box.
 *
 * @param was Where it was.
 * @param now Where it is.
 * @returns The first frame.
 */
export function flipFrom(
  was: GlideBox,
  now: GlideBox
): { dx: number; dy: number; s: number } {
  const s = was.font > 0 && now.font > 0 ? was.font / now.font : 1;
  const L = now.rect.left;
  const T = now.rect.top;
  if (was.anchor && now.anchor) {
    return {
      dx: was.anchor.x - L - s * (now.anchor.x - L),
      dy: was.anchor.y - T - s * (now.anchor.y - T),
      s,
    };
  }
  return {
    dx: was.rect.left + was.padLeft - L - s * now.padLeft,
    dy: was.rect.top + was.padTop - T - s * now.padTop,
    s,
  };
}

/**
 * A shared piece's glide, from `flipFrom`'s first frame to rest. An ink that
 * differs by size runs as a `color` keyframe with it. `fade`: the piece
 * re-wraps and cross-fades with its old copy, showing from `ARRIVE_AT`.
 *
 * @param f The first frame.
 * @param was Where it was.
 * @param now Where it is.
 * @param options `fade`.
 * @returns The keyframes.
 */
export function glideFrames(
  f: { dx: number; dy: number; s: number },
  was: GlideBox,
  now: GlideBox,
  { fade = false }: { fade?: boolean } = {}
): Keyframe[] {
  const frames: Keyframe[] = [
    {
      transformOrigin: '0 0',
      transform: `translate(${f.dx}px, ${f.dy}px) scale(${f.s})`,
    },
    { transformOrigin: '0 0', transform: 'none' },
  ];
  if (was.color !== now.color) {
    frames[0].color = was.color;
    frames[1].color = now.color;
  }
  if (fade) {
    frames[0].opacity = 0;
    frames.splice(1, 0, { offset: ARRIVE_AT, opacity: 0 });
    frames[2].opacity = 1;
  }
  return frames;
}

/**
 * Where a piece of one size only rides: the translate that keeps its top left
 * where the anchor's glide carries it, linear in the glide's progress, so one
 * translate on the anchor's clock is exact. No anchor: in place.
 *
 * @param f The anchor's glide.
 * @param r The piece's rest box.
 * @returns The translate.
 */
export function rideFrom(
  f: Flip | undefined,
  r: DOMRect
): { x: number; y: number } {
  if (!f) {
    return { x: 0, y: 0 };
  }
  return {
    x: f.dx + (f.s - 1) * (r.left - f.at.left),
    y: f.dy + (f.s - 1) * (r.top - f.at.top),
  };
}

/**
 * A piece arriving on an anchor's glide: it rides in with it, fading up from
 * `ARRIVE_AT`.
 *
 * @param d The ride's offset.
 * @returns The keyframes.
 */
export function arriveFrames(d: { x: number; y: number }): Keyframe[] {
  return [
    { transform: `translate(${d.x}px, ${d.y}px)`, opacity: 0 },
    { offset: ARRIVE_AT, opacity: 0 },
    { transform: 'none', opacity: 1 },
  ];
}

/**
 * The old text's copy gliding onto the new text: its first glyph onto the new
 * first glyph, scaled by the font ratio, on the glide's clock, out by
 * halfway. Null when either has no text.
 *
 * @param was The old text, measured.
 * @param now The new text, measured.
 * @param at The copy's rest box.
 * @returns The keyframes, or null.
 */
export function copyGlideFrames(
  was: GlideBox,
  now: GlideBox,
  at: DOMRect
): Keyframe[] | null {
  if (!was.anchor || !now.anchor || was.font <= 0) {
    return null;
  }
  const k = now.font / was.font;
  const tx = now.anchor.x - at.left - k * (was.anchor.x - at.left);
  const ty = now.anchor.y - at.top - k * (was.anchor.y - at.top);
  return [
    { transformOrigin: '0 0', transform: 'none', opacity: 1 },
    { offset: 0.5, opacity: 0 },
    {
      transformOrigin: '0 0',
      transform: `translate(${tx}px, ${ty}px) scale(${k})`,
      opacity: 0,
    },
  ];
}
