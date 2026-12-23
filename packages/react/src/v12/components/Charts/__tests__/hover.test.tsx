/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

import React, { useRef } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ChartHoverBand,
  ChartHoverLayer,
  useChartHover,
  type ChartHover,
  type ChartHoverTarget,
} from '../plot';
import { pageDirection } from '../components/plot/ChartHoverLayer';
import { shownTarget } from '../components/plot/hover';

const target = (id: string, extra: Partial<ChartHoverTarget> = {}) =>
  ({
    id,
    anchor: { x: 40, y: 30 },
    heading: `Heading ${id}`,
    rows: [{ label: 'Series A', value: `${id}1`, swatch: '<svg></svg>' }],
    ...extra,
  }) satisfies ChartHoverTarget;

let hover: ChartHover;
let animate: ReturnType<typeof vi.fn>;

/** A plot box, its band, and its layer, at a motion level and direction. */
function Harness({
  level,
  dir = 'ltr',
  onDismiss,
}: {
  level?: 'full' | 'reduced' | 'none';
  dir?: 'ltr' | 'rtl';
  onDismiss?: () => void;
}) {
  const plot = useRef<HTMLDivElement>(null);
  hover = useChartHover({ plot, onDismiss });
  return (
    <div data-motion-level={level} dir={dir}>
      <div ref={plot} data-testid="plot" dir="ltr">
        <ChartHoverBand hover={hover} />
        <ChartHoverLayer hover={hover} />
      </div>
    </div>
  );
}

const tip = () =>
  document.querySelector<HTMLElement>('.cds-chart-hover__tip') as HTMLElement;

/** The animations started on the tooltip or inside it since the last reset. */
const tipAnimations = () =>
  animate.mock.contexts.filter(
    (el) => el instanceof Element && tip().contains(el as Element)
  ).length;

/** A pointer coming down on an element, of a kind. */
function pointerDown(el: EventTarget, pointerType: string) {
  const e = new Event('pointerdown', { bubbles: true });
  Object.defineProperty(e, 'pointerType', { value: pointerType });
  el.dispatchEvent(e);
}

beforeEach(() => {
  animate = vi.fn(function (this: Element) {
    return {
      id: 'snap',
      cancel: vi.fn(),
      finish: vi.fn(),
      finished: Promise.resolve(),
      playbackRate: 1,
      currentTime: 0,
      effect: null,
    };
  });
  (Element.prototype as { animate?: unknown }).animate = animate;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  delete (Element.prototype as { animate?: unknown }).animate;
});

describe('useChartHover', () => {
  it('shows the keyboard’s target over the pointer’s, and the pointer’s after', () => {
    render(<Harness />);
    act(() => hover.show(target('k'), 'keyboard'));
    act(() => hover.show(target('p'), 'pointer'));
    expect(hover.target?.id).toBe('k');
    act(() => hover.show(target('k2'), 'keyboard'));
    expect(hover.target?.id).toBe('k2');
    act(() => hover.show(null, 'keyboard'));
    expect(hover.target?.id).toBe('p');
  });

  it('pins a tapped target, moves it on another tap, and lets it go outside', () => {
    const onDismiss = vi.fn();
    const { getByTestId } = render(<Harness onDismiss={onDismiss} />);
    const plot = getByTestId('plot');
    act(() => pointerDown(plot, 'touch'));
    act(() => hover.show(target('a')));
    expect(hover.pinned).toBe(true);
    // The finger lifts: the plot hears the pointer leave.
    act(() => hover.show(null));
    expect(hover.target?.id).toBe('a');
    act(() => pointerDown(plot, 'touch'));
    act(() => hover.show(target('b')));
    expect(hover.target?.id).toBe('b');
    act(() => pointerDown(document.body, 'touch'));
    expect(hover.target).toBeNull();
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('lets a pinned target go on Escape', () => {
    const onDismiss = vi.fn();
    const { getByTestId } = render(<Harness onDismiss={onDismiss} />);
    act(() => pointerDown(getByTestId('plot'), 'touch'));
    act(() => hover.show(target('a')));
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(hover.target).toBeNull();
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('hides a pointer’s target on Escape until the pointer moves to another mark', () => {
    render(<Harness />);
    act(() => hover.show(target('a')));
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(hover.target).toBeNull();
    act(() => hover.show(target('a')));
    expect(hover.target).toBeNull();
    act(() => hover.show(target('b')));
    expect(hover.target?.id).toBe('b');
  });

  it('leaves the keyboard cursor’s Escape to the cursor', () => {
    render(<Harness />);
    act(() => hover.show(target('k'), 'keyboard'));
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(hover.target?.id).toBe('k');
  });

  it('lets every target go on clear, a pinned one too', () => {
    const { getByTestId } = render(<Harness />);
    act(() => pointerDown(getByTestId('plot'), 'touch'));
    act(() => hover.show(target('a')));
    act(() => hover.show(null));
    expect(hover.target?.id).toBe('a');
    act(() => hover.clear());
    expect(hover.target).toBeNull();
    expect(hover.pinned).toBe(false);
    act(() => hover.show(target('k'), 'keyboard'));
    act(() => hover.clear());
    expect(hover.target).toBeNull();
  });

  it('keeps a pointer’s target dismissed after Escape, and tells no one, until the pointer leaves', () => {
    const onDismiss = vi.fn();
    render(<Harness onDismiss={onDismiss} />);
    act(() => hover.show(target('a')));
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => hover.show(target('a')));
    expect(hover.target).toBeNull();
    // It leaves and comes back: shown again.
    act(() => hover.show(null));
    act(() => hover.show(target('a')));
    expect(hover.target?.id).toBe('a');
  });

  it('hears a tap on a plot that mounts after the hover', () => {
    function Late({ on }: { on: boolean }) {
      const plot = useRef<HTMLDivElement>(null);
      hover = useChartHover({ plot });
      return on ? <div ref={plot} data-testid="late" /> : <span />;
    }
    const { rerender, getByTestId } = render(<Late on={false} />);
    rerender(<Late on />);
    act(() => pointerDown(getByTestId('late'), 'touch'));
    act(() => hover.show(target('a')));
    expect(hover.pinned).toBe(true);
  });

  it('picks the target to show from what it holds', () => {
    const a = target('a');
    expect(
      shownTarget({
        pointer: a,
        keyboard: null,
        dismissed: null,
        touch: false,
        pinned: false,
      })
    ).toBe(a);
    expect(
      shownTarget({
        pointer: a,
        keyboard: null,
        dismissed: 'a',
        touch: false,
        pinned: false,
      })
    ).toBeNull();
  });
});

describe('ChartHoverLayer', () => {
  it('writes the tooltip: its heading, a note, and a row per value with its key', () => {
    render(<Harness />);
    act(() =>
      hover.show(
        target('a', {
          note: 'Needs attention',
          rows: [
            {
              label: 'Measured',
              value: '42',
              swatch: '<svg data-k="1"></svg>',
            },
            { label: 'Range', value: '30–50' },
          ],
        })
      )
    );
    const el = tip();
    expect(el.hidden).toBe(false);
    // The keyboard cursor names each position: the tooltip is not said twice.
    expect(el.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(el.querySelector('.cds-chart-hover__heading')?.textContent).toBe(
      'Heading a'
    );
    expect(el.querySelector('.cds-chart-hover__note')?.textContent).toBe(
      'Needs attention'
    );
    const rows = [...el.querySelectorAll('.cds-chart-hover__row')].map(
      (r) => r.textContent
    );
    expect(rows).toEqual(['Measured42', 'Range30–50']);
    expect(el.querySelector('svg[data-k="1"]')).not.toBeNull();
  });

  it('snaps the first tooltip of a run in, and the next ones appear in place', () => {
    // Well past any run an earlier test left warm.
    const at = performance.now() + 60_000;
    vi.spyOn(performance, 'now').mockReturnValue(at);
    render(<Harness level="full" />);
    act(() => hover.show(target('a')));
    expect(tipAnimations()).toBeGreaterThan(0);
    animate.mockClear();
    act(() => hover.show(target('b')));
    act(() => hover.show(target('c')));
    expect(tipAnimations()).toBe(0);
    expect(tip().textContent).toContain('Heading c');
    // The last one leaves normally: it snaps out.
    act(() => hover.show(null));
    expect(tipAnimations()).toBeGreaterThan(0);
    animate.mockClear();
    // Back within the stillness window: the run is still warm.
    act(() => hover.show(target('d')));
    expect(tipAnimations()).toBe(0);
    expect(tip().hidden).toBe(false);
  });

  it.each(['reduced', 'none'] as const)(
    'shows and hides the tooltip in one frame at the %s level',
    async (level) => {
      render(<Harness level={level} />);
      act(() => hover.show(target('a')));
      expect(tip().hidden).toBe(false);
      act(() => hover.show(null));
      expect(tip().hidden).toBe(true);
      expect(tipAnimations()).toBe(0);
    }
  );

  it('draws the rules and pips where the target says, and jumps them', () => {
    render(<Harness />);
    act(() =>
      hover.show(
        target('a', {
          rules: [{ x: 20.4, top: 4, bottom: 64 }],
          pips: [
            { x: 20, y: 30, color: 'rgb(1, 2, 3)' },
            { x: 20, y: 50, color: 'rgb(4, 5, 6)', projected: true },
          ],
        })
      )
    );
    const rule = document.querySelector<HTMLElement>('.cds-chart-hover__rule');
    expect(rule?.style.left).toBe('20px');
    expect(rule?.style.height).toBe('60px');
    const pips = document.querySelectorAll<HTMLElement>(
      '.cds-chart-hover__pip'
    );
    expect(pips).toHaveLength(2);
    expect(pips[1].hasAttribute('data-projected')).toBe(true);
    animate.mockClear();
    act(() =>
      hover.show(
        target('b', { pips: [{ x: 60, y: 10, color: 'rgb(1, 2, 3)' }] })
      )
    );
    const moved = document.querySelectorAll<HTMLElement>(
      '.cds-chart-hover__pip'
    );
    expect(moved).toHaveLength(1);
    expect(document.querySelector('.cds-chart-hover__rule')).toBeNull();
    // A pip never glides: nothing animates it.
    expect(
      animate.mock.contexts.some((el) =>
        (el as Element).classList?.contains('cds-chart-hover__pip')
      )
    ).toBe(false);
  });

  it('fades the band in where it lands and jumps it between marks', () => {
    render(<Harness />);
    act(() =>
      hover.show(
        target('a', { band: { left: 0, top: 0, width: 10, height: 50 } })
      )
    );
    const band = document.querySelector<HTMLElement>(
      '.cds-chart-hover__band'
    ) as HTMLElement;
    expect(band.style.opacity).toBe('1');
    expect(animate.mock.contexts).toContain(band);
    animate.mockClear();
    act(() =>
      hover.show(
        target('b', { band: { left: 20, top: 0, width: 10, height: 50 } })
      )
    );
    expect(band.style.left).toBe('20px');
    expect(animate.mock.contexts).not.toContain(band);
  });

  it('keeps the plot left to right and the tooltip’s text in the page’s direction', () => {
    render(<Harness dir="rtl" />);
    act(() => hover.show(target('a')));
    expect(tip().getAttribute('dir')).toBe('rtl');
    expect(tip().closest('[data-testid="plot"]')?.getAttribute('dir')).toBe(
      'ltr'
    );
    expect(pageDirection(tip())).toBe('rtl');
  });

  it('takes its listeners down when it unmounts', () => {
    const spies = [document, window].map((t) => ({
      add: vi.spyOn(t, 'addEventListener'),
      remove: vi.spyOn(t, 'removeEventListener'),
    }));
    const { getByTestId, unmount } = render(<Harness />);
    const plot = getByTestId('plot');
    act(() => pointerDown(plot, 'touch'));
    act(() => hover.show(target('a')));
    unmount();
    const TYPES = ['keydown', 'pointerdown', 'pointermove', 'scroll', 'resize'];
    for (const { add, remove } of spies) {
      for (const type of TYPES) {
        const n = (spy: typeof add) =>
          spy.mock.calls.filter(([t]) => t === type).length;
        expect(n(remove), type).toBe(n(add));
      }
    }
    expect(() =>
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    ).not.toThrow();
  });

  it('rises to the top layer as a manual popover where there is one', () => {
    const show = vi.fn();
    const hide = vi.fn();
    const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
    proto.showPopover = show;
    proto.hidePopover = hide;
    try {
      render(<Harness level="none" />);
      expect(tip().getAttribute('popover')).toBe('manual');
      act(() => hover.show(target('a')));
      expect(show).toHaveBeenCalled();
    } finally {
      delete proto.showPopover;
      delete proto.hidePopover;
    }
  });

  it('stays fixed in the viewport, with no popover, where there is no top layer', () => {
    render(<Harness level="none" />);
    expect(tip().hasAttribute('popover')).toBe(false);
    act(() => hover.show(target('a')));
    expect(tip().hidden).toBe(false);
    expect(tip().classList.contains('sel__tip--fixed')).toBe(true);
  });

  it('points through a scale round the plot', () => {
    const { getByTestId } = render(<Harness level="none" />);
    const plot = getByTestId('plot');
    Object.defineProperty(plot, 'offsetWidth', { value: 400 });
    Object.defineProperty(plot, 'offsetHeight', { value: 400 });
    vi.spyOn(plot, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 200, 200)
    );
    const at = (x: number) => {
      act(() => hover.show(target(`x${x}`, { anchor: { x, y: 300 } })));
      return parseFloat(tip().style.left);
    };
    // Half the size on screen: 200px further in the plot is 100px on screen.
    expect(at(300) - at(100)).toBeCloseTo(100, 0);
  });

  it('places the tooltip again when the page scrolls', () => {
    const { getByTestId } = render(<Harness level="none" />);
    act(() => hover.show(target('a', { anchor: { x: 40, y: 300 } })));
    const before = tip().style.top;
    vi.spyOn(getByTestId('plot'), 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, -120, 400, 400)
    );
    act(() => {
      window.dispatchEvent(new Event('scroll'));
    });
    expect(tip().style.top).not.toBe(before);
  });
});

describe('the hover’s sources', () => {
  const dir = join(__dirname, '../components/plot');
  const files = ['hover.ts', 'ChartHoverLayer.tsx', 'hover.scss'].map((f) =>
    readFileSync(join(dir, f), 'utf8')
  );

  it('writes no motion of its own: no literal times or curves', () => {
    for (const text of files) {
      expect(text).not.toMatch(/\b\d+(\.\d+)?m?s\b(?!\w)/);
      expect(text).not.toMatch(/cubic-bezier/);
    }
  });

  it('has its forced-colors rules', () => {
    const scss = files[2];
    expect(scss).toMatch(/forced-colors: active/);
    expect(scss).toMatch(/CanvasText/);
    expect(scss).toMatch(/Highlight/);
  });

  it('paints from the ground’s steps, with no literal colors', () => {
    const scss = files[2];
    expect(scss).toMatch(/ground\.step\(line\)/);
    expect(scss).toMatch(/ground\.step\(quiet\)/);
    expect(scss).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });
});
