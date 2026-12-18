/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// What jsdom lacks for a plot's tests: a 2D canvas that takes every call, a
// size for the plot's element, Web Animations, and counts of the observers
// and listeners a plot adds, so a test can see that it removes them all.

/** Every call an element's `animate` took. */
export interface AnimateCall {
  el: Element;
  keyframes: Keyframe[];
  options: KeyframeAnimationOptions;
}

export interface PlotDom {
  animations: AnimateCall[];
  /** Observers and listeners now live, by kind. */
  live(): { resize: number; mutation: number; media: number };
  /** Sets `prefers-reduced-motion`. */
  setReducedMotion(reduced: boolean): void;
  restore(): void;
}

/**
 * A 2D context that accepts any call: methods return nothing, except the
 * few a renderer reads back.
 *
 * @param canvas The canvas it belongs to.
 * @returns The context.
 */
function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const image = (w: number, h: number) => ({
    width: w,
    height: h,
    data: new Uint8ClampedArray(Math.max(1, w * h * 4)),
  });
  const own: Record<string, unknown> = {
    canvas,
    measureText: () => ({ width: 0 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    createPattern: () => null,
    createImageData: image,
    getImageData: (_x: number, _y: number, w: number, h: number) => image(w, h),
    getLineDash: () => [],
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    isPointInPath: () => false,
  };
  return new Proxy(own, {
    get: (target, key: string) =>
      key in target ? target[key] : (target[key] = () => undefined),
    set: (target, key: string, value) => {
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

/**
 * Installs the stand-ins. Call `restore` after each test.
 *
 * @param size The size every element reports.
 * @returns The counts and the calls recorded.
 */
export function installPlotDom(size = { width: 400, height: 200 }): PlotDom {
  const animations: AnimateCall[] = [];
  const counts = { resize: 0, mutation: 0, media: 0 };
  const saved = {
    getContext: HTMLCanvasElement.prototype.getContext,
    animate: Element.prototype.animate,
    ResizeObserver: globalThis.ResizeObserver,
    MutationObserver: globalThis.MutationObserver,
    matchMedia: window.matchMedia,
    clientWidth: Object.getOwnPropertyDescriptor(
      Element.prototype,
      'clientWidth'
    ),
    clientHeight: Object.getOwnPropertyDescriptor(
      Element.prototype,
      'clientHeight'
    ),
  };
  let reduced = false;
  const mediaListeners = new Set<() => void>();

  const contexts = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>();
  HTMLCanvasElement.prototype.getContext = function (kind: string) {
    if (kind !== '2d') {
      return null;
    }
    if (!contexts.has(this)) {
      contexts.set(this, context2d(this));
    }
    return contexts.get(this) ?? null;
  } as typeof HTMLCanvasElement.prototype.getContext;

  Element.prototype.animate = function (
    keyframes: Keyframe[],
    options: KeyframeAnimationOptions
  ) {
    animations.push({ el: this, keyframes, options });
    return {
      finished: Promise.resolve(),
      cancel() {},
    } as unknown as Animation;
  } as typeof Element.prototype.animate;

  for (const side of ['clientWidth', 'clientHeight'] as const) {
    Object.defineProperty(Element.prototype, side, {
      configurable: true,
      get: () => (side === 'clientWidth' ? size.width : size.height),
    });
  }

  globalThis.ResizeObserver = class {
    observe() {
      counts.resize += 1;
    }
    unobserve() {}
    disconnect() {
      counts.resize -= 1;
    }
  } as unknown as typeof ResizeObserver;

  const RealMutationObserver = saved.MutationObserver;
  globalThis.MutationObserver = class extends RealMutationObserver {
    private on = false;
    observe(target: Node, options?: MutationObserverInit) {
      if (!this.on) {
        this.on = true;
        counts.mutation += 1;
      }
      super.observe(target, options);
    }
    disconnect() {
      if (this.on) {
        this.on = false;
        counts.mutation -= 1;
      }
      super.disconnect();
    }
  };

  window.matchMedia = (() => ({
    get matches() {
      return reduced;
    },
    addEventListener: (_type: string, cb: () => void) => {
      mediaListeners.add(cb);
      counts.media = mediaListeners.size;
    },
    removeEventListener: (_type: string, cb: () => void) => {
      mediaListeners.delete(cb);
      counts.media = mediaListeners.size;
    },
  })) as unknown as typeof window.matchMedia;

  return {
    animations,
    live: () => ({ ...counts }),
    setReducedMotion(next) {
      reduced = next;
      for (const cb of [...mediaListeners]) {
        cb();
      }
    },
    restore() {
      HTMLCanvasElement.prototype.getContext = saved.getContext;
      Element.prototype.animate = saved.animate;
      globalThis.ResizeObserver = saved.ResizeObserver;
      globalThis.MutationObserver = saved.MutationObserver;
      window.matchMedia = saved.matchMedia;
      for (const side of ['clientWidth', 'clientHeight'] as const) {
        const was = saved[side];
        if (was) {
          Object.defineProperty(Element.prototype, side, was);
        }
      }
    },
  };
}
