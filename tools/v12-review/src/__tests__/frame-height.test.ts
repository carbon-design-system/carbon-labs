/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from 'vitest';
import { FRAME_MAX, FRAME_MIN, frameHeightOf } from '../frame-height';

const asks = (frameHeight: unknown) => ({ v12: { frameHeight } });

describe('frameHeightOf', () => {
  it('is undefined when nothing asks, so the frame keeps its default', () => {
    expect(frameHeightOf()).toBeUndefined();
    expect(frameHeightOf(undefined, {}, { v12: {} })).toBeUndefined();
  });

  it('reads pixels and the word content', () => {
    expect(frameHeightOf(asks(360))).toBe(360);
    expect(frameHeightOf(asks('content'))).toBe('content');
  });

  it('takes the first source that asks: the story before its file', () => {
    expect(frameHeightOf({}, asks(400), asks(300))).toBe(400);
    expect(frameHeightOf(asks(250), asks('content'))).toBe(250);
  });

  it('holds a number between the least and the most', () => {
    expect(frameHeightOf(asks(10))).toBe(FRAME_MIN);
    expect(frameHeightOf(asks(99999))).toBe(FRAME_MAX);
  });

  it('ignores what is not a number or the word', () => {
    expect(frameHeightOf(asks('tall'), asks(Number.NaN), asks(300))).toBe(300);
  });
});
