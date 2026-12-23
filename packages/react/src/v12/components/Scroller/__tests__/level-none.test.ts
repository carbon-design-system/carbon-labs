/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The scroller's pill at each motion level, as compiled: the `transition` that
// wins on the pill and on its painted surface. The engine writes
// `data-reduced` at `reduced` and `none`, and `data-level` naming which.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile } from 'sass';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../../../../../..');

const css = compile(path.join(here, '../components/scroller.scss'), {
  loadPaths: [path.join(repo, 'node_modules')],
  quietDeps: true,
  style: 'expanded',
}).css.replace(/\/\*[\s\S]*?\*\//g, '');

/** The rules that set `transition`, one for each selector, in source order. */
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(
  ([, head, body]) => {
    const value = /(?:^|;)\s*transition:([^;]+)/.exec(body)?.[1];
    if (!value) {
      return [];
    }
    // Split the selector list at its own commas, not those inside `:is()`.
    return head
      .split(/,(?![^()]*\))/)
      .map((selector) => ({ selector: selector.trim(), value: value.trim() }));
  }
);

/** Classes, attributes and types: enough for these selectors' order. */
function specificity(selector: string): number {
  const plain = selector.replace(/:is\(([^,()]+)[^()]*\)/g, '$1');
  const classes = plain.match(/\.[\w-]+|\[[^\]]+\]/g)?.length ?? 0;
  const pseudo = plain.match(/::[\w-]+/g)?.length ?? 0;
  return classes * 100 + pseudo;
}

/** The `transition` the cascade gives `el`, or its `::before`. */
function transitionOf(el: Element, before: boolean): string {
  let best = { weight: -1, value: '' };
  for (const { selector, value } of rules) {
    if (
      selector.endsWith('::before') !== before ||
      !el.matches(selector.replace(/::before$/, ''))
    ) {
      continue;
    }
    const weight = specificity(selector);
    if (weight >= best.weight) {
      best = { weight, value };
    }
  }
  return best.value;
}

const STATES = [
  '',
  'data-scroller-shown',
  'data-near',
  'data-pressed',
  'data-dragging',
];

/** A scroller at a level, its rail in a state: the pill. */
function pill(
  level: 'full' | 'reduced' | 'none',
  axis: 'x' | 'y',
  state: string
): Element {
  document.body.innerHTML = `
    <div class="cds-scroller"${level === 'full' ? '' : ` data-reduced data-level="${level}"`}>
      <div class="cds-scroller__rail cds-scroller__rail--${axis}" data-scroller-active ${state}>
        <div class="cds-scroller__pill"></div>
      </div>
    </div>`;
  return document.querySelector('.cds-scroller__pill')!;
}

describe.each(['x', 'y'] as const)('the pill on the %s rail', (axis) => {
  it.each(STATES)('lands at once at none (%s)', (state) => {
    const el = pill('none', axis, state);
    expect(transitionOf(el, false)).toBe('none');
    expect(transitionOf(el, true)).toBe('none');
  });

  it.each(['full', 'reduced'] as const)('keeps its fades at %s', (level) => {
    for (const state of STATES) {
      const el = pill(level, axis, state);
      expect(transitionOf(el, false)).toContain('opacity');
      expect(transitionOf(el, true)).toContain('--cds-motion-duration');
    }
  });
});
