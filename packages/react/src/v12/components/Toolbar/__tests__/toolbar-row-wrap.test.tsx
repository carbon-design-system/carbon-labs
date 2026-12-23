/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

// ToolbarRow on two lines: a group on its own line starts at the start edge,
// and a search field alone on its line fills it. The stylesheet is compiled and
// its rules matched against the rendered row; jsdom lays nothing out, so the
// groups' boxes are given.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { act, cleanup, render } from '@testing-library/react';
import { compile } from 'sass';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToolbarRow } from '../index';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../../../../../..');

const css = compile(path.join(here, '../components/toolbar-row.scss'), {
  loadPaths: [path.join(repo, 'node_modules')],
  quietDeps: true,
  style: 'expanded',
}).css.replace(/\/\*[\s\S]*?\*\//g, '');

/** A selector list's selectors: split at the commas outside any brackets. */
const each = (list: string) => list.trim().split(/,(?![^()]*\))\s*\n/);

/** `el.matches`, with a trailing `:has(> …)` read here: jsdom's can't. */
function matches(el: Element, selector: string) {
  const [, compound, child] = /^([\s\S]*?):has\(\s*>([\s\S]*)\)$/.exec(
    selector.trim()
  ) ?? [null, selector, null];
  return (
    el.matches(compound!) &&
    (child === null || [...el.children].some((c) => c.matches(child!.trim())))
  );
}

/** What the stylesheet declares for an element. */
function styleOf(el: Element): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [, list, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!each(list).some((selector) => matches(el, selector))) {
      continue;
    }
    for (const declaration of body.split(';')) {
      const [name, value] = declaration.split(':');
      if (value) {
        out[name.trim()] = value.trim();
      }
    }
  }
  return out;
}

/** The groups' boxes, by class; anything else is at 0 with no height. */
let boxes: Record<string, { top: number; height: number }> = {};
let resize: () => void = () => {};
/** The observers still watching. */
let observers = new Set<() => void>();

const ONE_LINE = {
  'cds-toolbar-row__start': { top: 0, height: 40 },
  'cds-toolbar-row__end': { top: 4, height: 32 },
};
const TWO_LINES = {
  'cds-toolbar-row__start': { top: 0, height: 40 },
  'cds-toolbar-row__end': { top: 48, height: 32 },
};

beforeEach(() => {
  boxes = ONE_LINE;
  observers = new Set();
  resize = () => act(() => observers.forEach((notify) => notify()));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      notify: () => void;
      constructor(notify: () => void) {
        this.notify = notify;
      }
      observe() {
        observers.add(this.notify);
      }
      unobserve() {}
      disconnect() {
        observers.delete(this.notify);
      }
    }
  );
  for (const [property, side] of [
    ['offsetTop', 'top'],
    ['offsetHeight', 'height'],
  ] as const) {
    vi.spyOn(HTMLElement.prototype, property, 'get').mockImplementation(
      function (this: HTMLElement) {
        return boxes[this.className]?.[side] ?? 0;
      }
    );
  }
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const search = <div className="cds-search" />;
const row = (container: HTMLElement) => container.firstElementChild!;
const start = (container: HTMLElement) =>
  container.querySelector('.cds-toolbar-row__start')!;
const end = (container: HTMLElement) =>
  container.querySelector('.cds-toolbar-row__end')!;

describe('ToolbarRow on two lines', () => {
  it('puts a shared line’s free space after the start, so a wrapped end starts at the start edge', () => {
    const { container } = render(
      <ToolbarRow
        start="Services"
        end={<button type="button">Create</button>}
      />
    );
    expect(styleOf(start(container))['margin-inline-end']).toBe('auto');
    expect(styleOf(end(container))['margin-inline-start']).toBeUndefined();
    expect(styleOf(end(container))['justify-content']).toBeUndefined();
  });

  it('keeps an end with no start at the end', () => {
    const { container } = render(<ToolbarRow end="Create" />);
    expect(styleOf(end(container))['margin-inline-start']).toBe('auto');
    expect(styleOf(end(container))['justify-content']).toBe('flex-end');
  });

  it('marks itself while its end is under its start', () => {
    const { container } = render(<ToolbarRow start="Services" end="Create" />);
    // One line, the groups centered on it though their heights differ.
    expect(row(container).hasAttribute('data-wrapped')).toBe(false);
    boxes = TWO_LINES;
    resize();
    expect(row(container).hasAttribute('data-wrapped')).toBe(true);
    boxes = ONE_LINE;
    resize();
    expect(row(container).hasAttribute('data-wrapped')).toBe(false);
  });

  it('stops watching once it has gone', () => {
    const { unmount } = render(<ToolbarRow start="Services" end="Create" />);
    expect(observers.size).toBe(1);
    unmount();
    expect(observers.size).toBe(0);
  });

  it('is marked from its first paint, and not once a side goes', () => {
    boxes = TWO_LINES;
    const { container, rerender } = render(<ToolbarRow start="Services" />);
    expect(row(container).hasAttribute('data-wrapped')).toBe(false);
    rerender(<ToolbarRow start="Services" end="Create" />);
    expect(row(container).hasAttribute('data-wrapped')).toBe(true);
    rerender(<ToolbarRow start="Services" />);
    expect(row(container).hasAttribute('data-wrapped')).toBe(false);
  });

  it('gives a search field alone on its line the line, on either side', () => {
    boxes = TWO_LINES;
    const first = render(<ToolbarRow start={search} end="Create" />);
    expect(styleOf(start(first.container))['flex-grow']).toBe('1');
    expect(styleOf(end(first.container))['flex-grow']).toBeUndefined();
    cleanup();

    const second = render(<ToolbarRow start="Services" end={search} />);
    expect(styleOf(end(second.container))['flex-grow']).toBe('1');
    expect(styleOf(start(second.container))['flex-grow']).toBeUndefined();
  });

  it('leaves a search field that is the whole row, on one line, as it is', () => {
    const { container } = render(<ToolbarRow end={search} />);
    expect(styleOf(end(container))['flex-grow']).toBeUndefined();
  });

  it('leaves a search field that shares its line as it is', () => {
    const { container } = render(<ToolbarRow start={search} end="Create" />);
    expect(styleOf(start(container))['flex-grow']).toBeUndefined();
  });

  it('leaves a group of more than a search, or an expandable one, as it is', () => {
    boxes = TWO_LINES;
    const first = render(
      <ToolbarRow
        start="Services"
        end={
          <>
            {search}
            <button type="button">Create</button>
          </>
        }
      />
    );
    expect(styleOf(end(first.container))['flex-grow']).toBeUndefined();
    cleanup();

    const second = render(
      <ToolbarRow
        start="Services"
        end={<div className="cds-search cds-search--expandable" />}
      />
    );
    expect(styleOf(end(second.container))['flex-grow']).toBeUndefined();
  });
});
