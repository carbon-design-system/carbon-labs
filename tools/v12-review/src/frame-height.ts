/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// How tall a framed story's frame is. A story (or its file) says so in
// `parameters.v12.frameHeight`: a number of pixels, or `'content'` to fit the
// story's own height (for one that is all in flow, with nothing that opens
// over the page). Without it the frame is the window's height.

/** What a story can ask for: pixels, or its own content's height. */
export type FrameHeight = number | 'content';

/** The least a frame is, so a typo cannot leave one a sliver. */
export const FRAME_MIN = 120;
/** The most a frame is: more is a screen of its own (Open full screen). */
export const FRAME_MAX = 1200;

/**
 * The frame height a story asks for. The first source that names one wins,
 * so pass the story's parameters before its file's.
 *
 * @param sources Parameter objects, most specific first.
 * @returns The height, a number held between `FRAME_MIN` and `FRAME_MAX`, or
 *   `'content'`; undefined when none asks.
 */
export function frameHeightOf(...sources: unknown[]): FrameHeight | undefined {
  for (const source of sources) {
    const asked = (source as { v12?: { frameHeight?: unknown } } | undefined)
      ?.v12?.frameHeight;
    if (asked === 'content') {
      return 'content';
    }
    if (typeof asked === 'number' && Number.isFinite(asked)) {
      return Math.min(FRAME_MAX, Math.max(FRAME_MIN, Math.round(asked)));
    }
  }
  return undefined;
}

/**
 * A document's content height: its story root and the body's padding and
 * margin around it. The root's own height, not the document's, so the frame
 * can shrink as well as grow.
 *
 * @param doc The story frame's document.
 * @returns The height in pixels, or null while the story has not mounted.
 */
export function contentHeightOf(doc: Document): number | null {
  const root = doc.getElementById('storybook-root');
  if (!root || !root.firstElementChild) {
    return null;
  }
  const view = doc.defaultView;
  const body = view ? view.getComputedStyle(doc.body) : null;
  const edge = (k: string) =>
    body ? parseFloat(body.getPropertyValue(k)) || 0 : 0;
  const height =
    root.getBoundingClientRect().height +
    edge('padding-top') +
    edge('padding-bottom') +
    edge('margin-top') +
    edge('margin-bottom');
  return Math.min(FRAME_MAX, Math.max(FRAME_MIN, Math.ceil(height)));
}
