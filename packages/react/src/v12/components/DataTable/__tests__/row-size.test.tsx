/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

// An `xs` table's rows are 24px with a tag or a control in them, and its
// selection bar is one 24px line whose actions scroll. Read from the compiled
// stylesheet: which of its rules reach an element, and what they say (the
// sizes themselves are the browser's).

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { compile } from 'sass';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import '../../../vitest.setup';
import { setReducedMotion } from '../../../vitest.dom';
import { TableBatchAction, TableBatchActions } from '../index';

setReducedMotion(true);

// jsdom has no canvas: the bar reads its colors through one, and goes without.
HTMLCanvasElement.prototype.getContext = (() =>
  null) as unknown as HTMLCanvasElement['getContext'];

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../../../../../..');

// Sass from source, not from a build.
const sources: Record<string, string> = {
  '@carbon-labs/v12-styles/scss': 'packages/v12-styles/src/styles',
  '@carbon-labs/v12-motion/scss': 'packages/v12-motion/src/styles',
};
const css = compile(path.join(here, '../components/data-table.scss'), {
  importers: [
    {
      findFileUrl(url: string) {
        for (const [prefix, dir] of Object.entries(sources)) {
          if (url.startsWith(prefix)) {
            const rest = url.slice(prefix.length).replace(/^\//, '');
            return pathToFileURL(path.join(repo, dir, rest || 'index'));
          }
        }
        return null;
      },
    },
  ],
  loadPaths: [path.join(repo, 'node_modules')],
  quietDeps: true,
  silenceDeprecations: ['import'],
  style: 'expanded',
}).css;

const sheet = document.createElement('style');
sheet.textContent = css.replace(/@charset[^;]*;/g, '');
document.head.append(sheet);
const rules = Array.from(sheet.sheet!.cssRules).filter(
  (r): r is CSSStyleRule => 'selectorText' in r
);

// The rules about 24px rows are the ones on the `xs` table or toolbar.
const XS = /cds--(data-table|table-toolbar)--xs/;

/** What the `xs` rules reaching `element` set `property` to, the last winning. */
function set(element: Element, property: string) {
  let value = '';
  for (const rule of rules) {
    if (XS.test(rule.selectorText) && element.matches(rule.selectorText)) {
      value = rule.style.getPropertyValue(property) || value;
    }
  }
  return value;
}

/** A cell of a table of the size, holding the markup: its first element. */
function inCell(size: 'xs' | 'md', markup: string) {
  document.body.innerHTML = `<table class="cds--data-table cds--data-table--${size}"><tbody><tr><td>${markup}</td></tr></tbody></table>`;
  return document.querySelector('td')!.firstElementChild!;
}

describe('a 24px table’s cells', () => {
  it.each(['cds-tag--md', 'cds-tag--lg'])('holds a %s tag to 20px', (size) => {
    const tag = `<span class="cds-tag ${size}">Medium</span>`;
    expect(set(inCell('xs', tag), 'block-size')).toBe('1.25rem');
    expect(set(inCell('md', tag), 'block-size')).toBe('');
  });

  it.each([
    ['cds-btn cds-btn--lg', '--btn-h'],
    ['cds-btn-shell cds-btn-shell--lg', '--btn-h'],
    ['cds-icon-btn cds-icon-btn--md', '--icon-btn-size'],
    ['cds-menu-trigger cds-menu-trigger--md', '--cds-trigger-h'],
    ['cds--btn cds--btn--ghost', 'block-size'],
    ['cds--overflow-menu', 'block-size'],
  ])('holds %s to 24px', (className, property) => {
    const control = `<button class="${className}">Run</button>`;
    expect(set(inCell('xs', control), property)).toBe('1.5rem');
    expect(set(inCell('xs', control), 'margin-block')).not.toBe('');
    expect(set(inCell('md', control), property)).toBe('');
    expect(set(inCell('md', control), 'margin-block')).toBe('');
  });

  it('draws a labeled checkbox into the row’s line', () => {
    const box = `<div class="cds-checkbox"><label class="cds-checkbox__row">Keep</label></div>`;
    const row = (size: 'xs' | 'md') =>
      inCell(size, box).querySelector('.cds-checkbox__row')!;
    expect(set(row('xs'), 'margin-block')).not.toBe('');
    expect(set(row('md'), 'margin-block')).toBe('');
  });

  it('makes a medium toggle the small one', () => {
    const toggle = `<div class="cds-toggle cds-toggle--md"></div>`;
    expect(set(inCell('xs', toggle), '--tg-h')).toBe('16px');
    expect(set(inCell('md', toggle), '--tg-h')).toBe('');
  });

  it('slides a Carbon toggle’s knob toward the end, in both directions', () => {
    /** The knob’s slide in a table set `table` inside a page set `page`. */
    const knob = (page: 'ltr' | 'rtl', table: 'ltr' | 'rtl') => {
      inCell(
        'xs',
        '<div class="cds--toggle__switch cds--toggle__switch--checked"></div>'
      );
      document.documentElement.dir = page;
      document.body.dir = table;
      const track = document.querySelector('.cds--toggle__switch')!;
      // jsdom has no `:dir()`: it is the nearest `dir`, as a browser has it.
      const reaches = (selector: string) =>
        (!selector.includes(':dir(rtl)') ||
          track.closest('[dir]')!.getAttribute('dir') === 'rtl') &&
        track.matches(selector.replace(/:dir\(rtl\)|::before/g, ''));
      // The knob is the switch's `::before`: its rules, matched on the switch.
      const value = rules
        .filter(({ selectorText }) => XS.test(selectorText))
        .filter(({ selectorText }) => selectorText.endsWith('::before'))
        .filter(({ selectorText }) => reaches(selectorText))
        .map((rule) => rule.style.getPropertyValue('transform'))
        .filter(Boolean)
        .pop();
      document.documentElement.removeAttribute('dir');
      document.body.removeAttribute('dir');
      return value;
    };
    expect(knob('ltr', 'ltr')).toBe('translateX(1rem)');
    expect(knob('rtl', 'rtl')).toBe('translateX(-1rem)');
    expect(knob('ltr', 'rtl')).toBe('translateX(-1rem)');
    // A left-to-right table on a right-to-left page.
    expect(knob('rtl', 'ltr')).toBe('translateX(1rem)');
  });

  it('leaves an expanded row’s panel as it is', () => {
    document.body.innerHTML = `<table class="cds--data-table cds--data-table--xs"><tbody><tr class="cds-table-expanded"><td><button class="cds-btn cds-btn--lg">Run</button></td></tr></tbody></table>`;
    expect(set(document.querySelector('button')!, '--btn-h')).toBe('');
  });

  it('leaves a dismissible tag’s close the tag’s own size', () => {
    const close = `<button class="cds-icon-btn cds-dismissible-tag__close">x</button>`;
    expect(set(inCell('xs', close), '--icon-btn-size')).toBe('');
  });

  it('draws the expand button into the row’s line', () => {
    const button = `<button class="cds-table-expand__button"></button>`;
    expect(set(inCell('xs', button), 'margin-block-end')).not.toBe('');
    expect(set(inCell('md', button), 'margin-block-end')).toBe('');
  });

  it('gives a 24px toolbar a 24px selection bar', () => {
    document.body.innerHTML = `<div class="cds--table-toolbar cds--table-toolbar--xs"></div>`;
    const toolbar = document.body.firstElementChild!;
    expect(set(toolbar, '--cds-contextual-bar-line')).toBe('1.5rem');
  });
});

/** A selection bar in a toolbar of the size, and its parts. */
function bar(size: 'xs' | 'sm') {
  render(
    <div className={`cds--table-toolbar cds--table-toolbar--${size}`}>
      <TableBatchActions
        shouldShowBatchActions
        totalSelected={1}
        onCancel={() => {}}>
        {['Start', 'Stop', 'Delete', 'Archive'].map((name) => (
          <TableBatchAction key={name}>{name}</TableBatchAction>
        ))}
      </TableBatchActions>
    </div>
  );
  const get = (selector: string) =>
    document.querySelector<HTMLElement>(selector)!;
  const buttons = Array.from(document.querySelectorAll('button'));
  return {
    count: get('.cds-contextual-bar__count'),
    actions: get('.cds-data-table__batch-actions'),
    scroll: get('.cds-data-table__batch-scroll'),
    buttons,
    cancel: buttons[buttons.length - 1]!,
  };
}

describe('a 24px selection bar', () => {
  // The bar reads computed styles, and jsdom's cascade cannot parse all of
  // this sheet's selectors: out of the document, its rules still read.
  beforeAll(() => sheet.remove());
  afterAll(() => document.head.append(sheet));
  afterEach(cleanup);

  it('keeps Cancel whole, and scrolls the actions beside the count', () => {
    const { count, actions, scroll, buttons, cancel } = bar('xs');
    // The count gives way only to keep the actions their room.
    expect(set(count, 'flex')).toBe('0 1 auto');
    expect(set(count, 'text-overflow')).toBe('ellipsis');
    expect(set(actions, 'min-inline-size')).toBe('6rem');
    expect(scroll.contains(cancel)).toBe(false);
    for (const button of buttons.slice(0, -1)) {
      expect(scroll.contains(button)).toBe(true);
    }
    expect(set(scroll, 'overflow')).toBe('auto hidden');
    // Not a tab stop of its own: the toolbar has one.
    expect(scroll.getAttribute('tabindex')).toBe('-1');
    // Nothing that holds Cancel scrolls.
    expect(set(actions, 'overflow')).toBe('');
  });

  it('paints a filled danger action inside the bar’s outline', () => {
    const { container } = render(
      <>
        {(['xs', 'sm'] as const).map((size) => (
          <div
            key={size}
            className={`cds--table-toolbar cds--table-toolbar--${size}`}>
            <TableBatchActions
              shouldShowBatchActions
              totalSelected={1}
              onCancel={() => {}}>
              <TableBatchAction {...{ kind: 'danger' }}>
                Delete
              </TableBatchAction>
              <TableBatchAction
                {...{ kind: 'danger' }}
                hasIconOnly
                renderIcon={() => <svg />}
                iconDescription="Remove"
              />
              <TableBatchAction>Stop</TableBatchAction>
            </TableBatchActions>
          </div>
        ))}
      </>
    );
    /** The margins the rules give the button's painted surface, `::before`. */
    const margins = (button: Element) => {
      const out: Record<string, string> = {};
      for (const { selectorText, style } of rules) {
        if (
          selectorText.endsWith('::before') &&
          button.matches(selectorText.replace(/::before/g, ''))
        ) {
          for (const side of ['margin', 'margin-block']) {
            const value = style.getPropertyValue(side);
            if (value) out[side] = value;
          }
        }
      }
      return out;
    };
    const [xs, sm] = Array.from(
      container.querySelectorAll('.cds--table-toolbar')
    ).map((toolbar) => Array.from(toolbar.querySelectorAll('button')));
    // The bar's outline is 2px; an icon alone stays round.
    expect(margins(xs![0]!)).toEqual({ 'margin-block': '0.125rem' });
    expect(margins(xs![1]!)).toEqual({
      margin: '0.125rem',
      'margin-block': '0.125rem',
    });
    expect(margins(xs![2]!)).toEqual({});
    expect(margins(sm![0]!)).toEqual({});
  });

  it('gives that window no box in a taller toolbar', () => {
    const { scroll } = bar('sm');
    // What is left in the toolbar's row is a unit for each action.
    expect(Array.from(scroll.children, (child) => child.className)).toEqual(
      Array(4).fill('cds-toolbar__unit')
    );
    const display = rules
      .filter((rule) => rule.selectorText.includes('batch-scroll'))
      .filter((rule) => scroll.matches(rule.selectorText))
      .map((rule) => rule.style.getPropertyValue('display'));
    expect(display.filter(Boolean)).toEqual(['contents']);
  });

  /**
   * A 200px window, 8px faded edges, on actions side by side: by default four
   * of 100px. In a right-to-left window they run from its right end and the
   * scroll is negative.
   */
  function lay(
    { scroll, buttons }: ReturnType<typeof bar>,
    widths = [100, 100, 100, 100],
    rtl = false
  ) {
    let left = 0;
    const total = widths.reduce((sum, width) => sum + width, 0);
    scroll.style.setProperty('--cds-motion-soft-edge', '8px');
    scroll.style.direction = rtl ? 'rtl' : 'ltr';
    Object.defineProperties(scroll, {
      scrollWidth: { value: total },
      clientWidth: { value: 200 },
      scrollLeft: {
        get: () => left,
        set: (value: number) => {
          const [min, max] = rtl ? [200 - total, 0] : [0, total - 200];
          left = Math.max(min, Math.min(max, value));
        },
      },
    });
    const at = (from: number, to: number) =>
      ({ left: from, right: to }) as DOMRect;
    scroll.getBoundingClientRect = () => at(0, 200);
    let start = 0;
    widths.forEach((width, i) => {
      const from = start;
      buttons[i]!.getBoundingClientRect = () =>
        rtl
          ? at(200 - from - width - left, 200 - from - left)
          : at(from - left, from + width - left);
      start += width;
    });
  }

  const press = (key: string) =>
    act(() => {
      fireEvent.keyDown(document.activeElement!, { key });
    });

  it('starts the action the keyboard moves to clear of the faded edge', () => {
    const parts = bar('xs');
    lay(parts);
    const { scroll } = parts;
    act(() => parts.buttons[0]!.focus());
    expect(scroll.scrollLeft).toBe(0);
    // In view already or not, it goes to the start.
    press('ArrowRight');
    expect(scroll.scrollLeft).toBe(92);
    press('ArrowRight');
    expect(scroll.scrollLeft).toBe(192);
    // The last stops where the scroll does.
    press('ArrowRight');
    expect(scroll.scrollLeft).toBe(200);
    press('ArrowLeft');
    expect(scroll.scrollLeft).toBe(192);
    press('End');
    // Cancel is outside the window: it stays where it was.
    expect(document.activeElement).toBe(parts.cancel);
    expect(scroll.scrollLeft).toBe(192);
    press('Home');
    expect(scroll.scrollLeft).toBe(0);
  });

  it('keeps an action nearly as wide as the window inside it', () => {
    const parts = bar('xs');
    lay(parts, [100, 196, 100, 100]);
    act(() => parts.buttons[0]!.focus());
    press('ArrowRight');
    // 4px spare, 2px at each side: from 100px in, scrolled 98px.
    expect(parts.scroll.scrollLeft).toBe(98);
  });

  it('shows the start of an action longer than the window', () => {
    const parts = bar('xs');
    lay(parts, [100, 300, 100, 100]);
    act(() => parts.buttons[0]!.focus());
    press('ArrowRight');
    expect(parts.scroll.scrollLeft).toBe(92);
    // And from after it, not its end.
    press('ArrowRight');
    press('ArrowLeft');
    expect(parts.scroll.scrollLeft).toBe(92);
  });

  it('starts an action at the right in a right-to-left window', () => {
    const parts = bar('xs');
    lay(parts, [100, 300, 100, 100], true);
    act(() => parts.buttons[0]!.focus());
    press('ArrowRight');
    expect(document.activeElement).toBe(parts.buttons[1]);
    expect(parts.scroll.scrollLeft).toBe(-92);
  });

  it('cuts no action’s label', () => {
    const { buttons, scroll } = bar('xs');
    const button = buttons[0]!;
    const label = button.querySelector('.cds-toolbar__label')!;
    expect(set(label, 'text-overflow')).toBe('');
    expect(set(label, 'overflow')).toBe('');
    expect(set(button, 'min-inline-size')).toBe('');
    expect(set(scroll.firstElementChild!, 'max-inline-size')).toBe('');
  });

  it('takes no focus from a press on an empty part of the window', () => {
    const { scroll, buttons } = bar('xs');
    Object.defineProperty(scroll, 'clientWidth', { value: 200 });
    // False where the press's default, taking focus, is prevented.
    expect(fireEvent.mouseDown(scroll)).toBe(false);
    expect(fireEvent.mouseDown(scroll.firstElementChild!)).toBe(false);
    expect(fireEvent.mouseDown(buttons[0]!)).toBe(true);
  });

  it('leaves a press alone where the window has no box', () => {
    const { scroll } = bar('sm');
    expect(fireEvent.mouseDown(scroll.firstElementChild!)).toBe(true);
  });

  it('leaves a pressed action where the pointer is', () => {
    const parts = bar('xs');
    lay(parts);
    const button = parts.buttons[2]!;
    const matches = button.matches.bind(button);
    // A pointer's focus is not a visible one.
    button.matches = ((selector: string) =>
      selector !== ':focus-visible' && matches(selector)) as Element['matches'];
    act(() => button.focus());
    expect(parts.scroll.scrollLeft).toBe(0);
  });

  it('fades the window’s edge while there are more actions', async () => {
    const parts = bar('xs');
    lay(parts);
    fireEvent.scroll(parts.scroll);
    await act(() => new Promise((done) => setTimeout(done, 100)));
    expect(parts.scroll.classList).toContain('cds-scroll-edge');
    expect(parts.scroll.hasAttribute('data-soft-edge')).toBe(true);
  });
});

describe('a selection bar on two lines', () => {
  // As above: out of the document while the bar renders.
  beforeAll(() => sheet.remove());
  afterAll(() => document.head.append(sheet));
  afterEach(cleanup);

  it('starts the wrapped actions at the start edge', () => {
    const { count, actions } = bar('sm');
    /** What the rules of exactly this selector, which reaches `element`, set. */
    const declared = (element: Element, selector: string, property: string) => {
      expect(element.matches(selector)).toBe(true);
      return rules
        .filter((rule) => rule.selectorText === selector)
        .map((rule) => rule.style.getPropertyValue(property))
        .join('');
    };
    // The count's margin keeps them at the end of a line they share; wrapped,
    // nothing pushes them.
    expect(
      declared(
        count,
        '.cds-data-table__batch .cds-contextual-bar__count',
        'margin-inline-end'
      )
    ).toBe('auto');
    expect(
      declared(actions, '.cds-data-table__batch-actions', 'margin-inline-start')
    ).toBe('');
  });
});
