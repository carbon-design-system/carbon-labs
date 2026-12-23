/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The boolean `reduced`, kept for callers written before `level`: the old
// shape goes in, carbon-motion gets a level.

import { createElement, useContext } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { levelFromReduced, withLevel } from '../reduced-compat';

const seen = vi.hoisted(() => ({
  rollover: [] as unknown[],
  swap: [] as unknown[],
  layout: [] as unknown[],
}));

vi.mock('@carbon-labs/motion-core', async (importOriginal) => {
  const core =
    await importOriginal<typeof import('@carbon-labs/motion-core')>();
  return {
    ...core,
    attachRollover: (_root: unknown, options: unknown) => {
      seen.rollover.push(options);
      return () => {};
    },
    playContentSwap: (options: unknown) => {
      seen.swap.push(options);
      return {};
    },
    animateLayout: (...args: unknown[]) => {
      seen.layout.push(args[3]);
      return {};
    },
  };
});

const {
  FeedbackMotion,
  MotionProvider,
  TooltipMotion,
  TooltipMotionContext,
  animateLayout,
  attachRollover,
  beginLayout,
  useFeedbackMotion,
} = await import('../index');
const { playContentSwap } = await import('../motion-signal');

/** The page at a level: the element, with `data-motion-level` on it. */
function pageAt(level: string): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('data-motion-level', level);
  document.body.append(el);
  return el;
}

afterEach(() => {
  document.body.innerHTML = '';
  seen.rollover.length = 0;
  seen.swap.length = 0;
  seen.layout.length = 0;
});

describe('levelFromReduced', () => {
  it('reads false as full, whatever the page says', () => {
    expect(levelFromReduced(false)).toBe('full');
    expect(levelFromReduced(false, pageAt('none'))).toBe('full');
  });

  it('reads true as reduced, or none where the page is at none', () => {
    expect(levelFromReduced(true)).toBe('reduced');
    expect(levelFromReduced(true, pageAt('full'))).toBe('reduced');
    expect(levelFromReduced(true, pageAt('none'))).toBe('none');
  });
});

describe('withLevel', () => {
  it('gives a level in place of the reduced, and leaves the rest', () => {
    expect(withLevel({ ms: 100, reduced: true })).toEqual({
      ms: 100,
      level: 'reduced',
    });
    expect(withLevel({ ms: 100, reduced: false })).toEqual({
      ms: 100,
      level: 'full',
    });
  });

  it('gives neither where neither was given (the page’s level)', () => {
    expect(withLevel({ ms: 100 })).toEqual({ ms: 100 });
  });

  it('lets a given level win over a reduced', () => {
    expect(withLevel({ reduced: true, level: 'full' })).toEqual({
      level: 'full',
    });
  });
});

describe('FeedbackMotion and useFeedbackMotion', () => {
  /** The settings a child reads under `<FeedbackMotion {...props}>`. */
  function read(
    props: {
      reduced?: boolean;
      level?: 'full' | 'reduced' | 'none';
    },
    page?: 'full' | 'reduced' | 'none'
  ) {
    let got: ReturnType<typeof useFeedbackMotion> | undefined;
    const Probe = () => {
      got = useFeedbackMotion();
      return null;
    };
    const tree = createElement(FeedbackMotion, props, createElement(Probe));
    renderToStaticMarkup(
      page ? createElement(MotionProvider, { level: page }, tree) : tree
    );
    return got!;
  }

  it('reads a reduced of true as the reduced level, and false as full', () => {
    expect(read({ reduced: true })).toMatchObject({
      level: 'reduced',
      reduced: true,
    });
    expect(read({ reduced: false })).toMatchObject({
      level: 'full',
      reduced: false,
    });
  });

  it('gives a reduced to read: true at reduced and at none, false at full', () => {
    expect(read({ level: 'none' }).reduced).toBe(true);
    expect(read({ level: 'reduced' }).reduced).toBe(true);
    expect(read({ level: 'full' }).reduced).toBe(false);
  });

  it('reads a reduced of true as none where the page is at none, and false as full there', () => {
    expect(read({ reduced: true }, 'none').level).toBe('none');
    expect(read({ reduced: true }, 'full').level).toBe('reduced');
    expect(read({ reduced: false }, 'none').level).toBe('full');
  });

  it('lets a given level win over a reduced', () => {
    expect(read({ level: 'none', reduced: false })).toMatchObject({
      level: 'none',
      reduced: true,
    });
  });
});

describe('TooltipMotion', () => {
  /** The context a child reads under `<TooltipMotion {...props}>`. */
  function read(props: {
    reduced?: boolean;
    level?: 'full' | 'reduced' | 'none';
  }) {
    let got: { level?: string; reduced?: boolean } | undefined;
    const Probe = () => {
      got = useContext(TooltipMotionContext) as typeof got;
      return null;
    };
    renderToStaticMarkup(
      createElement(TooltipMotion, props, createElement(Probe))
    );
    return got!;
  }

  it('reads a reduced of true as the reduced level, and false as full', () => {
    expect(read({ reduced: true }).level).toBe('reduced');
    expect(read({ reduced: false }).level).toBe('full');
  });

  it('follows the page with neither, and lets a given level win', () => {
    expect(read({}).level).toBeUndefined();
    expect(read({ level: 'none', reduced: false }).level).toBe('none');
  });
});

describe('beginLayout', () => {
  it('takes a reduced of false as full on a page at none, and true as none there', () => {
    const root = pageAt('none');
    const full = beginLayout(root, { ms: 100, reduced: false });
    expect(full.level).toBe('full');
    full.end();
    const none = beginLayout(root, { ms: 100, reduced: true });
    expect(none.level).toBe('none');
    none.end();
  });

  it('takes a reduced of true as reduced on a page at full', () => {
    const root = pageAt('full');
    const tx = beginLayout(root, { ms: 100, reduced: true });
    expect(tx.level).toBe('reduced');
    tx.end();
  });
});

describe('animateLayout', () => {
  it('hands carbon-motion a level for the reduced', () => {
    const root = pageAt('full');
    const el = document.createElement('div');
    root.append(el);
    animateLayout(root, el, [], { ms: 100, reduced: true });
    expect(seen.layout).toEqual([{ ms: 100, level: 'reduced' }]);
  });
});

describe('playContentSwap', () => {
  it('hands carbon-motion a level for the reduced', () => {
    const out = document.createElement('div');
    const incoming = document.createElement('div');
    pageAt('full').append(out, incoming);
    playContentSwap({ out, in: incoming, direction: 1, reduced: false });
    expect(seen.swap).toEqual([
      { out, in: incoming, direction: 1, level: 'full' },
    ]);
  });
});

describe('attachRollover', () => {
  it('reads the reduced getter as a level getter, on each call', () => {
    const root = pageAt('full');
    let reduced = true;
    attachRollover(root, { selector: 'a', reduced: () => reduced });
    const options = seen.rollover[0] as {
      selector: string;
      reduced?: unknown;
      level: () => string;
    };
    expect(options.selector).toBe('a');
    expect(options.reduced).toBeUndefined();
    expect(options.level()).toBe('reduced');
    reduced = false;
    expect(options.level()).toBe('full');
  });

  it('leaves a level getter alone, and a call with neither', () => {
    const root = pageAt('full');
    const level = () => 'none' as const;
    attachRollover(root, { level, reduced: () => false });
    attachRollover(root);
    expect((seen.rollover[0] as { level: unknown }).level).toBe(level);
    expect(seen.rollover[1]).toEqual({});
  });
});
