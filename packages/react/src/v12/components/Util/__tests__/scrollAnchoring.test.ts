/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';
import { holdScrollAnchoring } from '../components/scrollAnchoring';

function scroller(value = '', priority = '') {
  const el = document.createElement('div');
  if (value) {
    el.style.setProperty('overflow-anchor', value, priority);
  }
  return el;
}
const now = (el: HTMLElement) => [
  el.style.getPropertyValue('overflow-anchor'),
  el.style.getPropertyPriority('overflow-anchor'),
];

describe('holding scroll anchoring off', () => {
  it.each([
    ['', ''],
    ['auto', ''],
    ['none', ''],
    ['auto', 'important'],
  ])('is off while held, then “%s” %s again', (value, priority) => {
    const el = scroller(value, priority);
    const letGo = holdScrollAnchoring(el);
    expect(now(el)).toEqual(['none', '']);
    letGo();
    expect(now(el)).toEqual([value, priority]);
  });

  it.each([
    ['the first lets go first', [0, 1]],
    ['the second lets go first', [1, 0]],
  ])('stays off until both of two have let go: %s', (_, order) => {
    const el = scroller('auto');
    const holds = [holdScrollAnchoring(el), holdScrollAnchoring(el)];
    holds[order[0]!]!();
    expect(now(el)).toEqual(['none', '']);
    holds[order[1]!]!();
    expect(now(el)).toEqual(['auto', '']);
  });

  it('lets go once, however often it is asked', () => {
    const el = scroller('auto');
    const first = holdScrollAnchoring(el);
    const second = holdScrollAnchoring(el);
    first();
    first();
    expect(now(el)).toEqual(['none', '']);
    second();
    expect(now(el)).toEqual(['auto', '']);
  });

  it('reads the page’s own value afresh after the last let-go', () => {
    const el = scroller('auto');
    holdScrollAnchoring(el)();
    el.style.removeProperty('overflow-anchor');
    holdScrollAnchoring(el)();
    expect(now(el)).toEqual(['', '']);
  });
});
