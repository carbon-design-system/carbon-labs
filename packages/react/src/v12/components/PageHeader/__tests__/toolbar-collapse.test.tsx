/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

// A collapsed compact header hides its toolbar, unless the focus is in it.
// jsdom has no layout, so the widths and heights are given.

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { createPortal } from 'react-dom';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setReducedMotion } from '../../../vitest.dom';
import { Button } from '@carbon-labs/react-button';
import { Pin } from '@carbon-labs/react-motion-icons';
import { PageHeader } from '../components/PageHeader';

let headerWidth = 390;

const offsetWidth = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  'offsetWidth'
)!;
const rect = Element.prototype.getBoundingClientRect;
const computed = window.getComputedStyle;

/** Expanded 200px; collapsed 48px, or 116px with the toolbar's row. */
function heightOf(el: Element) {
  if (!el.classList.contains('cds-page-header')) {
    return 0;
  }
  if (!el.classList.contains('cds-page-header--collapsed')) {
    return 200;
  }
  const tools = el.querySelector(
    '.cds-page-header__grid .cds-page-header__toolbar'
  );
  return tools && !tools.hasAttribute('hidden') ? 116 : 48;
}

beforeEach(() => {
  headerWidth = 390;
  setReducedMotion(true);
  window.getComputedStyle = (el) => computed(el);
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    get: () => headerWidth,
  });
  Element.prototype.getBoundingClientRect = function box(this: Element) {
    const width = this.classList.contains('cds-page-header__grid')
      ? headerWidth - 32
      : this.hasAttribute('data-ph-key')
        ? 118
        : 0;
    const height = heightOf(this);
    return {
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: width,
      bottom: height,
      width,
      height,
    } as DOMRect;
  };
});

afterEach(() => {
  cleanup();
  window.getComputedStyle = computed;
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', offsetWidth);
  Element.prototype.getBoundingClientRect = rect;
});

/** A letting go waits for the focus to land. */
const settle = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 10));
  });

const header = () => document.querySelector<HTMLElement>('.cds-page-header')!;
const toolbar = () =>
  document.querySelector<HTMLElement>(
    '.cds-page-header__grid .cds-page-header__toolbar'
  )!;
const button = (name: string) =>
  [
    ...document.querySelectorAll<HTMLElement>('.cds-page-header__grid button'),
  ].find((b) => b.textContent?.trim() === name)!;

function Subject({
  collapsed,
  filter = true,
  actions = 1,
  bar = false,
  toggle = false,
}: {
  collapsed: boolean;
  toggle?: boolean;
  filter?: boolean;
  actions?: number;
  bar?: boolean;
}) {
  return (
    <>
      <PageHeader
        title="Atlas"
        collapseHeader={collapsed}
        hasCollapseHeaderToggle={toggle}
        actionBarItems={
          bar
            ? [{ key: 'pin', renderIcon: Pin, iconDescription: 'Pin' }]
            : undefined
        }
        toolbar={
          <>
            {filter && <Button>Filter</Button>}
            <Button>View</Button>
          </>
        }
        pageActions={[
          { key: 'deploy', label: 'Deploy' },
          { key: 'share', label: 'Share' },
          { key: 'export', label: 'Export' },
        ].slice(0, actions)}
      />
      <button type="button">Below</button>
    </>
  );
}

const below = () =>
  [...document.querySelectorAll('button')].find(
    (b) => b.textContent === 'Below'
  )!;

describe('PageHeader: a collapsed compact header hides its toolbar', () => {
  it('hides it, and leaves it mounted', () => {
    const view = render(<Subject collapsed={false} />);
    const node = toolbar();
    expect(node.hidden).toBe(false);
    view.rerender(<Subject collapsed />);
    expect(toolbar()).toBe(node);
    expect(node.hidden).toBe(true);
    expect(header().dataset.phTools).toBe('away');
    view.rerender(<Subject collapsed={false} />);
    expect(node.hidden).toBe(false);
    expect(header().dataset.phTools).toBeUndefined();
  });

  it('keeps it from md up', () => {
    headerWidth = 1024;
    render(<Subject collapsed />);
    expect(toolbar().hidden).toBe(false);
  });

  it('keeps it while it has the focus, until the focus leaves', async () => {
    const view = render(<Subject collapsed={false} />);
    act(() => button('Filter').focus());
    view.rerender(<Subject collapsed />);
    expect(toolbar().hidden).toBe(false);
    expect(document.activeElement).toBe(button('Filter'));
    // Within the toolbar it stays.
    act(() => button('View').focus());
    await settle();
    expect(toolbar().hidden).toBe(false);
    act(() => below().focus());
    await settle();
    expect(toolbar().hidden).toBe(true);
    expect(document.activeElement).toBe(below());
  });

  it('keeps Tab’s focus on the page actions it went to', async () => {
    const user = userEvent.setup();
    const view = render(<Subject collapsed={false} />);
    act(() => button('View').focus());
    view.rerender(<Subject collapsed />);
    await user.tab();
    await settle();
    expect(toolbar().hidden).toBe(true);
    // The action, or the menu it folded into.
    expect([button('Deploy'), button('Page actions')]).toContain(
      document.activeElement
    );
  });

  it('holds its rows still until a press ends, so the click lands', async () => {
    const view = render(<Subject collapsed={false} />);
    act(() => button('Filter').focus());
    view.rerender(<Subject collapsed />);
    fireEvent.pointerDown(below());
    act(() => below().focus());
    await settle();
    expect(toolbar().hidden).toBe(false);
    fireEvent.pointerUp(below());
    await settle();
    expect(toolbar().hidden).toBe(true);
  });

  it('keeps it when the window loses the focus', async () => {
    const view = render(<Subject collapsed={false} />);
    act(() => button('Filter').focus());
    view.rerender(<Subject collapsed />);
    fireEvent.blur(button('Filter'));
    await settle();
    expect(document.activeElement).toBe(button('Filter'));
    expect(toolbar().hidden).toBe(false);
  });

  it('does not hold it for a control that went while focused', () => {
    const view = render(<Subject collapsed={false} />);
    act(() => button('Filter').focus());
    view.rerender(<Subject collapsed={false} filter={false} />);
    view.rerender(<Subject collapsed filter={false} />);
    expect(toolbar().hidden).toBe(true);
  });

  it('gives the focus of an action that folds away to its menu', () => {
    // A bar button leaves the title's row too little for all three.
    const view = render(<Subject collapsed={false} actions={3} bar />);
    act(() => button('Share').focus());
    view.rerender(<Subject collapsed actions={3} bar />);
    expect(header().dataset.overflow?.split(' ')).toContain('page-actions');
    expect(document.activeElement).toBe(button('Page actions'));
  });

  it('gives the kept room the row it lets go, so nothing below moves', async () => {
    const { container } = render(
      <div style={{ overflowY: 'auto' }}>
        <Subject collapsed={false} />
      </div>
    );
    const scroller = container.firstElementChild as HTMLElement;
    const kept = () => header().style.marginBlockEnd;
    act(() => button('Filter').focus());
    Object.defineProperty(scroller, 'scrollTop', {
      configurable: true,
      value: 100,
    });
    fireEvent.scroll(scroller);
    expect(header().classList).toContain('cds-page-header--collapsed');
    // 200 expanded, 116 with the toolbar's row.
    expect(kept()).toBe('84px');
    act(() => below().focus());
    await settle();
    expect(toolbar().hidden).toBe(true);
    // 48 now: the two still add up to 200.
    expect(kept()).toBe('152px');
  });
});

describe('PageHeader: widening a collapsed compact header', () => {
  const observers = new Set<Watch>();
  class Watch {
    targets = new Set<Element>();
    constructor(readonly callback: (entries: unknown[]) => void) {
      observers.add(this);
    }
    observe(el: Element) {
      this.targets.add(el);
    }
    unobserve(el: Element) {
      this.targets.delete(el);
    }
    disconnect() {
      observers.delete(this);
    }
  }
  const Real = window.ResizeObserver;

  beforeEach(() => {
    window.ResizeObserver = Watch as unknown as typeof ResizeObserver;
    // The toolbar is 200px where it is laid out, and nothing where hidden.
    Element.prototype.getBoundingClientRect = function box(this: Element) {
      const width = this.closest('[hidden]')
        ? 0
        : this.classList.contains('cds-page-header__grid')
          ? headerWidth - 32
          : this.parentElement?.classList.contains('cds-page-header__toolbar')
            ? 100
            : this.hasAttribute('data-ph-key')
              ? 118
              : this.getAttribute('data-ph-size') === 'title-floor'
                ? 128
                : 0;
      return { x: 0, y: 0, top: 0, left: 0, right: width, width } as DOMRect;
    };
  });
  afterEach(() => {
    window.ResizeObserver = Real;
    observers.clear();
  });

  it('has the toolbar’s width in the first fit', async () => {
    render(<Subject collapsed actions={3} />);
    expect(toolbar().hidden).toBe(true);
    expect(header().dataset.overflow).toBe('page-actions');
    const seen: MutationRecord[] = [];
    const changes = new MutationObserver((records) => seen.push(...records));
    changes.observe(header(), { attributeFilter: ['data-overflow'] });
    headerWidth = 700;
    await act(async () => {
      for (const o of [...observers]) {
        if (o.targets.has(header())) {
          o.callback([
            {
              target: header(),
              borderBoxSize: [{ inlineSize: headerWidth }],
            },
          ]);
        }
      }
    });
    expect(toolbar().hidden).toBe(false);
    expect(header().dataset.overflow).toBe('page-actions');
    // Never unfolded on the way: a fit without the toolbar would have.
    seen.push(...changes.takeRecords());
    changes.disconnect();
    expect(seen).toEqual([]);
  });
});

/** Frames enough for a removed control to be noticed. */
const frames = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 120));
  });

describe('PageHeader: the held toolbar and focus that leaves or is lent', () => {
  let dialog: HTMLElement | null = null;
  const openDialog = () => {
    dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.innerHTML = '<button type="button">Apply</button>';
    document.body.appendChild(dialog);
    return dialog.querySelector('button')!;
  };
  afterEach(() => {
    dialog?.remove();
    dialog = null;
  });

  const press = (el: Element) => {
    fireEvent.pointerDown(el);
    fireEvent.pointerUp(el);
  };

  it('goes in the toggle’s own move when a press took the focus', async () => {
    render(<Subject collapsed={false} toggle />);
    const toggle = document.querySelector<HTMLElement>(
      '.cds-page-header__grid [data-ph-item="toggle"]'
    )!;
    const control = toggle.matches('button')
      ? toggle
      : toggle.querySelector('button')!;
    act(() => button('View').focus());
    // As a browser presses it: the focus moves at the press, the click follows.
    fireEvent.pointerDown(control);
    act(() => control.focus());
    await settle();
    fireEvent.pointerUp(control);
    fireEvent.click(control);
    expect(header().classList).toContain('cds-page-header--collapsed');
    expect(toolbar().hidden).toBe(true);
  });

  it('stays while a dialog has the focus, so it can give it back', async () => {
    const { rerender } = render(<Subject collapsed={false} />);
    rerender(<Subject collapsed />);
    rerender(<Subject collapsed={false} />);
    act(() => button('View').focus());
    rerender(<Subject collapsed />);
    const apply = openDialog();
    act(() => apply.focus());
    await settle();
    expect(toolbar().hidden).toBe(false);
    // A press on the dialog's own bare surface leaves the focus on the page.
    act(() => apply.blur());
    press(dialog!);
    await settle();
    expect(toolbar().hidden).toBe(false);
    act(() => button('View').focus());
    await settle();
    expect(toolbar().hidden).toBe(false);
  });

  it('waits from a dialog’s close button until the focus is back', async () => {
    const { rerender } = render(<Subject collapsed={false} />);
    act(() => button('View').focus());
    rerender(<Subject collapsed />);
    const apply = openDialog();
    act(() => apply.focus());
    await settle();
    // Its close button takes the focus, then leaves it on the page a moment.
    const close = dialog!.appendChild(document.createElement('button'));
    act(() => close.focus());
    act(() => close.blur());
    await settle();
    expect(toolbar().hidden).toBe(false);
  });

  it('can still be let go after the focus comes straight back', async () => {
    const { rerender } = render(<Subject collapsed={false} />);
    act(() => button('View').focus());
    rerender(<Subject collapsed />);
    // Out and back before the release is drawn.
    await act(async () => {
      button('View').blur();
      await new Promise((r) => setTimeout(r, 5));
      button('View').focus();
    });
    act(() => below().focus());
    await settle();
    expect(toolbar().hidden).toBe(true);
  });

  it('stays when it collapses under an open dialog', async () => {
    const { rerender } = render(<Subject collapsed={false} />);
    act(() => button('View').focus());
    const apply = openDialog();
    act(() => apply.focus());
    await settle();
    rerender(<Subject collapsed />);
    expect(toolbar().hidden).toBe(false);
  });

  it('goes when the dialog’s focus moves on to the page', async () => {
    const { rerender } = render(<Subject collapsed={false} />);
    act(() => button('View').focus());
    rerender(<Subject collapsed />);
    const apply = openDialog();
    act(() => apply.focus());
    await settle();
    act(() => below().focus());
    await settle();
    expect(toolbar().hidden).toBe(true);
  });

  it('goes at the next press once a dialog closed and gave nothing back', async () => {
    const { rerender } = render(<Subject collapsed={false} />);
    act(() => button('View').focus());
    rerender(<Subject collapsed />);
    const apply = openDialog();
    act(() => apply.focus());
    await settle();
    dialog!.remove();
    press(document.body);
    await settle();
    expect(toolbar().hidden).toBe(true);
  });

  it('goes when the focused control removes itself', async () => {
    const { rerender } = render(<Subject collapsed={false} />);
    act(() => button('Filter').focus());
    rerender(<Subject collapsed />);
    rerender(<Subject collapsed filter={false} />);
    await frames();
    expect(document.activeElement).toBe(document.body);
    expect(toolbar().hidden).toBe(true);
  });

  it('stays when the focus moves on to a neighbor of a removed control', async () => {
    const { rerender } = render(<Subject collapsed={false} />);
    act(() => button('Filter').focus());
    rerender(<Subject collapsed />);
    rerender(<Subject collapsed filter={false} />);
    // After the removal is seen, as an app's own effect would move it.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    act(() => button('View').focus());
    await frames();
    expect(toolbar().hidden).toBe(false);
  });
});

describe('PageHeader: the hidden toolbar in a move', () => {
  const animate = Element.prototype.animate;
  afterEach(() => {
    Element.prototype.animate = animate;
  });

  it('is never moved: it is nowhere', () => {
    setReducedMotion(false);
    const given = Element.prototype.getBoundingClientRect;
    // The toolbar has a place of its own while it is shown.
    Element.prototype.getBoundingClientRect = function box(this: Element) {
      if (!this.classList.contains('cds-page-header__toolbar')) {
        return given.call(this);
      }
      const shown = !this.hasAttribute('hidden');
      const [x, y] = shown ? [16, 120] : [0, 0];
      return { x, y, left: x, top: y, width: 0, height: 0 } as DOMRect;
    };
    const moved: Element[] = [];
    Element.prototype.animate = function spy(this: Element, ...args) {
      moved.push(this);
      return animate.apply(this, args);
    };
    const { rerender } = render(<Subject collapsed={false} actions={2} />);
    rerender(<Subject collapsed actions={2} />);
    expect(toolbar().hidden).toBe(true);
    expect(moved.length).toBeGreaterThan(0);
    expect(moved).not.toContain(toolbar());
  });
});

describe('PageHeader: a tapped or clicked button does not hold the toolbar', () => {
  const matches = Element.prototype.matches;
  // As a browser has it after a tap: the button keeps the focus, and it isn't
  // `:focus-visible`. (jsdom says it is for any focus.)
  beforeEach(() => {
    Element.prototype.matches = function tapped(this: Element, selector) {
      return selector === ':focus-visible'
        ? false
        : matches.call(this, selector);
    };
  });
  afterEach(() => {
    Element.prototype.matches = matches;
  });

  const scroll = async () => {
    fireEvent.scroll(document);
    await settle();
  };

  /** A header whose toolbar has a popup's trigger. */
  function Popup({
    collapsed,
    menu,
    popover,
    tooltip,
  }: {
    collapsed: boolean;
    menu?: boolean;
    popover?: boolean;
    tooltip?: boolean;
  }) {
    return (
      <>
        <PageHeader
          title="Atlas"
          collapseHeader={collapsed}
          toolbar={
            <>
              <button type="button" aria-haspopup="menu" aria-expanded={!!menu}>
                Menu
              </button>
              <span className={popover ? 'cds-popover-container--open' : ''}>
                <button type="button">Options</button>
              </span>
              <span
                className={tooltip ? 'cds--tooltip cds--popover--open' : ''}>
                <button type="button">Refresh</button>
              </span>
            </>
          }
        />
        <button type="button">Below</button>
      </>
    );
  }

  it('goes as it collapses, and takes the focus off what it hides', async () => {
    const { rerender } = render(<Subject collapsed={false} />);
    act(() => button('Filter').focus());
    rerender(<Subject collapsed />);
    await settle();
    expect(toolbar().hidden).toBe(true);
    expect(document.activeElement).toBe(document.body);
  });

  it('leaves the focus where it is from md up, where nothing is hidden', () => {
    headerWidth = 1024;
    const { rerender } = render(<Subject collapsed={false} />);
    act(() => button('Filter').focus());
    rerender(<Subject collapsed />);
    expect(toolbar().hidden).toBe(false);
    expect(document.activeElement).toBe(button('Filter'));
  });

  it('is not held by a tooltip', async () => {
    const { rerender } = render(<Popup collapsed={false} tooltip />);
    act(() => button('Refresh').focus());
    rerender(<Popup collapsed tooltip />);
    await settle();
    expect(toolbar().hidden).toBe(true);
  });

  it.each([
    ['a menu', { menu: true }, 'Menu'],
    ['a popover', { popover: true }, 'Options'],
  ])(
    'stays while %s is open, and goes at the next scroll after',
    async (_, open, name) => {
      const { rerender } = render(<Popup collapsed={false} {...open} />);
      act(() => button(name).focus());
      rerender(<Popup collapsed {...open} />);
      await scroll();
      expect(toolbar().hidden).toBe(false);
      expect(document.activeElement).toBe(button(name));
      // Closed, the focus back on its trigger.
      rerender(<Popup collapsed />);
      expect(toolbar().hidden).toBe(false);
      await scroll();
      expect(toolbar().hidden).toBe(true);
      expect(document.activeElement).toBe(document.body);
    }
  );

  // Safari doesn't focus a button that is tapped.
  it('stays while a menu is open with no focus in it', async () => {
    const { rerender } = render(<Popup collapsed={false} menu />);
    rerender(<Popup collapsed menu />);
    await scroll();
    expect(toolbar().hidden).toBe(false);
    rerender(<Popup collapsed />);
    await scroll();
    expect(toolbar().hidden).toBe(true);
  });

  it('stays when the focus leaves an open menu for the page’s own surface', async () => {
    const { rerender } = render(<Popup collapsed={false} menu />);
    act(() => button('Menu').focus());
    rerender(<Popup collapsed menu />);
    act(() => button('Menu').blur());
    await settle();
    expect(toolbar().hidden).toBe(false);
    rerender(<Popup collapsed />);
    await scroll();
    expect(toolbar().hidden).toBe(true);
  });

  it('stays under a dialog it opened, and goes at a scroll once that closes', async () => {
    const { rerender } = render(<Subject collapsed={false} />);
    act(() => button('View').focus());
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.innerHTML = '<button type="button">Apply</button>';
    document.body.appendChild(dialog);
    act(() => dialog.querySelector('button')!.focus());
    await settle();
    rerender(<Subject collapsed />);
    await scroll();
    expect(toolbar().hidden).toBe(false);
    // Closed, the focus given back.
    act(() => button('View').focus());
    dialog.remove();
    await scroll();
    expect(toolbar().hidden).toBe(true);
  });
});

// A control that focuses itself in the gesture (ContentSwitcher) is
// `:focus-visible` after a touch, as jsdom says any focus is.
describe('PageHeader: the focus a pointer gave does not hold the toolbar', () => {
  const tap = (el: HTMLElement) => {
    fireEvent.pointerDown(el);
    act(() => el.focus());
    fireEvent.pointerUp(el);
  };

  it('goes as it collapses', async () => {
    const { rerender } = render(<Subject collapsed={false} />);
    tap(button('View'));
    rerender(<Subject collapsed />);
    await settle();
    expect(toolbar().hidden).toBe(true);
    expect(document.activeElement).toBe(document.body);
  });

  it('stays for the keyboard’s focus after a tap', async () => {
    const { rerender } = render(<Subject collapsed={false} />);
    tap(button('View'));
    fireEvent.keyDown(document.activeElement!, { key: 'Tab' });
    act(() => button('Filter').focus());
    rerender(<Subject collapsed />);
    await settle();
    expect(toolbar().hidden).toBe(false);
    expect(document.activeElement).toBe(button('Filter'));
  });

  it('stays once a key is pressed on the tapped button', async () => {
    const { rerender } = render(<Subject collapsed={false} />);
    tap(button('View'));
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    rerender(<Subject collapsed />);
    await settle();
    expect(toolbar().hidden).toBe(false);
  });

  it('stays for a tapped text field', async () => {
    const header = (collapsed: boolean) => (
      <PageHeader
        title="Atlas"
        collapseHeader={collapsed}
        toolbar={<input type="search" aria-label="Find" />}
      />
    );
    const { rerender } = render(header(false));
    const field = screen.getByRole('searchbox', { name: 'Find' });
    tap(field);
    rerender(header(true));
    await settle();
    expect(toolbar().hidden).toBe(false);
    expect(document.activeElement).toBe(field);
  });
});

describe('PageHeader: a dialog that keeps the focus to itself', () => {
  const scroll = async () => {
    fireEvent.scroll(document);
    await settle();
  };

  it('goes at a scroll once the focus has left a non-modal dialog that stays open', async () => {
    const { rerender } = render(<Subject collapsed={false} />);
    act(() => button('View').focus());
    rerender(<Subject collapsed />);
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.innerHTML = '<button type="button">Apply</button>';
    document.body.appendChild(dialog);
    const apply = dialog.querySelector('button')!;
    act(() => apply.focus());
    await settle();
    // A press on the page's own surface: the dialog stays, the focus is nowhere.
    act(() => apply.blur());
    fireEvent.pointerDown(document.body);
    fireEvent.pointerUp(document.body);
    await scroll();
    expect(toolbar().hidden).toBe(true);
    dialog.remove();
  });

  // A dialog of a toolbar control's own, drawn in the page's body: its focus
  // reaches the toolbar's handlers, and its removal is not the toolbar's.
  function Own({ open, apply }: { open: boolean; apply: boolean }) {
    return (
      <>
        <Button>View</Button>
        {open &&
          createPortal(
            <div role="dialog">
              {apply && <button type="button">Apply</button>}
            </div>,
            document.body
          )}
      </>
    );
  }
  const own = (collapsed: boolean, open: boolean, apply = true) => (
    <PageHeader
      title="Atlas"
      collapseHeader={collapsed}
      toolbar={<Own open={open} apply={apply} />}
    />
  );
  /** Collapsed, with the focus in the toolbar control's own dialog. */
  const inOwnDialog = async () => {
    const drawn = render(own(false, false));
    act(() => button('View').focus());
    drawn.rerender(own(false, true));
    act(() => screen.getByRole('button', { name: 'Apply' }).focus());
    await settle();
    drawn.rerender(own(true, true));
    expect(toolbar().hidden).toBe(false);
    return drawn;
  };

  it('goes once a dialog from inside the toolbar closes and returns no focus', async () => {
    const { rerender } = await inOwnDialog();
    rerender(own(true, false));
    expect(document.activeElement).toBe(document.body);
    await frames();
    await scroll();
    expect(toolbar().hidden).toBe(true);
  });

  it('stays while that dialog is open, though the focused button has gone', async () => {
    const { rerender } = await inOwnDialog();
    rerender(own(true, true, false));
    expect(document.activeElement).toBe(document.body);
    await frames();
    await scroll();
    expect(toolbar().hidden).toBe(false);
  });

  it('goes once that dialog is only hidden, still in the page', async () => {
    const { rerender } = await inOwnDialog();
    const dialog = screen.getByRole('dialog') as HTMLElement;
    // jsdom has no layout to ask: a hidden element says so here.
    dialog.checkVisibility = () => false;
    // The focused button goes, so the focus falls without a blur.
    rerender(own(true, true, false));
    await frames();
    await scroll();
    expect(toolbar().hidden).toBe(true);
  });
});
