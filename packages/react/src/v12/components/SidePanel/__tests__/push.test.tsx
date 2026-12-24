/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

// The push (`slideIn`): the page's visible edge is the panel's visible width
// plus the gap at every frame, on the panel's width clock played whole from
// where it is, and a new size while open moves the panel and the page
// together. The page takes its final layout once, held in the wider box, its
// window clipped to follow the panel, and what moved slides to its place.
// jsdom has no layout and no animation engine: the panel's widths are given
// by its size class, and each animation's keyframes and timing are read as
// they are asked for. The gap (given here, as the stylesheet sets it) is
// revealed by the page on the one clock: the page moves its whole room, the
// gap included, from its own margin and back to it, and the panel's leading
// edge rides the gap beyond the page's edge, cut at its resting box: the
// snap's frame and clip are keyed on the page's progress, on its clock and
// curve (`revealKeys`).

import { act, render } from '@testing-library/react';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import '../../../vitest.setup';
import { setReducedMotion } from '../../../vitest.dom';
import {
  durationStepForDistance,
  motionTokens,
  snapAxisClock,
  snapEaseCss,
  stepDown,
} from '@carbon-labs/v12-motion';
import {
  SIDE_PANEL_ORIGIN_BIAS,
  SidePanel,
  sidePanelProfile,
} from '../components/SidePanel';
import {
  keysOnPage,
  pushStep,
  resizeClock,
  revealKeys,
} from '../components/push';
import { snapEntranceContentMs } from '../components/snap-content';

const WIDTH: Record<string, number> = { sm: 320, md: 480, lg: 640 };
const GAP = 16;

interface Played {
  el: Element;
  keyframes: Keyframe[];
  options: KeyframeAnimationOptions;
  animation: Animation;
}
let played: Played[] = [];
/** The panel's height: 800, or what a test sets (a box that changed while open). */
let panelHeight = 800;
const animate = Element.prototype.animate;
const widthOf = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  'offsetWidth'
)!;
const heightOf = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  'offsetHeight'
)!;

beforeAll(() => {
  Element.prototype.animate = function (keyframes, options) {
    const animation = animate.call(this, keyframes, options);
    played.push({
      el: this,
      keyframes: keyframes as Keyframe[],
      options: (options ?? {}) as KeyframeAnimationOptions,
      animation,
    });
    return animation;
  };
  // The panel's box: its size class's width; everything else none.
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    get(this: HTMLElement) {
      if (!this.classList.contains('cds-side-panel')) {
        return 0;
      }
      const size = Object.keys(WIDTH).find((s) =>
        this.classList.contains(`cds-side-panel--${s}`)
      );
      return WIDTH[size ?? 'md'];
    },
  });
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
    configurable: true,
    get(this: HTMLElement) {
      return this.classList.contains('cds-side-panel') ? panelHeight : 0;
    },
  });
  // The frame's gap, as the panel's stylesheet registers it (a length, in px).
  const style = document.createElement('style');
  style.textContent = `.cds-side-panel { --cds-side-panel-push-gap: ${GAP}px; }
    .cds-side-panel--inset { --cds-side-panel-gap: ${GAP}px; }`;
  document.head.append(style);
});

afterAll(() => {
  Element.prototype.animate = animate;
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', widthOf);
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', heightOf);
});

afterEach(() => {
  played = [];
  panelHeight = 800;
  setReducedMotion(true);
});

const page = () => document.getElementById('page') as HTMLElement;
const panel = () => document.querySelector('.cds-side-panel') as HTMLElement;
/** The page's moves, in order: its window (the page here) clipped on the panel's side. */
const pageMoves = () =>
  played.filter((p) => p.el === page() && p.keyframes[0]?.clipPath != null);
/** The page's visible edge in a keyframe, past its own margin: the margin it is held at, and the clip. */
const px = (k: Keyframe) => {
  const v = String(k.clipPath).match(/^inset\(([^)]*?)(?:\s+round[^)]*)?\)$/);
  const [, right = 0] = (v?.[1] ?? '')
    .split(/\s+/)
    .map((x) => parseFloat(x) || 0);
  return (parseFloat(page().style.marginInlineEnd) || 0) + right;
};
/** The width clock the snap plays on this panel: flush and inset, with its full height from the first frame. */
const widthClock = (phase: 'in' | 'out') =>
  snapAxisClock(
    panel().classList.contains('cds-side-panel--flush')
      ? sidePanelProfile('flush', 'collapse')
      : sidePanelProfile('inset', 'collapse'),
    panel(),
    { x: panel().offsetWidth, y: 400 },
    'x',
    phase,
    { curve: 'surface' }
  );

function Pushed({
  open,
  size = 'md',
  frame = 'flush',
  placement = 'end',
  timeScale = 1,
}: {
  open: boolean;
  size?: 'sm' | 'md' | 'lg';
  frame?: 'flush' | 'inset' | 'floating';
  placement?: 'start' | 'end';
  timeScale?: number;
}) {
  return (
    <>
      <div id="page" />
      <SidePanel
        open={open}
        size={size}
        frame={frame}
        placement={placement}
        timeScale={timeScale}
        slideIn
        selectorPageContent="#page"
        title="Filters"
      />
    </>
  );
}

/** Lets the stand-in animations finish (a microtask each). */
const settle = () => act(async () => await Promise.resolve());

describe('the push', () => {
  describe('tells what holds the page that its room is changing', () => {
    for (const reduced of [false, true]) {
      it(`before the layout changes and once it is in (${reduced ? 'reduced' : 'full'})`, () => {
        setReducedMotion(reduced);
        const seen: string[] = [];
        const at = () => {
          const win = page();
          return `${win.style.marginInlineEnd}|${win.style.paddingInlineEnd}`;
        };
        const listen = (e: Event) => {
          expect(e.target).toBe(page());
          seen.push(`before ${at()}`);
          (e as CustomEvent<{ after?: () => void }>).detail.after = () =>
            seen.push(`after ${at()}`);
        };
        document.addEventListener('cds-side-panel-room', listen);
        render(<Pushed open />);
        document.removeEventListener('cds-side-panel-room', listen);
        const room = `${WIDTH.md + GAP}px`;
        // Full: laid out once at its final width, held by padding while the edge moves.
        expect(seen).toEqual([
          'before |',
          reduced ? `after ${room}|` : `after |${room}`,
        ]);
      });
    }
  });

  describe('the gap holds, first frame to last', () => {
    it('opening, the page moves its whole room from its own margin: no step at the start', () => {
      setReducedMotion(false);
      render(<Pushed open />);
      const [move] = pageMoves();
      expect(move).toBeTruthy();
      // The first frame: where it was drawn, its own margin; none of the gap taken at once.
      expect(px(move!.keyframes[0]!)).toBe(0);
      expect(px(move!.keyframes[1]!)).toBe(WIDTH.md + GAP);
      // On the width's clock and curve, which the panel's reveal is keyed on.
      const clock = widthClock('in');
      expect(move!.options.duration).toBeCloseTo(clock.ms);
      expect(move!.options.easing).toBe(clock.easing);
    });

    it('closing, the page moves its whole room back to its own margin: no step at the end', async () => {
      setReducedMotion(false);
      const { rerender } = render(<Pushed open />);
      await settle();
      played = [];
      rerender(<Pushed open={false} />);
      const [move] = pageMoves();
      expect(px(move!.keyframes[0]!)).toBe(WIDTH.md + GAP);
      // Its last frame is where it settles: nothing left to take at once.
      expect(px(move!.keyframes[1]!)).toBe(0);
      await settle();
      expect(page().style.marginInlineEnd).toBe('');
    });

    for (const frame of ['flush', 'inset'] as const) {
      it(`${frame}, on its width’s own clock: no height start sets it (sm: moderate-03)`, () => {
        setReducedMotion(false);
        render(<Pushed open size="sm" frame={frame} />);
        const [move] = pageMoves();
        // The library's Axial steps: a 320px width is under 480px, so moderate-03.
        const ms = motionTokens.duration['moderate-03'];
        expect(widthClock('in').ms).toBeCloseTo(ms);
        expect(move!.options.duration).toBeCloseTo(ms);
      });
    }

    it('the plan: revealing the whole gap, the page moves from its own margin to its room and back', () => {
      const clock = { ms: 300, easing: 'linear' };
      const open = pushStep({
        to: 'open',
        live: 0,
        base: 0,
        width: WIDTH.md,
        gap: GAP,
        reveal: GAP,
        clock,
      });
      expect([open.from, open.to, open.settle]).toEqual([
        0,
        WIDTH.md + GAP,
        WIDTH.md + GAP,
      ]);
      const closed = pushStep({
        to: 'closed',
        live: WIDTH.md + GAP,
        base: 0,
        width: WIDTH.md,
        gap: GAP,
        reveal: GAP,
        clock,
      });
      expect([closed.from, closed.to, closed.settle]).toEqual([
        WIDTH.md + GAP,
        0,
        0,
      ]);
    });
  });

  describe('a turn mid-open', () => {
    it('runs the page on the panel’s whole out clock and curve, from where the page is', async () => {
      setReducedMotion(false);
      const { rerender } = render(<Pushed open />);
      await settle();
      // Where the push has drawn the page when it turns (jsdom draws none).
      page().style.marginInlineEnd = '250px';
      played = [];
      rerender(<Pushed open={false} />);
      const [move] = pageMoves();
      const clock = widthClock('out');
      // Whole, not shortened by the share left: the snap turns the width on its whole clock.
      expect(move!.options.duration).toBeCloseTo(clock.ms);
      expect(move!.options.easing).toBe(clock.easing);
      expect(px(move!.keyframes[0]!)).toBe(250);
      expect(px(move!.keyframes[1]!)).toBe(0);
    });

    it('reopened as it leaves, the page goes back on the whole in clock', async () => {
      setReducedMotion(false);
      const { rerender } = render(<Pushed open />);
      await settle();
      rerender(<Pushed open={false} />);
      page().style.marginInlineEnd = '200px';
      played = [];
      rerender(<Pushed open />);
      const [move] = pageMoves();
      expect(move!.options.duration).toBeCloseTo(widthClock('in').ms);
      expect(px(move!.keyframes[0]!)).toBe(200);
      expect(px(move!.keyframes[1]!)).toBe(WIDTH.md + GAP);
    });
  });

  describe('a new size while open', () => {
    it('moves the panel’s width and the page together, on the travel’s step and the panel’s curve', async () => {
      setReducedMotion(false);
      const { rerender } = render(<Pushed open />);
      await settle();
      played = [];
      rerender(<Pushed open size="lg" />);
      const grow = played.find(
        (p) => p.el === panel() && p.keyframes[0]?.inlineSize != null
      );
      expect(grow, 'the panel’s width moves').toBeTruthy();
      expect(grow!.keyframes[0]!.inlineSize).toBe(`${WIDTH.md}px`);
      expect(grow!.keyframes[1]!.inlineSize).toBe(`${WIDTH.lg}px`);
      const ms =
        motionTokens.duration[durationStepForDistance(WIDTH.lg - WIDTH.md)];
      expect(grow!.options.duration).toBeCloseTo(ms);
      expect(grow!.options.easing).toBe(widthClock('in').easing);
      const [move] = pageMoves();
      expect(move, 'the page moves').toBeTruthy();
      expect(px(move!.keyframes[0]!)).toBe(WIDTH.md + GAP);
      expect(px(move!.keyframes[1]!)).toBe(WIDTH.lg + GAP);
      expect(move!.options.duration).toBe(grow!.options.duration);
      expect(move!.options.easing).toBe(grow!.options.easing);
      // Laid out at its final width at once: held in the wider box, padded on the panel's side.
      expect(page().style.marginInlineEnd).toBe(`${WIDTH.md + GAP}px`);
      expect(page().style.paddingInlineEnd).toBe(`${WIDTH.lg - WIDTH.md}px`);
      await settle();
      expect(page().style.marginInlineEnd).toBe(`${WIDTH.lg + GAP}px`);
      expect(page().style.paddingInlineEnd).toBe('');
    });

    it('and back: from the width the last resize landed on', async () => {
      setReducedMotion(false);
      const { rerender } = render(<Pushed open />);
      await settle();
      rerender(<Pushed open size="lg" />);
      await settle();
      played = [];
      rerender(<Pushed open size="md" />);
      const shrink = played.find(
        (p) => p.el === panel() && p.keyframes[0]?.inlineSize != null
      );
      expect(shrink!.keyframes[0]!.inlineSize).toBe(`${WIDTH.lg}px`);
      expect(shrink!.keyframes[1]!.inlineSize).toBe(`${WIDTH.md}px`);
      const [move] = pageMoves();
      expect(px(move!.keyframes[0]!)).toBe(WIDTH.lg + GAP);
      expect(px(move!.keyframes[1]!)).toBe(WIDTH.md + GAP);
    });

    it('reduced, both at once', async () => {
      setReducedMotion(true);
      const { rerender } = render(<Pushed open />);
      await settle();
      played = [];
      rerender(<Pushed open size="lg" />);
      expect(
        played.some((p) => p.el === panel() && p.keyframes[0]?.inlineSize)
      ).toBe(false);
      expect(page().style.marginInlineEnd).toBe(`${WIDTH.lg + GAP}px`);
    });

    it('the clock: the step of the travel, slow motion included', () => {
      const c = resizeClock(480, 640, 'linear', 2);
      expect(c.ms).toBe(
        motionTokens.duration[durationStepForDistance(160)] * 2
      );
      expect(c.easing).toBe('linear');
    });
  });

  describe('one relayout', () => {
    it('opening, the page is laid out at its final width at once, its window clipped to the panel’s edge', () => {
      setReducedMotion(false);
      render(<Pushed open />);
      // Held at its own margin, its content padded to the final width, its window clipped from none to the panel's room.
      expect(page().style.marginInlineEnd).toBe('');
      expect(page().style.paddingInlineEnd).toBe(`${WIDTH.md + GAP}px`);
      const [move] = pageMoves();
      expect(move!.keyframes[0]!.clipPath).toBe('inset(0px 0px 0px 0px)');
      expect(move!.keyframes[1]!.clipPath).toBe(
        `inset(0px ${WIDTH.md + GAP}px 0px 0px)`
      );
      // Held at its end until it settles, so no frame shows the box unclipped.
      expect(move!.options.fill ?? 'forwards').toBe('forwards');
    });

    it('what moved slides from where it was drawn, on the push’s clock; what moves with it does not slide again', () => {
      setReducedMotion(false);
      // A card at the page's start, and a label in it: where the margin and padding put them.
      const startOf = () =>
        (parseFloat(page().style.marginInlineStart) || 0) +
        (parseFloat(page().style.paddingInlineStart) || 0);
      const box = (left: number) =>
        ({
          left,
          top: 0,
          right: left + 100,
          bottom: 20,
          width: 100,
          height: 20,
          x: left,
          y: 0,
        }) as DOMRect;
      function Start({ open }: { open: boolean }) {
        return (
          <>
            <div id="page">
              <div id="card">
                <div id="label" />
              </div>
            </div>
            <SidePanel
              open={open}
              placement="start"
              frame="inset"
              slideIn
              selectorPageContent="#page"
              title="Filters"
            />
          </>
        );
      }
      const { rerender } = render(<Start open={false} />);
      for (const id of ['card', 'label']) {
        document.getElementById(id)!.getBoundingClientRect = () =>
          box(startOf());
      }
      rerender(<Start open />);
      const slides = played.filter(
        (p) => page().contains(p.el) && p.keyframes[0]?.translate != null
      );
      expect(slides.map((p) => (p.el as HTMLElement).id)).toEqual(['card']);
      expect(slides[0]!.keyframes[0]!.translate).toBe(
        `${-(WIDTH.md + GAP)}px 0px`
      );
      expect(slides[0]!.keyframes[1]!.translate).toBe('0px 0px');
      expect(slides[0]!.options.duration).toBeCloseTo(widthClock('in').ms);
      expect(slides[0]!.options.easing).toBe(widthClock('in').easing);
    });
  });

  describe('the content', () => {
    it('arrives on the snap entrance’s content clock, longer than the width’s, as the page is pushed', () => {
      setReducedMotion(false);
      render(<Pushed open />);
      const arrive = panel().querySelector('.cds-side-panel__arrive');
      const arrival = played.find((p) => p.el === arrive);
      expect(arrival, 'the content moves with the opening').toBeTruthy();
      const width = widthClock('in').ms;
      expect(arrival!.options.duration).toBeCloseTo(
        snapEntranceContentMs(width)
      );
      expect(Number(arrival!.options.duration)).toBeGreaterThan(width);
      expect(arrival!.keyframes[0]!.left).toBe('8px');
    });
  });

  describe('the gap is revealed by the page', () => {
    /** Any move of the panel itself: its inset on a physical edge, or a translate. */
    const panelMoves = () =>
      played.filter(
        (p) =>
          p.el === panel() &&
          (p.keyframes[0]?.right != null ||
            p.keyframes[0]?.left != null ||
            p.keyframes[0]?.translate != null)
      );

    it('opening, the page takes none of the gap at once and moves its whole room on the width’s clock', () => {
      setReducedMotion(false);
      render(<Pushed open frame="inset" />);
      const [move] = pageMoves();
      expect(px(move!.keyframes[0]!)).toBe(0);
      expect(px(move!.keyframes[1]!)).toBe(WIDTH.md + GAP);
      const clock = widthClock('in');
      expect(move!.options.duration).toBeCloseTo(clock.ms);
      expect(move!.options.easing).toBe(clock.easing);
    });

    it('the page’s window at the start: laid out at its final width, clipped from none', () => {
      setReducedMotion(false);
      render(<Pushed open frame="inset" />);
      expect(page().style.marginInlineEnd).toBe('');
      expect(page().style.paddingInlineEnd).toBe(`${WIDTH.md + GAP}px`);
      const [move] = pageMoves();
      expect(move!.keyframes[0]!.clipPath).toBe('inset(0px 0px 0px 0px)');
      expect(move!.keyframes[1]!.clipPath).toBe(
        `inset(0px ${WIDTH.md + GAP}px 0px 0px)`
      );
    });

    it('leaving, the page moves its whole room back on the width’s out clock', async () => {
      setReducedMotion(false);
      const { rerender } = render(<Pushed open frame="inset" />);
      await settle();
      played = [];
      rerender(<Pushed open={false} frame="inset" />);
      const [move] = pageMoves();
      expect(px(move!.keyframes[0]!)).toBe(WIDTH.md + GAP);
      expect(px(move!.keyframes[1]!)).toBe(0);
      expect(move!.options.duration).toBeCloseTo(widthClock('out').ms);
    });

    for (const placement of ['start', 'end'] as const) {
      it(`the panel itself never moves, in or out: ${placement}`, async () => {
        setReducedMotion(false);
        const { rerender } = render(
          <Pushed open frame="inset" placement={placement} />
        );
        await settle();
        rerender(<Pushed open={false} frame="inset" placement={placement} />);
        rerender(<Pushed open frame="inset" placement={placement} />);
        expect(panelMoves()).toEqual([]);
        expect(panel().style.right).toBe('');
        expect(panel().style.left).toBe('');
      });
    }

    describe('the panel’s reveal is keyed on the page', () => {
      /** The snap's animations as the stand-in plays them: keyframes, timing, playback rate and start, as set on them. */
      interface Keyed {
        el: Element;
        keys: Keyframe[];
        timing: EffectTiming;
        anim: Animation;
        rekeyed: number;
      }
      let snaps: Keyed[] = [];
      const getAnimations = Element.prototype.getAnimations;
      beforeAll(() => {
        const play = Element.prototype.animate;
        Element.prototype.animate = function (keyframes, options) {
          const a = play.call(this, keyframes, options);
          const o = (options ?? {}) as KeyframeAnimationOptions;
          if (o.id !== 'snap') {
            return a;
          }
          const offsets = (keys: Keyframe[]) =>
            keys.map((k, i, all) => ({
              ...k,
              computedOffset: k.offset ?? i / Math.max(1, all.length - 1),
            }));
          const timing: EffectTiming = {
            duration: Number(o.duration),
            delay: 0,
            easing: o.easing ?? 'linear',
          };
          const entry = {
            el: this,
            keys: offsets(keyframes as Keyframe[]),
            timing,
            rekeyed: 0,
          } as Keyed;
          entry.anim = Object.assign(a, {
            id: 'snap',
            playState: 'running',
            playbackRate: 1,
            startTime: null,
            effect: {
              target: this,
              getKeyframes: () => entry.keys,
              getTiming: () => timing,
              updateTiming: (t: OptionalEffectTiming) =>
                Object.assign(timing, t),
              setKeyframes: (k: Keyframe[]) => {
                entry.keys = offsets(k);
                entry.rekeyed++;
              },
            },
          }) as unknown as Animation;
          snaps.push(entry);
          return entry.anim;
        };
        Element.prototype.getAnimations = function () {
          return snaps.filter((p) => this.contains(p.el)).map((p) => p.anim);
        };
      });
      afterAll(() => {
        Element.prototype.getAnimations = getAnimations;
      });
      afterEach(() => {
        snaps = [];
      });

      const frameOf = () =>
        snaps.find((p) => p.el.classList.contains('cds-side-panel__frame'));
      const clipOfPanel = () =>
        snaps.find((p) => p.el === panel() && 'clipPath' in (p.keys[0] ?? {}));
      /** The panel's visible width in a frame keyframe: its box less its insets. */
      const shownIn = (k: Keyframe, width = WIDTH.md) =>
        width - parseFloat(String(k.left)) - parseFloat(String(k.right));
      /** Its clip's insets on the left and right, px. */
      const clipSides = (k: Keyframe) => {
        const [, r = '0', , l = '0'] = String(k.clipPath)
          .replace(/^inset\(|\s+round.*$|\)$/g, '')
          .split(/\s+/);
        return { l: parseFloat(l), r: parseFloat(r) };
      };

      /** On every keyframe (and so between them, both linear in the page's progress): the page's offset less the panel's visible width is the gap, wherever it shows. */
      const expectGapOnEveryKey = (
        from: number,
        to: number,
        width = WIDTH.md
      ) => {
        const frame = frameOf();
        expect(frame, 'the snap plays its frame').toBeTruthy();
        expect(frame!.rekeyed).toBe(1);
        for (const k of frame!.keys) {
          const p = Number((k as { computedOffset: number }).computedOffset);
          const offset = from + (to - from) * p;
          const shown = shownIn(k, width);
          expect(shown).toBeGreaterThanOrEqual(-1e-9);
          expect(shown).toBeLessThanOrEqual(width + 1e-9);
          if (shown > 1e-9) {
            expect(offset - shown).toBeCloseTo(GAP, 9);
          } else {
            // Not showing: the page is within the gap of its rest.
            expect(offset).toBeLessThanOrEqual(GAP + 1e-9);
          }
        }
      };
      /** The frame and clip share the page's curve, clock (as played) and start. */
      const expectOnThePagesClock = (k = 1) => {
        const [move] = pageMoves();
        for (const a of [frameOf()!, clipOfPanel()!]) {
          expect(a, 'the snap plays it').toBeTruthy();
          expect(a.timing.easing).toBe(move!.options.easing);
          expect(Number(a.timing.duration) / a.anim.playbackRate).toBeCloseTo(
            Number(move!.options.duration)
          );
          expect(Number(a.timing.duration) / a.anim.playbackRate).toBeCloseTo(
            widthClock(k > 0 ? 'in' : 'out').ms * Math.abs(k)
          );
        }
      };

      for (const frame of ['inset', 'flush'] as const) {
        it(`${frame}, opening: shows once the page has moved the gap, then the gap behind it, on the page’s clock and curve`, () => {
          setReducedMotion(false);
          render(<Pushed open frame={frame} />);
          expectOnThePagesClock();
          expectGapOnEveryKey(0, WIDTH.md + GAP);
          const keys = frameOf()!.keys.map((k) => [
            Number((k as { computedOffset: number }).computedOffset),
            shownIn(k),
          ]);
          // No width at the start, none until the page has moved the gap, all of it at the end.
          expect(keys[0]).toEqual([0, 0]);
          expect(keys[1]![0]).toBeCloseTo(GAP / (WIDTH.md + GAP), 12);
          expect(keys[1]![1]).toBeCloseTo(0, 12);
          expect(keys.at(-1)).toEqual([1, WIDTH.md]);
        });
      }

      it('closing: narrows to nothing at its far edge as the page comes within the gap of its rest, on the out clock', async () => {
        setReducedMotion(false);
        const { rerender } = render(<Pushed open frame="inset" />);
        await settle();
        snaps = [];
        played = [];
        rerender(<Pushed open={false} frame="inset" />);
        expectOnThePagesClock(-1);
        expectGapOnEveryKey(WIDTH.md + GAP, 0);
        const keys = frameOf()!.keys;
        expect(shownIn(keys[0]!)).toBe(WIDTH.md);
        expect(
          Number((keys[1] as { computedOffset: number }).computedOffset)
        ).toBeCloseTo(WIDTH.md / (WIDTH.md + GAP), 12);
        expect(shownIn(keys.at(-1)!)).toBe(0);
        // Held there until the snap lets go: the snap's own fill is kept.
      });

      it('a turn, from where the page is: closed mid-open', async () => {
        setReducedMotion(false);
        const { rerender } = render(<Pushed open frame="inset" />);
        await settle();
        page().style.marginInlineEnd = '250px';
        snaps = [];
        played = [];
        rerender(<Pushed open={false} frame="inset" />);
        expectGapOnEveryKey(250, 0);
        expect(shownIn(frameOf()!.keys[0]!)).toBeCloseTo(250 - GAP, 9);
      });

      it('a turn before it shows: reopened with the page inside the gap', async () => {
        setReducedMotion(false);
        const { rerender } = render(<Pushed open frame="inset" />);
        await settle();
        rerender(<Pushed open={false} frame="inset" />);
        page().style.marginInlineEnd = '10px';
        snaps = [];
        played = [];
        rerender(<Pushed open frame="inset" />);
        expectGapOnEveryKey(10, WIDTH.md + GAP);
        expect(shownIn(frameOf()!.keys[0]!)).toBe(0);
      });

      it('in slow motion: the snap’s playback rate counted', () => {
        setReducedMotion(false);
        const play = Element.prototype.animate;
        // The snap surface slows its animations by their playback rate.
        Element.prototype.animate = function (k, o) {
          const a = play.call(this, k, o);
          if ((o as KeyframeAnimationOptions | undefined)?.id === 'snap') {
            Object.assign(a, { playbackRate: 0.1 });
          }
          return a;
        };
        try {
          render(<Pushed open frame="inset" timeScale={10} />);
        } finally {
          Element.prototype.animate = play;
        }
        expectOnThePagesClock(10);
      });

      for (const placement of ['end', 'start'] as const) {
        it(`its frame and clip cut on its leading side, its corners kept: ${placement}`, () => {
          setReducedMotion(false);
          render(<Pushed open frame="inset" placement={placement} />);
          const end = placement === 'end';
          for (const k of frameOf()!.keys) {
            expect(k[end ? 'right' : 'left']).toBe('0px');
            expect([k.top, k.bottom]).toEqual(['0px', '0px']);
          }
          const clip = clipOfPanel()!;
          expect(clip.rekeyed).toBe(1);
          const frames = frameOf()!.keys;
          clip.keys.forEach((k, i) => {
            const { l, r } = clipSides(k);
            expect(end ? r : l).toBe(0);
            expect(end ? l : r).toBeCloseTo(WIDTH.md - shownIn(frames[i]!), 9);
            expect(String(k.clipPath)).toMatch(/ round /);
          });
        });
      }

      it('its start is the page’s, when the page’s is set', () => {
        setReducedMotion(false);
        const play = Element.prototype.animate;
        // A page move that joins a running layout starts where it is now.
        Element.prototype.animate = function (k, o) {
          const a = play.call(this, k, o);
          if ((k as Keyframe[])[0]?.clipPath != null && this === page()) {
            Object.assign(a, { startTime: 1234 });
          }
          return a;
        };
        try {
          render(<Pushed open frame="inset" />);
        } finally {
          Element.prototype.animate = play;
        }
        expect(frameOf()!.anim.startTime).toBe(1234);
        expect(clipOfPanel()!.anim.startTime).toBe(1234);
      });

      const guardOf = () =>
        snaps.find(
          (p) =>
            p.el === panel() &&
            'opacity' in (p.keys[0] ?? {}) &&
            !('clipPath' in (p.keys[0] ?? {}))
        );
      const softOf = () =>
        snaps.find(
          (p) => p.el !== panel() && 'maskPosition' in (p.keys[0] ?? {})
        );
      const offsetOf = (k: Keyframe) =>
        Number((k as { computedOffset: number }).computedOffset);

      for (const phase of ['open', 'close'] as const) {
        it(`its sliver guard: under 4px wide it fades with its visible width, ${phase === 'open' ? 'opening' : 'closing'}`, async () => {
          setReducedMotion(false);
          const { rerender } = render(<Pushed open frame="inset" />);
          const [from, to] =
            phase === 'open' ? [0, WIDTH.md + GAP] : [WIDTH.md + GAP, 0];
          if (phase === 'close') {
            await settle();
            snaps = [];
            played = [];
            rerender(<Pushed open={false} frame="inset" />);
          }
          const guard = guardOf();
          expect(guard, 'the snap guards its sliver').toBeTruthy();
          expect(guard!.rekeyed).toBe(1);
          const [move] = pageMoves();
          expect(guard!.timing.easing).toBe(move!.options.easing);
          expect(Number(guard!.timing.duration)).toBeCloseTo(
            Number(move!.options.duration)
          );
          const at = guard!.keys.map((k) => {
            const p = offsetOf(k);
            const shown = Math.min(
              WIDTH.md,
              Math.max(0, from + (to - from) * p - GAP)
            );
            expect(Number(k.opacity)).toBeCloseTo(Math.min(1, shown / 4), 9);
            return shown;
          });
          // Keyed where it starts showing and where it is 4px wide, so it is exact between keys.
          expect(at.some((w) => Math.abs(w) < 1e-9)).toBe(true);
          expect(at.some((w) => Math.abs(w - 4) < 1e-9)).toBe(true);
        });
      }

      it('its soft edge rides the leading edge: its keyframes where the page puts that edge, on the page’s clock', () => {
        setReducedMotion(false);
        // The frame as the snap plays it, before it is keyed: its leading inset over its own time.
        let frameKeys: Keyframe[] = [];
        let frameTiming: EffectTiming | null = null;
        const play = Element.prototype.animate;
        Element.prototype.animate = function (k, o) {
          if (this.classList.contains('cds-side-panel__frame')) {
            frameKeys = (k as Keyframe[]).map((x) => ({ ...x }));
            frameTiming = { ...(o as EffectTiming) };
          }
          return play.call(this, k, o);
        };
        try {
          render(<Pushed open frame="inset" />);
        } finally {
          Element.prototype.animate = play;
        }
        const soft = softOf();
        expect(soft, 'the snap plays its soft edge').toBeTruthy();
        expect(soft!.rekeyed).toBe(1);
        const [move] = pageMoves();
        expect(soft!.timing.easing).toBe(move!.options.easing);
        expect(Number(soft!.timing.duration)).toBeCloseTo(
          Number(move!.options.duration)
        );
        const offsets = soft!.keys.map(offsetOf);
        expect(offsets[0]).toBe(0);
        expect(offsets.at(-1)).toBe(1);
        for (let i = 1; i < offsets.length; i++) {
          expect(offsets[i]!).toBeGreaterThanOrEqual(offsets[i - 1]!);
        }
        // The snap's frame from the gap beyond its edge to none: its leading inset at its start and end.
        expect(parseFloat(String(frameKeys[0]!.left))).toBeCloseTo(
          WIDTH.md + GAP
        );
        expect(parseFloat(String(frameKeys.at(-1)!.left))).toBeCloseTo(0);
        expect(frameTiming).toBeTruthy();
      });

      it('the snap’s other animations keep their own keyframes and timing', () => {
        setReducedMotion(false);
        render(<Pushed open frame="inset" />);
        const keyed = [frameOf(), clipOfPanel(), guardOf(), softOf()];
        const others = snaps.filter((p) => !keyed.includes(p));
        expect(others.every((p) => p.rekeyed === 0)).toBe(true);
      });

      it('a new size while open: not keyed again', async () => {
        setReducedMotion(false);
        const { rerender } = render(<Pushed open frame="inset" />);
        await settle();
        rerender(<Pushed open frame="inset" size="lg" />);
        expect(frameOf()!.rekeyed).toBe(1);
      });

      it('floating, without a page and reduced: not keyed', () => {
        setReducedMotion(false);
        const floating = render(<Pushed open frame="floating" />);
        expect(snaps.length).toBeGreaterThan(0);
        expect(snaps.every((p) => p.rekeyed === 0)).toBe(true);
        floating.unmount();
        snaps = [];
        const alone = render(<SidePanel open frame="inset" title="Filters" />);
        expect(snaps.every((p) => p.rekeyed === 0)).toBe(true);
        alone.unmount();
        snaps = [];
        setReducedMotion(true);
        render(<Pushed open frame="inset" />);
        expect(snaps.every((p) => p.rekeyed === 0)).toBe(true);
      });
    });
  });

  describe('the reveal’s keys', () => {
    /** The visible width the keys draw at a point of the page's move, linear between them. */
    const shownAt = (
      keys: ReturnType<typeof revealKeys>,
      width: number,
      p: number
    ) => {
      const i = Math.max(
        0,
        keys.findIndex((k, j) => p <= k.offset && j > 0) - 1
      );
      const a = keys[i]!;
      const b = keys[i + 1] ?? a;
      const t =
        b.offset > a.offset ? (p - a.offset) / (b.offset - a.offset) : 0;
      return width - (a.inset + (b.inset - a.inset) * t);
    };
    const W = WIDTH.md;
    for (const [name, from, to] of [
      ['opening from rest', 0, W + GAP],
      ['closing from open', W + GAP, 0],
      ['closed mid-open', 300, 0],
      ['reopened mid-close', 200, W + GAP],
      ['reopened before it shows', 10, W + GAP],
      ['closed before it showed', 10, 0],
    ] as const) {
      it(`${name}: the page’s offset less the gap, held at none and its width, at every point`, () => {
        const keys = revealKeys({ from, to, gap: GAP, width: W });
        expect(keys[0]!.offset).toBe(0);
        expect(keys.at(-1)!.offset).toBe(1);
        for (let p = 0; p <= 1; p += 1 / 512) {
          const offset = from + (to - from) * p;
          expect(shownAt(keys, W, p)).toBeCloseTo(
            Math.min(W, Math.max(0, offset - GAP)),
            9
          );
        }
      });
    }

    it('flush, with no gap: its leading edge is the page’s', () => {
      const keys = revealKeys({ from: 0, to: W, gap: 0, width: W });
      expect(keys).toEqual([
        { offset: 0, inset: W },
        { offset: 1, inset: 0 },
      ]);
    });

    it('keyframes sampled on the snap’s time: each where the page puts the edge it drew, held past the ends', () => {
      // Leading insets the snap drew at four points of its own time.
      const leads = [W + GAP, 300, 100, 0];
      const keys = leads.map((_, i) => ({
        computedOffset: i / 3,
        maskPosition: `${i}`,
      }));
      const lead = (o: number) => leads[Math.round(o * 3)]!;
      // Opening from rest: the edge is W + gap − offset, so each lands at its own share of the room.
      const open = keysOnPage(keys, lead, {
        from: 0,
        to: W + GAP,
        gap: GAP,
        width: W,
      });
      expect(open.map((k) => k.offset)).toEqual([
        0,
        (W + GAP - 300) / (W + GAP),
        (W + GAP - 100) / (W + GAP),
        1,
      ]);
      expect(open.map((k) => k.maskPosition)).toEqual(['0', '1', '2', '3']);
      expect(open.some((k) => 'computedOffset' in k)).toBe(false);
      // A turn from a page already 200px out: what the page has passed is held at its start.
      const turned = keysOnPage(keys, lead, {
        from: 200,
        to: W + GAP,
        gap: GAP,
        width: W,
      });
      expect(turned[0]!.offset).toBe(0);
      expect(turned[0]!.maskPosition).toBe('1');
      expect(turned.at(-1)!.offset).toBe(1);
    });

    it('a page that doesn’t move: one place, start to end', () => {
      const keys = revealKeys({ from: 100, to: 100, gap: GAP, width: W });
      expect(keys).toEqual([
        { offset: 0, inset: W - (100 - GAP) },
        { offset: 1, inset: W - (100 - GAP) },
      ]);
    });
  });

  describe('by its edge, at its full height on every frame', () => {
    /** The frame's top and bottom, and the panel's clip at top and bottom, in each keyframe the snap plays: px. */
    const heightInsets = () =>
      played
        .filter(
          (p) =>
            p.el.classList.contains('cds-side-panel__frame') ||
            (p.el === panel() &&
              String(p.keyframes[0]?.clipPath ?? '').startsWith('inset('))
        )
        .flatMap((p) =>
          p.keyframes.flatMap((k) => {
            if (k.clipPath != null) {
              const [t = '0', , b = '0'] = String(k.clipPath)
                .replace(/^inset\(|\s+round.*$|\)$/g, '')
                .split(/\s+/);
              return [parseFloat(t), parseFloat(b)];
            }
            return [parseFloat(String(k.top)), parseFloat(String(k.bottom))];
          })
        );
    for (const frame of ['flush', 'inset'] as const) {
      for (const exit of ['collapse', 'reversed'] as const) {
        for (const slideIn of [true, false]) {
          // An inset panel with nothing pushed scales on both axes (profile.test.ts).
          if (frame === 'inset' && !slideIn) continue;
          it(`${frame}, ${exit}${slideIn ? ', pushing the page' : ''}: no height change, opening or leaving`, async () => {
            setReducedMotion(false);
            const Panel = ({ open }: { open: boolean }) => (
              <>
                <div id="page" />
                <SidePanel
                  open={open}
                  frame={frame}
                  exit={exit}
                  slideIn={slideIn}
                  selectorPageContent="#page"
                  title="Filters"
                />
              </>
            );
            const { rerender } = render(<Panel open />);
            const opening = heightInsets();
            expect(opening.length, 'the snap plays its frame').toBeGreaterThan(
              0
            );
            expect(opening.every((v) => v === 0)).toBe(true);
            await settle();
            played = [];
            rerender(<Panel open={false} />);
            const leaving = heightInsets();
            expect(leaving.length, 'the snap plays its frame').toBeGreaterThan(
              0
            );
            expect(leaving.every((v) => v === 0)).toBe(true);
          });
        }
      }
    }
  });

  describe('by its edge, reversed is the collapse: the width on the whole out clock', () => {
    /** The frame's moves as the snap plays them, leaving. */
    const frameMoves = () =>
      played.filter((p) => p.el.classList.contains('cds-side-panel__frame'));
    /** Its visible width in a frame keyframe: the box less its left and right insets. */
    const widthIn = (k: Keyframe) =>
      WIDTH.md -
      parseFloat(String(k.left ?? 0)) -
      parseFloat(String(k.right ?? 0));
    const leave = async (
      frame: 'flush' | 'inset',
      exit: 'collapse' | 'reversed',
      slideIn: boolean
    ) => {
      const Panel = ({ open }: { open: boolean }) => (
        <>
          <div id="page" />
          <SidePanel
            open={open}
            frame={frame}
            exit={exit}
            slideIn={slideIn}
            selectorPageContent="#page"
            title="Filters"
          />
        </>
      );
      const { rerender, unmount } = render(<Panel open />);
      await settle();
      played = [];
      rerender(<Panel open={false} />);
      const moves = frameMoves();
      const pageMove = pageMoves()[0];
      unmount();
      return { moves, pageMove };
    };
    for (const frame of ['flush', 'inset'] as const) {
      for (const slideIn of [true, false]) {
        // An inset panel with nothing pushed scales on both axes (profile.test.ts).
        if (frame === 'inset' && !slideIn) continue;
        it(`${frame}${slideIn ? ', pushing the page' : ''}: the same frames on the same clock, gone only on its last frame`, async () => {
          setReducedMotion(false);
          // The md panel's in is slow-01 (the library's Axial steps), its out one step faster.
          const out = motionTokens.duration[stepDown('slow-01')];
          const collapse = await leave(frame, 'collapse', slideIn);
          const reversed = await leave(frame, 'reversed', slideIn);
          for (const { moves } of [collapse, reversed]) {
            expect(moves.length, 'the snap plays its frame').toBe(1);
            const [move] = moves;
            // The md panel's whole out clock, one step faster than its in (slow-01).
            expect(move!.options.duration).toBeCloseTo(out);
            // No tail: the width reaches nothing only on its last keyframe.
            const widths = move!.keyframes.map(widthIn);
            expect(widths[0]).toBeCloseTo(WIDTH.md);
            expect(widths.at(-1)).toBeCloseTo(0);
            expect(widths.slice(0, -1).every((w) => w > 0.5)).toBe(true);
          }
          expect(reversed.moves[0]!.keyframes).toEqual(
            collapse.moves[0]!.keyframes
          );
          expect(reversed.moves[0]!.options).toEqual(
            collapse.moves[0]!.options
          );
          if (slideIn) {
            // The page leaves on the same clock.
            expect(reversed.pageMove!.options.duration).toBeCloseTo(out);
          }
        });
      }
    }
  });

  describe('the close button', () => {
    for (const frame of ['flush', 'inset', 'floating'] as const) {
      for (const placement of ['start', 'end'] as const) {
        it(`holds still in the panel as the content arrives: ${frame}, ${placement}`, () => {
          setReducedMotion(false);
          render(
            <SidePanel
              open
              frame={frame}
              placement={placement}
              title="Filters"
            />
          );
          const arrive = played.find((p) =>
            p.el.classList.contains('cds-side-panel__arrive')
          );
          const close = played.find((p) =>
            p.el.classList.contains('cds-side-panel__close')
          );
          expect(arrive, 'the content arrives').toBeTruthy();
          expect(close, 'the close button takes it back').toBeTruthy();
          const along = frame === 'floating' ? 'top' : 'left';
          const from = parseFloat(String(arrive!.keyframes[0]![along]));
          // The inset panel's own profile moves its content 16px; flush and floating keep 8px.
          expect(Math.abs(from)).toBe(frame === 'inset' ? 16 : 8);
          // Flush and floating panels keep the entrance's curve; the inset panel plays its own.
          const entrance = snapEaseCss('entrance-productive');
          if (frame === 'inset')
            expect(arrive!.options.easing).not.toBe(entrance);
          else expect(arrive!.options.easing).toBe(entrance);
          expect(close!.keyframes[0]![along]).toBe(`${-from}px`);
          expect(close!.keyframes[1]![along]).toBe('0px');
          expect(close!.options).toEqual(arrive!.options);
        });
      }
    }

    it('moves a flush panel over an overlay 16px, and a plain flush one 8px', () => {
      setReducedMotion(false);
      const distance = (props: { includeOverlay?: boolean }) => {
        played.length = 0;
        const view = render(
          <SidePanel open frame="flush" title="Filters" {...props} />
        );
        const arrive = played.find((p) =>
          p.el.classList.contains('cds-side-panel__arrive')
        );
        view.unmount();
        return Math.abs(parseFloat(String(arrive!.keyframes[0]!.left)));
      };
      expect(distance({ includeOverlay: true })).toBe(16);
      expect(distance({})).toBe(8);
    });

    /** The content's move and the close button's, as played. */
    const arriveAndClose = () => ({
      arrive: played.filter((p) =>
        p.el.classList.contains('cds-side-panel__arrive')
      ),
      close: played.filter((p) =>
        p.el.classList.contains('cds-side-panel__close')
      ),
    });
    /** Fixed on screen: at every keyframe the close button's offset cancels the content's, on one timing. */
    const expectPinned = (
      a: Played | undefined,
      c: Played | undefined,
      along: 'left' | 'top' = 'left'
    ) => {
      expect(a, 'the content arrives').toBeTruthy();
      expect(c, 'the close button takes it back').toBeTruthy();
      expect(c!.keyframes.length).toBe(a!.keyframes.length);
      a!.keyframes.forEach((k, i) => {
        const sum =
          parseFloat(String(k[along])) +
          parseFloat(String(c!.keyframes[i]![along]));
        expect(sum).toBe(0);
      });
      expect(c!.options).toEqual(a!.options);
    };

    for (const frame of ['flush', 'inset'] as const) {
      for (const placement of ['start', 'end'] as const) {
        it(`pushing the page, it holds still on screen: ${frame}, ${placement}`, () => {
          setReducedMotion(false);
          render(<Pushed open frame={frame} placement={placement} />);
          const { arrive, close } = arriveAndClose();
          expectPinned(arrive[0], close[0]);
          // The panel itself never moves, so a button pinned in it is pinned on screen.
          expect(
            played.some(
              (p) =>
                p.el === panel() &&
                (p.keyframes[0]?.left != null ||
                  p.keyframes[0]?.right != null ||
                  p.keyframes[0]?.translate != null ||
                  p.keyframes[0]?.transform != null)
            )
          ).toBe(false);
        });
      }
    }

    it('leaving, both are held where they are, together', async () => {
      setReducedMotion(false);
      const play = Element.prototype.animate;
      const paused: string[] = [];
      // The content's and the button's moves still running as it closes.
      Element.prototype.animate = function (k, o) {
        const a = play.call(this, k, o);
        const name = ['cds-side-panel__arrive', 'cds-side-panel__close'].find(
          (c) => this.classList.contains(c)
        );
        if (name) {
          Object.assign(a, {
            playState: 'running',
            pause: () => paused.push(name),
          });
        }
        return a;
      };
      try {
        const { rerender } = render(<Pushed open frame="inset" />);
        rerender(<Pushed open={false} frame="inset" />);
      } finally {
        Element.prototype.animate = play;
      }
      expect(paused.sort()).toEqual([
        'cds-side-panel__arrive',
        'cds-side-panel__close',
      ]);
    });

    it('a turn: reopened as it leaves, the button takes back the content’s move from where it is', () => {
      setReducedMotion(false);
      const { rerender } = render(<Pushed open frame="inset" />);
      rerender(<Pushed open={false} frame="inset" />);
      // Where the content's move has it as it turns (jsdom draws none).
      (
        panel().querySelector('.cds-side-panel__arrive') as HTMLElement
      ).style.left = '3px';
      played = [];
      rerender(<Pushed open frame="inset" />);
      const { arrive, close } = arriveAndClose();
      expect(arrive[0]!.keyframes[0]!.left).toBe('3px');
      expectPinned(arrive[0], close[0]);
    });

    it('reduced: nothing to take back', () => {
      setReducedMotion(true);
      render(<SidePanel open frame="inset" title="Filters" />);
      expect(
        played.some((p) => p.el.classList.contains('cds-side-panel__close'))
      ).toBe(false);
    });
  });

  describe('reduced', () => {
    it('the page makes room at once, and takes it back at once', async () => {
      setReducedMotion(true);
      const { rerender } = render(<Pushed open />);
      await settle();
      expect(page().style.marginInlineEnd).toBe(`${WIDTH.md + GAP}px`);
      rerender(<Pushed open={false} />);
      await settle();
      expect(page().style.marginInlineEnd).toBe('');
    });
  });
});

describe('a contained panel: from its edge, toward the press', () => {
  const frames = () =>
    played.filter((p) => p.el.classList.contains('cds-side-panel__frame'));
  const insets = (k: Keyframe) => ({
    top: parseFloat(String(k.top ?? 0)),
    bottom: parseFloat(String(k.bottom ?? 0)),
    left: parseFloat(String(k.left ?? 0)),
    right: parseFloat(String(k.right ?? 0)),
  });
  /** A press at a height, as the panel's watcher hears it (the window's capture phase). */
  const pressAt = (y: number) =>
    act(() => {
      window.dispatchEvent(
        new MouseEvent('pointerdown', { clientY: y, bubbles: true })
      );
    });
  const Contained = ({ open }: { open: boolean }) => (
    <SidePanel open={open} frame="inset" title="Filters" />
  );
  const openFrom = (y: number | null) => {
    setReducedMotion(false);
    const view = render(<Contained open={false} />);
    if (y != null) pressAt(y);
    view.rerender(<Contained open />);
    return view;
  };

  it('opens on both axes, at its own profile’s start', () => {
    openFrom(null);
    const [move] = frames();
    const start = insets(move!.keyframes[0]!);
    const profile = sidePanelProfile('inset', 'collapse', null, true);
    // Height and width both scaled in; grown from the right edge (the end placement).
    expect(start.top + start.bottom).toBeCloseTo(800 * (1 - profile.fromY!));
    expect(start.left).toBeCloseTo(WIDTH.md * (1 - profile.fromX!));
    expect(start.right).toBeCloseTo(0);
  });

  it('with no press (a key), grows from the middle of its edge', () => {
    openFrom(null);
    const start = insets(frames()[0]!.keyframes[0]!);
    expect(start.top).toBeCloseTo(start.bottom);
  });

  it('with a press, grows from the edge’s height pulled toward it, part of the way', () => {
    openFrom(700);
    const start = insets(frames()[0]!.keyframes[0]!);
    // The origin sits below the middle (400) and above the press (700): top gets more of the inset.
    const y = (start.top / (start.top + start.bottom)) * 800;
    expect(y).toBeGreaterThan(400);
    expect(y).toBeLessThan(700);
    expect(y).toBeCloseTo(400 + (700 - 400) * SIDE_PANEL_ORIGIN_BIAS);
  });

  it('a press far from the panel leaves the origin on its edge', () => {
    openFrom(100000);
    const start = insets(frames()[0]!.keyframes[0]!);
    expect(Number.isFinite(start.top + start.bottom)).toBe(true);
    expect(start.bottom).toBeGreaterThanOrEqual(0);
    expect(start.top).toBeGreaterThanOrEqual(0);
  });

  it('leaves by folding to the edge it is attached to: the width closes toward the right, the height held', async () => {
    const view = openFrom(null);
    await settle();
    played = [];
    view.rerender(<Contained open={false} />);
    const move = frames()[0]!;
    const end = insets(move.keyframes.at(-1)!);
    expect(end.left).toBeGreaterThan(0);
    expect(end.right).toBeCloseTo(0);
    expect(end.top).toBeCloseTo(0);
    expect(end.bottom).toBeCloseTo(0);
  });

  it('a box that changed while open (shorter, so the height it grew from is outside it) still folds to the attached edge, width only', async () => {
    const view = openFrom(700);
    await settle();
    played = [];
    // It is shorter now (a size picked, a size-class edge): the height it
    // grew from is outside the box, which is still taller than it is wide.
    panelHeight = 500;
    view.rerender(<Contained open={false} />);
    const end = insets(frames()[0]!.keyframes.at(-1)!);
    expect(end.left).toBeGreaterThan(0);
    expect(end.right).toBeCloseTo(0);
    expect(end.bottom).toBeLessThanOrEqual(500);
    expect(end.top).toBeGreaterThanOrEqual(0);
  });

  it('a flush panel with no overlay still grows by its width alone, whatever the press', () => {
    setReducedMotion(false);
    const view = render(<SidePanel open={false} title="Filters" />);
    pressAt(700);
    view.rerender(<SidePanel open title="Filters" />);
    const start = insets(frames()[0]!.keyframes[0]!);
    expect(start.top).toBeCloseTo(0);
    expect(start.bottom).toBeCloseTo(0);
  });
});
