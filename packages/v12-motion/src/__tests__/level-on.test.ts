/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// `useMotionLevelOn`: the level at a component's element, which a wrapper's
// `data-motion-level` lowers where no provider sets a level.

import {
  act,
  createElement,
  Profiler,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';
import { createRoot, hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  MotionProvider,
  useMotionLevelOn,
  type MotionLevel,
  type MotionLevelOn,
} from '../index';

/** The system's reduced-motion setting, set by a test. */
let systemReduced = false;

beforeAll(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal('matchMedia', () => ({
    get matches() {
      return systemReduced;
    },
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

let root: Root | null = null;

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  systemReduced = false;
  document.body.innerHTML = '';
});

let got: MotionLevelOn;

function Probe({ given }: { given?: MotionLevel }) {
  const ref = useRef<HTMLSpanElement>(null);
  got = useMotionLevelOn(ref, given);
  return createElement('span', { ref }, got.level);
}

/** `node` under a wrapper at `level` (none: no attribute). */
function mount(node: ReactNode, level?: MotionLevel): HTMLElement {
  const wrapper = document.body.appendChild(document.createElement('div'));
  if (level) {
    wrapper.setAttribute('data-motion-level', level);
  }
  root = createRoot(wrapper.appendChild(document.createElement('div')));
  act(() => root!.render(node));
  return wrapper;
}

const probe = (given?: MotionLevel) => createElement(Probe, { given });

describe('useMotionLevelOn', () => {
  it('is full with no attribute', () => {
    mount(probe());
    expect([got.level, got.read()]).toEqual(['full', 'full']);
  });

  it.each(['reduced', 'none'] as const)('follows a wrapper at %s', (level) => {
    mount(probe(), level);
    expect([got.level, got.read()]).toEqual([level, level]);
  });

  it('only lowers: a wrapper at full keeps the system setting', () => {
    systemReduced = true;
    mount(probe(), 'full');
    expect(got.level).toBe('reduced');
  });

  it('follows the attribute as it changes while mounted', async () => {
    const wrapper = mount(probe());
    for (const level of ['none', 'reduced', 'full'] as const) {
      await act(async () => {
        wrapper.setAttribute('data-motion-level', level);
      });
      expect([got.level, got.read()]).toEqual([level, level]);
    }
    await act(async () => {
      wrapper.removeAttribute('data-motion-level');
    });
    expect(got.level).toBe('full');
  });

  it('gives way to a provider that sets a level', () => {
    mount(createElement(MotionProvider, { level: 'full' }, probe()), 'none');
    expect([got.level, got.read()]).toEqual(['full', 'full']);
  });

  it.each([
    [undefined, 'full'],
    ['none', 'none'],
  ] as const)(
    "reads past a provider's mark, to a wrapper's (%s)",
    (wrapper, level) => {
      const nested = createElement(
        MotionProvider,
        { level: 'system' },
        probe()
      );
      mount(
        createElement(MotionProvider, { level: 'reduced' }, nested),
        wrapper
      );
      expect([got.level, got.read()]).toEqual([level, level]);
    }
  );

  it("keeps a family's level where it differs from the page's", () => {
    mount(probe('none'), 'reduced');
    expect([got.level, got.read()]).toEqual(['none', 'none']);
  });

  it("lowers a family's level that is the page's", () => {
    mount(probe('full'), 'reduced');
    expect(got.level).toBe('reduced');
  });

  // React can keep a `setState` of the value already held and commit once
  // more for it at the component's next urgent render, so none is made.
  it.each([
    ['mounting', undefined],
    ['mounting under a wrapper', 'none'],
    ['an attribute changes elsewhere', undefined],
  ] as const)('commits once a keystroke after %s', async (when, level) => {
    let commits = 0;
    let type = () => {};
    function Field() {
      const ref = useRef<HTMLSpanElement>(null);
      const [typed, setTyped] = useState(0);
      type = () => setTyped((n) => n + 1);
      useMotionLevelOn(ref);
      return createElement('span', { ref }, typed);
    }
    const onRender = () => commits++;
    mount(
      createElement(Profiler, { id: 'field', onRender }, createElement(Field)),
      level
    );
    // A keystroke renders ahead of what an effect or an observer set.
    const key = () => act(async () => flushSync(type));
    if (when === 'an attribute changes elsewhere') {
      const other = document.body.appendChild(document.createElement('div'));
      await act(async () => {
        other.setAttribute('data-motion-level', 'reduced');
      });
    }
    commits = 0;
    await key();
    expect(commits).toBe(1);
  });

  it('hydrates the server render, then follows the wrapper', async () => {
    const wrapper = document.body.appendChild(document.createElement('div'));
    wrapper.setAttribute('data-motion-level', 'none');
    const host = wrapper.appendChild(document.createElement('div'));
    host.innerHTML = renderToString(probe());
    expect(host.textContent).toBe('full');
    const errors = vi.spyOn(console, 'error');
    const recoverable = vi.fn();
    await act(async () => {
      root = hydrateRoot(host, probe(), { onRecoverableError: recoverable });
    });
    expect(recoverable).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
    expect(host.textContent).toBe('none');
    errors.mockRestore();
  });
});
