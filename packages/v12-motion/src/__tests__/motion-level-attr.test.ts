/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// `data-motion-level` on a page with no provider: the seam's React hooks take
// the system's setting, lowered by the attribute on `body` or `html`.

import { act, createElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  MotionProvider,
  useFeedbackMotion,
  useMotionPreference,
  usePrefersReducedMotion,
  useTooltipLevel,
  type MotionLevel,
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
  document.documentElement.removeAttribute('data-motion-level');
  document.body.removeAttribute('data-motion-level');
  document.body.innerHTML = '';
});

interface Read {
  reduced: boolean;
  preference: string;
  feedback: string;
  tooltip: string;
}

/** What the hooks say, mounted in `host` under `wrap`. */
function mount(
  wrap: (node: ReactNode) => ReactNode = (node) => node,
  host: HTMLElement = document.body.appendChild(document.createElement('div'))
): () => Read {
  let got: Read | undefined;
  const Probe = () => {
    got = {
      reduced: usePrefersReducedMotion(),
      preference: useMotionPreference().level,
      feedback: useFeedbackMotion().level,
      tooltip: useTooltipLevel(),
    };
    return null;
  };
  root = createRoot(host);
  act(() => root!.render(wrap(createElement(Probe))));
  return () => got!;
}

/** Every hook at one level. */
const all = (level: MotionLevel): Read => ({
  reduced: level !== 'full',
  preference: level,
  feedback: level,
  tooltip: level,
});

const LEVELS: MotionLevel[] = ['full', 'reduced', 'none'];

describe('data-motion-level with no provider', () => {
  for (const [name, element] of [
    ['html', () => document.documentElement],
    ['body', () => document.body],
  ] as const) {
    it.each(LEVELS)(`reads %s on ${name}`, (level) => {
      element().setAttribute('data-motion-level', level);
      expect(mount()()).toEqual(all(level));
    });
  }

  it('is full without the attribute', () => {
    expect(mount()()).toEqual(all('full'));
  });

  it('follows a change to the attribute while mounted', async () => {
    const read = mount();
    for (const level of ['none', 'reduced', 'full'] as const) {
      await act(async () => {
        document.documentElement.setAttribute('data-motion-level', level);
      });
      expect(read()).toEqual(all(level));
    }
  });

  it.each([
    ['full', 'reduced'],
    ['reduced', 'reduced'],
    ['none', 'none'],
  ] as const)(
    'only lowers: %s under the system reduced setting reads %s',
    (asked, level) => {
      systemReduced = true;
      document.documentElement.setAttribute('data-motion-level', asked);
      expect(mount()()).toEqual(all(level));
    }
  );

  it('is not read from a wrapper by a hook handed no element', () => {
    const wrapper = document.body.appendChild(document.createElement('div'));
    wrapper.setAttribute('data-motion-level', 'none');
    const host = wrapper.appendChild(document.createElement('div'));
    expect(mount(undefined, host)()).toEqual(all('full'));
  });

  it('gives way to a provider that sets a level', () => {
    document.documentElement.setAttribute('data-motion-level', 'none');
    const read = mount((node) =>
      createElement(MotionProvider, { level: 'full' }, node)
    );
    expect(read()).toEqual(all('full'));
  });
});
