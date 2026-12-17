/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

import { useState } from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MotionProvider, type MotionLevel } from '@carbon-labs/v12-motion';
import '../../../vitest.setup';
import { setReducedMotion } from '../../../vitest.dom';
import { Menu, MenuItem } from '../index';

/* An open menu sits beside its trigger at every motion level. At `none` the
 * surface plays no snap, and it does not place the menu either (it places
 * through its own open step, which `none` skips), so the menu has to place
 * itself: left unplaced it draws at the page's top left corner, far from its
 * trigger. jsdom has no layout and no anchor positioning (`CSS.supports`), so
 * the place is the px the menu writes, from the rects below; what it cannot
 * check is the anchor tie (`position-anchor`) that the browser matrix probe
 * `overlay/anchored` reads. */

const TRIGGER = { x: 100, y: 120, width: 80, height: 32 };

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: HTMLElement) {
      return DOMRect.fromRect(
        this.textContent === 'Trigger'
          ? TRIGGER
          : this.classList.contains('cds-menu')
            ? { x: 0, y: 0, width: 160, height: 80 }
            : { x: 0, y: 0, width: 0, height: 0 }
      );
    }
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function Opened() {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  return (
    <>
      <button ref={setAnchor}>Trigger</button>
      <Menu
        label="Actions"
        open={anchor !== null}
        anchor={anchor}
        onClose={() => {}}>
        <MenuItem label="Duplicate" />
        <MenuItem label="Archive" />
      </Menu>
    </>
  );
}

/** The four levels: the provider forces three; `reduced` as the OS asks has no provider. */
const LEVELS: Array<{ name: string; level?: MotionLevel; os: boolean }> = [
  { name: 'full', level: 'full', os: false },
  { name: 'shorter-clock', level: 'reduced', os: false },
  { name: 'reduced (the OS asks)', os: true },
  { name: 'none', level: 'none', os: false },
];

/** Where the open menu was written, px. */
async function placed(level: MotionLevel | undefined, os: boolean) {
  setReducedMotion(os);
  render(
    level ? (
      <MotionProvider level={level}>
        <Opened />
      </MotionProvider>
    ) : (
      <Opened />
    )
  );
  await screen.findByRole('menu');
  const surface = document.querySelector<HTMLElement>('.cds-menu')!;
  await waitFor(() => expect(surface.style.left).not.toBe(''));
  return {
    left: parseFloat(surface.style.left),
    top: parseFloat(surface.style.top),
  };
}

describe('Menu is placed beside its trigger at every motion level', () => {
  it.each(LEVELS)('$name: not at the top left corner', async (l) => {
    const at = await placed(l.level, l.os);
    // Under the trigger's bottom edge, level with its left edge (the default
    // placement), not at 0, 0.
    expect(at.left).toBeGreaterThanOrEqual(TRIGGER.x - 1);
    expect(at.left).toBeLessThanOrEqual(TRIGGER.x + TRIGGER.width);
    expect(at.top).toBeGreaterThanOrEqual(TRIGGER.y);
    expect(at.top).toBeLessThanOrEqual(TRIGGER.y + TRIGGER.height + 16);
  });

  it('puts it exactly where `full` does, at every other level', async () => {
    const full = await placed('full', false);
    cleanup();
    for (const l of LEVELS.slice(1)) {
      expect(await placed(l.level, l.os), l.name).toEqual(full);
      cleanup();
    }
  });
});
