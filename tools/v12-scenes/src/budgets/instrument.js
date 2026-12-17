/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The budget tier's counters, added to every page before it loads (an init
// script: plain browser code, no imports). `window.__budgets` holds them:
//
//   observers  live ResizeObservers and MutationObservers (observing at
//              least one target)
//   listeners  live listeners on window and on document
//   frames     requestAnimationFrame calls, with their call sites
//   reads      getBoundingClientRect, getClientRects, getComputedStyle and
//              offset* reads, with their call sites
//   moves      pointermove events the page received
//   react      commits and the components rendered in them, through the
//              devtools hook React looks for
//   long       long animation frames: each one's script time
//   animations each Web Animation, CSS animation and transition: when it
//              started, when it was declared to end and when it finished
//
// Call sites are the stack's frames as `url:line:column`, joined by `\n`;
// the runner maps them to their sources to tell the component's own calls
// from the Storybook preview's.

(() => {
  if (window.__budgets) {
    return;
  }
  const B = {
    observers: { resize: 0, mutation: 0 },
    listeners: { window: 0, document: 0 },
    frames: 0,
    reads: 0,
    moves: 0,
    commits: 0,
    renders: 0,
    sites: { frames: {}, reads: {} },
    long: [],
    animations: [],
  };
  window.__budgets = B;

  // A call site: the first frames of the page's own scripts (this script and
  // the runner's evaluations have no http address). An empty key is the
  // runner's.
  const FRAMES = 6;
  const site = (store) => {
    const limit = Error.stackTraceLimit;
    Error.stackTraceLimit = 16;
    const stack = new Error().stack || '';
    Error.stackTraceLimit = limit;
    const key = stack
      .split('\n')
      .map((l) => /(https?:\/\/\S+):(\d+):(\d+)\)?$/.exec(l.trim()))
      .filter(Boolean)
      .slice(0, FRAMES)
      .map((m) => `${m[1]}:${m[2]}:${m[3]}`)
      .join('\n');
    if (store) {
      store[key] = (store[key] || 0) + 1;
    }
    return key;
  };

  // Observers: live while they observe something.
  for (const [kind, name] of [
    ['resize', 'ResizeObserver'],
    ['mutation', 'MutationObserver'],
  ]) {
    const Native = window[name];
    if (!Native) {
      continue;
    }
    const proto = Native.prototype;
    const observe = proto.observe;
    const unobserve = proto.unobserve;
    const disconnect = proto.disconnect;
    const targets = new WeakMap();
    proto.observe = function (target, options) {
      let set = targets.get(this);
      if (!set) {
        set = new Set();
        targets.set(this, set);
      }
      if (!set.size) {
        B.observers[kind]++;
      }
      set.add(target);
      return observe.call(this, target, options);
    };
    if (unobserve) {
      proto.unobserve = function (target) {
        const set = targets.get(this);
        if (set && set.delete(target) && !set.size) {
          B.observers[kind]--;
        }
        return unobserve.call(this, target);
      };
    }
    proto.disconnect = function () {
      const set = targets.get(this);
      if (set && set.size) {
        B.observers[kind]--;
        set.clear();
      }
      return disconnect.call(this);
    };
  }

  // Listeners on window and document: one per type, capture and callback,
  // as the browser counts them. A window listener keeps its call site.
  const live = { window: new Map(), document: new Map() };
  const ids = new WeakMap();
  let nextId = 0;
  const idOf = (f) => {
    let id = ids.get(f);
    if (!id) {
      id = ++nextId;
      ids.set(f, id);
    }
    return id;
  };
  const which = (t) =>
    t === window ? 'window' : t === document ? 'document' : null;
  const capture = (o) => (typeof o === 'boolean' ? o : !!(o && o.capture));
  const add = EventTarget.prototype.addEventListener;
  const remove = EventTarget.prototype.removeEventListener;
  EventTarget.prototype.addEventListener = function (type, f, o) {
    const w = which(this);
    if (w && f && (typeof f === 'function' || typeof f === 'object')) {
      const key = `${type}|${capture(o)}|${idOf(f)}`;
      if (!live[w].has(key)) {
        live[w].set(key, w === 'window' ? site(null) : '');
      }
      B.listeners[w] = live[w].size;
    }
    return add.call(this, type, f, o);
  };
  EventTarget.prototype.removeEventListener = function (type, f, o) {
    const w = which(this);
    if (w && f && (typeof f === 'function' || typeof f === 'object')) {
      live[w].delete(`${type}|${capture(o)}|${idOf(f)}`);
      B.listeners[w] = live[w].size;
    }
    return remove.call(this, type, f, o);
  };

  // Frames.
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => {
    B.frames++;
    site(B.sites.frames);
    return raf(cb);
  };

  // Layout reads.
  const read = () => {
    B.reads++;
    site(B.sites.reads);
  };
  const wrap = (proto, key) => {
    const f = proto[key];
    proto[key] = function (...a) {
      read();
      return f.apply(this, a);
    };
  };
  wrap(Element.prototype, 'getBoundingClientRect');
  wrap(Element.prototype, 'getClientRects');
  const gcs = window.getComputedStyle;
  window.getComputedStyle = function (...a) {
    read();
    return gcs.apply(this, a);
  };
  for (const p of ['offsetWidth', 'offsetHeight', 'offsetTop', 'offsetLeft']) {
    const d = Object.getOwnPropertyDescriptor(HTMLElement.prototype, p);
    Object.defineProperty(HTMLElement.prototype, p, {
      configurable: true,
      get() {
        read();
        return d.get.call(this);
      },
    });
  }

  add.call(
    window,
    'pointermove',
    () => {
      B.moves++;
    },
    true
  );

  // React: a component rendered in a commit was mounted, or cloned with
  // work performed (flag 1); a subtree whose child was not cloned was not
  // touched.
  const visit = (fiber) => {
    if (
      [0, 1, 11, 15].includes(fiber.tag) &&
      (!fiber.alternate || fiber.flags & 1)
    ) {
      B.renders++;
    }
    if (fiber.alternate && fiber.alternate.child === fiber.child) {
      return;
    }
    for (let c = fiber.child; c; c = c.sibling) {
      visit(c);
    }
  };
  const renderers = new Map();
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    renderers,
    supportsFiber: true,
    inject(r) {
      const id = renderers.size + 1;
      renderers.set(id, r);
      return id;
    },
    onScheduleFiberRoot() {},
    onCommitFiberRoot(_id, root) {
      B.commits++;
      for (let c = root.current.child; c; c = c.sibling) {
        visit(c);
      }
    },
    onCommitFiberUnmount() {},
    onPostCommitFiberRoot() {},
    checkDCE() {},
  };

  // Long animation frames: the script time in each.
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        let script = 0;
        for (const s of e.scripts || []) {
          script += s.duration;
        }
        B.long.push({ start: e.startTime, duration: e.duration, script });
      }
    }).observe({ type: 'long-animation-frame', buffered: false });
  } catch {
    // No long animation frames in this browser: none are recorded.
  }

  // Animations: each one's start, declared end and finish.
  const seen = new WeakSet();
  const track = (a) => {
    if (seen.has(a)) {
      return;
    }
    seen.add(a);
    let end = Infinity;
    try {
      end = a.effect.getComputedTiming().endTime;
    } catch {
      return;
    }
    if (!Number.isFinite(end) || end <= 0) {
      return;
    }
    const row = { start: performance.now(), end, done: null, canceled: false };
    B.animations.push(row);
    a.addEventListener('finish', () => {
      row.done = performance.now();
    });
    a.addEventListener('cancel', () => {
      row.done = performance.now();
      row.canceled = true;
    });
  };
  const animate = Element.prototype.animate;
  Element.prototype.animate = function (...a) {
    const animation = animate.apply(this, a);
    track(animation);
    return animation;
  };
  for (const type of ['transitionrun', 'animationstart']) {
    add.call(
      document,
      type,
      (e) => {
        try {
          for (const a of e.target.getAnimations()) {
            track(a);
          }
        } catch {
          // A target that is gone has nothing to track.
        }
      },
      true
    );
  }

  /** Clears what accumulates; live counts stay. */
  B.reset = () => {
    B.frames = 0;
    B.reads = 0;
    B.moves = 0;
    B.commits = 0;
    B.renders = 0;
    B.sites = { frames: {}, reads: {} };
    B.long = [];
    B.animations = [];
  };
  /** The live window listeners: each one's type and call site. */
  B.windowListeners = () =>
    [...live.window].map(([key, at]) => ({
      type: key.split('|')[0],
      site: at,
    }));
  /** The frame-loop call sites since the last call, and clears them. */
  B.takeFrames = () => {
    const out = B.sites.frames;
    B.sites.frames = {};
    return out;
  };
  /** The live counts. */
  B.live = () => ({
    resizeObservers: B.observers.resize,
    mutationObservers: B.observers.mutation,
    windowListeners: B.listeners.window,
    documentListeners: B.listeners.document,
  });
})();
