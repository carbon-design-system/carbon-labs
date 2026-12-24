/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

// What the page does as the shell's panel opens and closes: the person's place
// kept (keepPlace.ts) and, `panelPush="held"`, the room made with the page
// holding still (heldPush.ts). jsdom has no layout: the boxes are given, the
// column 1000px wide with the panel 300px in from its end, and the row moves
// down 200px while the column has a margin (what's above it restacked).

import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState, type ComponentProps } from 'react';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest';
import { setReducedMotion } from '../../../vitest.dom';
import {
  SidePanel,
  type SidePanelPlacement,
} from '@carbon-labs/react-side-panel';
import { AppShell, type AppShellProps } from '../index';

setReducedMotion(true);

const col = () =>
  document.querySelector<HTMLElement>('.cds-app-shell__main-col')!;
const viewport = () =>
  document.querySelector<HTMLElement>('.cds-app-shell__main-viewport')!;
const margin = () =>
  col().style.marginInlineEnd || col().style.marginInlineStart;

let colWidth = 1000;
/** The row's top in the page, laid out, with no room made. */
let rowAt = 300;
let shift = 200;
/** How far the panel sits in from the column's end edge. */
let inset = 0;
/** The panel's width; `lg` is half as wide again. */
let panelWidth = 300;
const widthOf = (el: Element) =>
  el.classList.contains('cds-side-panel--lg') ? 450 : panelWidth;

const box = (left: number, top: number, width: number, height: number) =>
  ({
    x: left,
    y: top,
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
  }) as DOMRect;

const rect = Element.prototype.getBoundingClientRect;
const offsetWidth = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  'offsetWidth'
)!;

beforeEach(() => {
  colWidth = 1000;
  rowAt = 300;
  shift = 200;
  inset = 0;
  panelWidth = 300;
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const main = col();
    const made =
      parseFloat(
        main?.style.marginInlineEnd || main?.style.marginInlineStart || '0'
      ) || 0;
    if (this.classList.contains('cds-app-shell__main-col')) {
      return box(
        this.getAttribute('style')?.includes('start') ? made : 0,
        0,
        colWidth - made,
        800
      );
    }
    if (this.classList.contains('cds-app-shell__panel')) {
      return this.classList.contains('cds-side-panel--start')
        ? box(0, 0, 300, 800)
        : box(colWidth - 300 - inset, 0, 300, 800);
    }
    if (this.classList.contains('cds-app-shell__main-viewport')) {
      return box(0, 0, colWidth - made, 800);
    }
    // A list that scrolls by itself, lower in the page: it moves as a whole.
    if (this.hasAttribute('data-list')) {
      const scroll = viewport().scrollTop;
      return box(0, 200 + (made ? shift : 0) - scroll, 100, 360);
    }
    if (this.hasAttribute('data-listed')) {
      const list = this.closest<HTMLElement>('[data-list]')!;
      return box(
        0,
        list.getBoundingClientRect().top + 80 - list.scrollTop,
        100,
        40
      );
    }
    if (this.closest('[hidden]')) {
      return box(0, 0, 0, 0);
    }
    // A section round the row: it moves with it.
    if (this.matches('[data-row], [data-section]')) {
      const scroll = viewport().scrollTop;
      return box(0, rowAt + (shift * made) / 300 - scroll, 100, 40);
    }
    return box(0, 0, 0, 0);
  };
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    get(this: HTMLElement) {
      return this.classList.contains('cds-side-panel') ? widthOf(this) : 0;
    },
  });
});

afterEach(() => {
  Element.prototype.getBoundingClientRect = rect;
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', offsetWidth);
  setReducedMotion(true);
  vi.unstubAllGlobals();
});

/** A panel of the app's own: no SidePanel once closed, so no closing push. */
function Wrapped({ open, ...rest }: ComponentProps<typeof SidePanel>) {
  return open ? <SidePanel open {...rest} /> : null;
}

/** A page with a row that opens the panel; `scroll` is where it starts. */
function Page({
  placement,
  open: initial = false,
  unmounts = false,
  closed = false,
  listed = false,
  floats = false,
  gone = false,
  swapped = '',
  wraps = false,
  size,
  ...shell
}: Partial<AppShellProps> & {
  placement?: SidePanelPlacement;
  open?: boolean;
  /** The panel element is there only while open. */
  unmounts?: boolean;
  /** The app has closed it, whatever was pressed. */
  closed?: boolean;
  /** A list that scrolls by itself, its row opening the panel too. */
  listed?: boolean;
  /** The panel floats over the page. */
  floats?: boolean;
  /** The app has taken the panel out of the tree. */
  gone?: boolean;
  /** Its key: another one is another panel. */
  swapped?: string;
  /** The panel is a component of the app's own, nothing once closed. */
  wraps?: boolean;
  size?: 'md' | 'lg';
}) {
  const [asked, setOpen] = useState(initial);
  const open = asked && !closed;
  const Panel = wraps ? Wrapped : SidePanel;
  const panel = (
    <Panel
      key={swapped}
      open={open}
      frame={floats ? 'floating' : undefined}
      title="Row"
      size={size}
      placement={placement}
      onRequestClose={() => setOpen(false)}
    />
  );
  return (
    <AppShell
      scope="container"
      sizeClass="large"
      frame="inset"
      windowScroller={false}
      panel={gone || (unmounts && !open) ? undefined : panel}
      {...shell}>
      <div data-section="">
        <button type="button" data-row="" onClick={() => setOpen(true)}>
          Open row
        </button>
      </div>
      <button type="button" onClick={() => setOpen(false)}>
        Done
      </button>
      {listed && (
        <div data-list="" style={{ overflowY: 'auto' }}>
          <button type="button" data-listed="" onClick={() => setOpen(true)}>
            Listed row
          </button>
        </div>
      )}
    </AppShell>
  );
}

/** The same shell, its panel closed by the app in the commit that changes its class. */
function Closed({ sizeClass }: { sizeClass: AppShellProps['sizeClass'] }) {
  return <Page panelPush="held" sizeClass={sizeClass} closed />;
}

/** A scroller (the page's), which jsdom leaves at 0, holding what it is set to. */
function scrollable(top: number, el: HTMLElement = viewport()) {
  let at = top;
  Object.defineProperty(el, 'scrollTop', {
    configurable: true,
    get: () => at,
    set: (v: number) => {
      at = v;
    },
  });
  Object.defineProperty(el, 'scrollHeight', {
    configurable: true,
    value: 3000,
  });
  Object.defineProperty(el, 'clientHeight', { configurable: true, value: 800 });
  return el;
}

const section = () => document.querySelector('[data-section]')!;

/** Every animation played, and whether it was canceled; `getAnimations` answers with them. */
function watchAnimations() {
  const played: { el: Element; canceled: boolean; a: Animation }[] = [];
  const animate = Element.prototype.animate;
  const spies = [
    vi.spyOn(Element.prototype, 'animate').mockImplementation(function (
      this: Element,
      keys,
      options
    ) {
      const a = animate.call(this, keys, options);
      const run = { el: this, canceled: false, a };
      a.cancel = () => {
        run.canceled = true;
      };
      played.push(run);
      return a;
    }),
    vi.spyOn(Element.prototype, 'getAnimations').mockImplementation(function (
      this: Element
    ) {
      return played.filter((p) => p.el === this).map((p) => p.a);
    }),
  ];
  onTestFinished(() => spies.forEach((s) => s.mockRestore()));
  return played;
}

const press = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Open row' }));
const done = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
const frames = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 120));
  });

describe('the person’s place, as the shell makes room', () => {
  describe.each(['reveal', 'held'] as const)('panelPush="%s"', (panelPush) => {
    it('keeps the pressed row where it was, open and closed', async () => {
      render(<Page panelPush={panelPush} />);
      const vp = scrollable(100);
      press();
      expect(margin()).not.toBe('');
      // The row went down 200px with the new layout: the scroll followed it.
      expect(vp.scrollTop).toBe(300);
      await frames();
      expect(vp.style.overflowAnchor).toBe('');
      done();
      expect(margin()).toBe('');
      expect(vp.scrollTop).toBe(100);
    });

    it('closed by Escape, keeps it where it is then, not where it opened', async () => {
      render(<Page panelPush={panelPush} />);
      const vp = scrollable(100);
      press();
      await frames();
      vp.scrollTop = 350;
      fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
      // 150px from the view's top before (300 + 200 - 350): 150px after.
      expect(vp.scrollTop).toBe(150);
    });
  });

  it('a row in a list that scrolls by itself: the page follows the list, the list stays', async () => {
    render(<Page listed />);
    const vp = scrollable(100);
    const list = scrollable(20, document.querySelector('[data-list]')!);
    const row = screen.getByRole('button', { name: 'Listed row' });
    const at = row.getBoundingClientRect().top;
    fireEvent.click(row);
    expect(row.getBoundingClientRect().top).toBe(at);
    expect([vp.scrollTop, list.scrollTop]).toEqual([300, 20]);
    await frames();
    done();
    expect(row.getBoundingClientRect().top).toBe(at);
    expect([vp.scrollTop, list.scrollTop]).toEqual([100, 20]);
  });

  // A smooth scroll the app starts is within a pixel of where it was for a
  // frame or two: written over, it stops there.
  it.each([
    // The keeper's own write lands on 300: the middle of a page, or its end.
    ['part way down', 3000],
    ['at the page’s end', 1100],
  ])('leaves a scroll that has only just started, %s', async (_, height) => {
    render(<Page />);
    const vp = scrollable(100);
    Object.defineProperty(vp, 'scrollHeight', {
      configurable: true,
      value: height,
    });
    press();
    expect(vp.scrollTop).toBe(300);
    const started = 299;
    vp.scrollTop = started;
    await frames();
    expect(vp.scrollTop).toBe(started);
    expect(vp.style.overflowAnchor).toBe('');
  });

  // `scroll-behavior: smooth` animates a `scrollTop` write: the row
  // would be seen to travel, and the next frame would let go of it.
  it('puts the row back at once on a page that scrolls smoothly', async () => {
    render(<Page />);
    const vp = scrollable(100);
    let at = 100;
    Object.defineProperty(vp, 'scrollTop', {
      configurable: true,
      get: () => at,
      // Smooth, a write has moved nothing yet when it is read back.
      set: (v: number) => {
        if (vp.style.scrollBehavior === 'auto') at = v;
      },
    });
    press();
    expect(vp.scrollTop).toBe(300);
    await frames();
    done();
    expect(vp.scrollTop).toBe(100);
  });

  it('lets go when the person scrolls, and leaves their place', async () => {
    render(<Page />);
    const vp = scrollable(100);
    press();
    fireEvent.wheel(window);
    expect(vp.style.overflowAnchor).toBe('');
    vp.scrollTop = 900;
    await frames();
    expect(vp.scrollTop).toBe(900);
  });

  it('lets go when something else scrolls the page', async () => {
    render(<Page />);
    const vp = scrollable(100);
    press();
    vp.scrollTop = 1000;
    await frames();
    expect(vp.scrollTop).toBe(1000);
    expect(vp.style.overflowAnchor).toBe('');
  });

  // A page section on its way out stays in the DOM, inert, sliding.
  it.each([
    ['goes inert, sliding out', 'inert', 8],
    ['stops being rendered', 'hidden', 0],
  ])('lets go of a row that %s', async (_, attribute, slide) => {
    render(<Page />);
    const vp = scrollable(100);
    press();
    expect(vp.scrollTop).toBe(300);
    section().setAttribute(attribute, '');
    rowAt += slide;
    await frames();
    expect(vp.scrollTop).toBe(300);
    expect(vp.style.overflowAnchor).toBe('');
  });

  it('nor follows it as the page resizes', () => {
    let resized = () => {};
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private cb: () => void) {}
        observe(el: Element) {
          if (el.classList.contains('cds-app-shell__main')) resized = this.cb;
        }
        unobserve() {}
        disconnect() {}
      }
    );
    render(<Page />);
    const vp = scrollable(100);
    press();
    section().setAttribute('inert', '');
    rowAt += 8;
    resized();
    expect(vp.scrollTop).toBe(300);
  });

  it('a pressed row on its way out is passed over: what stays is kept', async () => {
    const { rerender } = render(<Page listed />);
    const vp = scrollable(100);
    scrollable(20, document.querySelector('[data-list]')!);
    fireEvent.click(screen.getByRole('button', { name: 'Listed row' }));
    await frames();
    document.querySelector('[data-list]')!.setAttribute('inert', '');
    rerender(<Page listed closed />);
    // The section at the top of the view, back where it was.
    expect(vp.scrollTop).toBe(100);
  });

  // An app's own dialog makes what is round the shell inert.
  it('keeps the row with the whole shell inert, opening and closing', async () => {
    const { container } = render(<Page />);
    const vp = scrollable(100);
    container.setAttribute('inert', '');
    press();
    expect(vp.scrollTop).toBe(300);
    await frames();
    done();
    expect(vp.scrollTop).toBe(100);
  });

  it('a row out of view is not scrolled back to', async () => {
    render(<Page />);
    const vp = scrollable(100);
    press();
    await frames();
    vp.scrollTop = 1500;
    done();
    expect(vp.scrollTop).toBe(1500);
  });

  it('leaves the scroll alone where the panel is over the page', () => {
    render(<Page sizeClass="medium" />);
    const vp = scrollable(100);
    press();
    expect(margin()).toBe('');
    expect(vp.scrollTop).toBe(100);
  });
});

describe.each(['reveal', 'held'] as const)(
  'the room of an open panel, panelPush="%s"',
  (panelPush) => {
    const page = (props: Parameters<typeof Page>[0]) => (
      <Page panelPush={panelPush} sizeClass="large" {...props} />
    );
    /** Opened over the page, then the class goes over to push. */
    const crossed = (props: Parameters<typeof Page>[0] = {}) => {
      const view = render(page({ ...props, sizeClass: 'medium' }));
      press();
      view.rerender(page(props));
      return view;
    };

    it('is none for a floating panel going over to push', () => {
      const { rerender } = crossed({ floats: true });
      expect(margin()).toBe('');
      rerender(page({ floats: true, closed: true }));
      expect(margin()).toBe('');
    });

    it('is given back as the panel starts floating, and taken as it stops', () => {
      const { rerender } = crossed();
      expect(margin()).toBe('300px');
      rerender(page({ floats: true }));
      expect(margin()).toBe('');
      rerender(page({}));
      expect(margin()).toBe('300px');
      done();
      expect(margin()).toBe('');
    });

    it('goes with a panel taken out of the tree while open', () => {
      const { rerender } = crossed();
      expect(margin()).toBe('300px');
      rerender(page({ gone: true }));
      expect(margin()).toBe('');
    });

    it('goes with a panel that is not rendered once closed, the row kept', () => {
      const { rerender } = crossed({ wraps: true });
      expect(margin()).toBe('300px');
      const vp = scrollable(300);
      // The row was pressed over the page: closing, it is kept where it is now.
      rerender(page({ wraps: true, closed: true }));
      expect(margin()).toBe('');
      expect(vp.scrollTop).toBe(100);
    });

    it('follows an open panel floating or not, opened in the push', () => {
      const { rerender, unmount } = render(page({}));
      press();
      rerender(page({ floats: true }));
      expect(margin()).toBe('');
      rerender(page({}));
      expect(margin()).toBe('300px');
      unmount();
      const floating = render(page({ floats: true }));
      press();
      expect(margin()).toBe('');
      floating.rerender(page({}));
      expect(margin()).toBe('300px');
      done();
      expect(margin()).toBe('');
    });

    it('opens with its move after a panel of the other frame', () => {
      setReducedMotion(false);
      const played = watchAnimations();
      const { rerender } = render(page({ closed: true }));
      press();
      // Floating as it opens, then closed; inset as it opens again.
      rerender(page({ floats: true }));
      rerender(page({ floats: true, closed: true }));
      const win = col().querySelector('[data-side-panel-window]')!;
      const before = played.length;
      rerender(page({}));
      const moves = played.slice(before).filter((p) => p.el === win);
      expect(moves.length).toBeGreaterThan(0);
      expect(moves.filter((p) => p.canceled)).toEqual([]);
    });

    it('goes as the panel closes in the commit that leaves the push, or floats', () => {
      for (const last of [{ sizeClass: 'medium' }, { floats: true }] as const) {
        const { rerender, unmount } = crossed();
        expect(margin()).toBe('300px');
        rerender(page({ ...last, closed: true }));
        expect(margin()).toBe('');
        unmount();
      }
    });
  }
);

describe.each(['reveal', 'held'] as const)(
  'a wrapper’s data-motion-level, panelPush="%s"',
  (panelPush) => {
    /** The shell in a plain wrapper, and what has moved its page or window. */
    const wrapped = (level?: 'reduced' | 'none') => {
      setReducedMotion(false);
      const played = watchAnimations();
      const { container } = render(
        <div data-motion-level={level}>
          <Page panelPush={panelPush} />
        </div>
      );
      const win = col().querySelector('[data-side-panel-window]')!;
      return {
        wrapper: container.firstElementChild!,
        moves: () => played.filter((p) => p.el === win || p.el === col()),
      };
    };

    it('with none set, the page’s room moves', () => {
      const { moves } = wrapped();
      press();
      expect(moves().length).toBeGreaterThan(0);
    });

    it.each(['reduced', 'none'] as const)(
      'at %s, the room is made and given back at once',
      (level) => {
        const { moves } = wrapped(level);
        press();
        expect(margin()).toBe('300px');
        done();
        expect(margin()).toBe('');
        expect(moves()).toEqual([]);
      }
    );

    it.each(['reduced', 'none'] as const)(
      'is read as each move starts: set to %s after the shell mounted',
      (level) => {
        const { wrapper, moves } = wrapped();
        wrapper.setAttribute('data-motion-level', level);
        press();
        expect(margin()).toBe('300px');
        done();
        expect(margin()).toBe('');
        expect(moves()).toEqual([]);
      }
    );
  }
);

describe('panelPush="held"', () => {
  it('makes the room itself: to the panel’s far edge, the panel not pushing', () => {
    const pushed = vi.fn();
    document.addEventListener('cds-side-panel-room', pushed);
    render(<Page panelPush="held" />);
    press();
    expect(margin()).toBe('300px');
    expect(pushed).not.toHaveBeenCalled();
    document.removeEventListener('cds-side-panel-room', pushed);
    expect(screen.getByRole('dialog')).toHaveClass(
      'cds-app-shell__panel--push'
    );
    done();
    expect(margin()).toBe('');
  });

  it('takes what SidePanel’s push would, wherever the panel sits: its width and gap', () => {
    inset = 16;
    render(<Page panelPush="held" />);
    press();
    expect(margin()).toBe('300px');
  });

  it('a start panel takes its room from the start', () => {
    render(<Page panelPush="held" placement="start" />);
    press();
    expect(col().style.marginInlineStart).toBe('300px');
    expect(col().style.marginInlineEnd).toBe('');
  });

  it('makes none where the page would keep less than 20rem', () => {
    colWidth = 600;
    render(<Page panelPush="held" />);
    press();
    expect(margin()).toBe('');
  });

  it('makes none where the class’s panel is over the page or a sheet', () => {
    const { unmount } = render(<Page panelPush="held" sizeClass="medium" />);
    press();
    expect(margin()).toBe('');
    unmount();
    render(<Page panelPush="held" sizeClass="compact" />);
    press();
    expect(margin()).toBe('');
  });

  it('gives a class edge’s room back when a closed panel takes its place', () => {
    const { rerender } = render(<Page sizeClass="medium" />);
    press();
    rerender(<Page sizeClass="large" />);
    expect(margin()).toBe('300px');
    rerender(<Page sizeClass="large" swapped="next" closed />);
    expect(margin()).toBe('');
  });

  it('gives the room back when the panel is taken away with it', () => {
    render(<Page panelPush="held" placement="start" unmounts />);
    press();
    expect(col().style.marginInlineStart).toBe('300px');
    done();
    expect(margin()).toBe('');
  });

  it('open from the start, has its room', () => {
    render(<Page panelPush="held" open />);
    expect(margin()).toBe('300px');
  });

  it('takes the room, or gives it back, as the class’s panel changes', () => {
    const { rerender } = render(<Page panelPush="held" />);
    press();
    rerender(<Page panelPush="held" sizeClass="medium" />);
    expect(margin()).toBe('');
    rerender(<Page panelPush="held" sizeClass="large" />);
    expect(margin()).toBe('300px');
  });

  it('keeps the room as an open panel goes over to push, or from held to reveal', () => {
    const { rerender } = render(<Page sizeClass="medium" />);
    press();
    expect(margin()).toBe('');
    rerender(<Page sizeClass="large" />);
    expect(margin()).toBe('300px');
    rerender(<Page sizeClass="large" panelPush="held" />);
    expect(margin()).toBe('300px');
    rerender(<Page sizeClass="large" />);
    expect(margin()).toBe('300px');
  });

  it('gives the room back when it closes as the class leaves the held push', () => {
    const { rerender } = render(<Page panelPush="held" open />);
    expect(margin()).toBe('300px');
    rerender(<Closed sizeClass="medium" />);
    expect(margin()).toBe('');
  });

  it('a new size while open: the room and the row follow, in the same commit', () => {
    const { rerender } = render(<Page panelPush="held" />);
    const vp = scrollable(100);
    press();
    rerender(<Page panelPush="held" size="lg" />);
    expect(margin()).toBe('450px');
    expect(vp.scrollTop).toBe(400);
  });

  // jsdom has no ResizeObserver: the test calls what watches the panel.
  it('follows a resize a frame on, resizing nothing from inside the observer, the row kept', async () => {
    const watching = new Map<object, () => void>();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private cb: () => void) {}
        observe(el: Element) {
          if (el.classList.contains('cds-app-shell__panel')) {
            watching.set(this, this.cb);
          }
        }
        unobserve() {}
        disconnect() {
          watching.delete(this);
        }
      }
    );
    render(<Page panelPush="held" />);
    const vp = scrollable(100);
    press();
    await frames();
    panelWidth = 450;
    expect(watching.size).toBe(1);
    watching.forEach((cb) => cb());
    expect(margin()).toBe('300px');
    await frames();
    expect(margin()).toBe('450px');
    expect(vp.scrollTop).toBe(400);
    // Closed: it stops watching.
    done();
    expect(watching.size).toBe(0);
  });

  it('at full, moves the window’s clip on the panel’s clock, the page laid out once', async () => {
    setReducedMotion(false);
    const played: { el: Element; keys: Keyframe[]; ms: number }[] = [];
    const animate = Element.prototype.animate;
    const spy = vi
      .spyOn(Element.prototype, 'animate')
      .mockImplementation(function (this: Element, keys, options) {
        played.push({
          el: this,
          keys: keys as Keyframe[],
          ms: Number((options as KeyframeAnimationOptions).duration),
        });
        return animate.call(this, keys, options);
      });
    render(<Page panelPush="held" />);
    press();
    const win = col().querySelector('[data-side-panel-window]')!;
    const clip = played.find((p) => p.el === win && 'clipPath' in p.keys[0]!)!;
    expect(clip.keys.map((k) => String(k.clipPath).split(' round')[0])).toEqual(
      ['inset(0px 0px 0px 0px', 'inset(0px 300px 0px 0px']
    );
    expect(clip.ms).toBeGreaterThan(0);
    spy.mockRestore();
    // Landed: the pin and the clip let go, the margin held.
    await frames();
    expect((win as HTMLElement).style.clipPath).toBe('');
    expect((win.firstElementChild as HTMLElement).style.inlineSize).toBe('');
    expect(margin()).toBe('300px');
  });
});
