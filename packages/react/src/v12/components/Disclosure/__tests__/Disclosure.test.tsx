/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import { useRef, useState } from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setReducedMotion } from '../../../vitest.dom';
import {
  disclosureArrival,
  disclosureContentMs,
  disclosureTiming,
  MULTI_BODY_CAP,
  useDisclosureBody,
  useDisclosureMoves,
  type DisclosureMoves,
} from '../index';

setReducedMotion(true);

afterEach(() => {
  setReducedMotion(true);
});

function DisclosureHarness({
  initialOpen = false,
  controlledOpen,
  onToggle,
  reduced = false,
  still = false,
  customMoves,
}: {
  initialOpen?: boolean;
  controlledOpen?: boolean;
  onToggle?: (next: boolean) => void;
  reduced?: boolean;
  still?: boolean;
  customMoves?: DisclosureMoves;
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(initialOpen);
  const open = controlledOpen ?? uncontrolledOpen;
  const rootRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const defaultMoves = useDisclosureMoves(rootRef);
  const moves = customMoves ?? defaultMoves;
  const { landed, present, bodyProps } = useDisclosureBody(
    bodyRef,
    open,
    moves,
    reduced,
    still
  );

  const toggle = () => {
    const next = !open;
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onToggle?.(next);
  };

  return (
    <div ref={rootRef}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls="disclosure-panel"
        onClick={toggle}>
        Toggle details
      </button>
      <div
        id="disclosure-panel"
        ref={bodyRef}
        className="cds-disclosure__body"
        data-landed={String(landed)}
        data-present={String(present)}
        {...bodyProps}>
        <div className="cds-disclosure__clip">
          <div className="cds-disclosure__content">Disclosed content</div>
        </div>
      </div>
    </div>
  );
}

describe('disclosure timing and arrival helpers', () => {
  it('pins MULTI_BODY_CAP and exact open, shut, multi-body, and swap duration tokens', () => {
    expect(MULTI_BODY_CAP).toBe('moderate-02');

    // Single open by distance: 100px -> moderate-01, 300px -> moderate-02, 600px -> moderate-03.
    expect(disclosureTiming([100])).toEqual({
      token: 'moderate-01',
      kind: 'open',
      travel: 100,
      capped: false,
    });
    expect(disclosureTiming([300])).toEqual({
      token: 'moderate-02',
      kind: 'open',
      travel: 300,
      capped: false,
    });
    expect(disclosureTiming([600])).toEqual({
      token: 'moderate-03',
      kind: 'open',
      travel: 600,
      capped: false,
    });

    // Single shut steps down one token: 100 -> fast-02, 300 -> moderate-01, 600 -> moderate-02.
    expect(disclosureTiming([-100]).token).toBe('fast-02');
    expect(disclosureTiming([-300]).token).toBe('moderate-01');
    expect(disclosureTiming([-600]).token).toBe('moderate-02');

    // Multi-body expand all is capped at moderate-02.
    expect(disclosureTiming([300, 300, 300])).toEqual({
      token: 'moderate-02',
      kind: 'open',
      travel: 900,
      capped: true,
    });

    // Swap does not step down.
    expect(disclosureTiming([300, -300])).toEqual({
      token: 'moderate-02',
      kind: 'swap',
      travel: 300,
      capped: false,
    });
  });

  it('computes disclosureContentMs (one token longer than body clock) and disclosureArrival distance', () => {
    const el = document.createElement('div');
    // First duration token strictly greater than bodyMs: 0 -> 80 (fast-01), 120 -> 160 (moderate-01).
    expect(disclosureContentMs(el, 0)).toBe(80);
    expect(disclosureContentMs(el, 120)).toBe(160);

    const arrival = disclosureArrival(el, 160);
    expect(arrival.distance).toBe(8);
    expect(arrival.duration).toBe(220);
  });
});

describe('useDisclosureBody & useDisclosureMoves', () => {
  it('toggles aria-expanded, inert, data-open, and data-unclipped via keyboard Enter and Space', async () => {
    const user = userEvent.setup();
    render(<DisclosureHarness reduced />);

    const trigger = screen.getByRole('button', { name: 'Toggle details' });
    const panel = document.getElementById('disclosure-panel')!;

    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(panel).toHaveAttribute('inert');
    expect(panel).not.toHaveAttribute('data-open');
    expect(panel).not.toHaveAttribute('data-unclipped');
    expect(panel).toHaveAttribute('data-present', 'false');

    await user.tab();
    expect(trigger).toHaveFocus();
    await user.keyboard('{Enter}');

    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(panel).not.toHaveAttribute('inert');
    expect(panel).toHaveAttribute('data-open', 'true');
    expect(panel).toHaveAttribute('data-unclipped', 'true');
    expect(panel).toHaveAttribute('data-present', 'true');

    await user.keyboard(' ');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(panel).toHaveAttribute('inert');
    expect(panel).not.toHaveAttribute('data-open');
  });

  it('keeps data-unclipped off while opening and present true while closing until moves.move calls landed', () => {
    const pending: Array<() => void> = [];
    const customMoves: DisclosureMoves = {
      move: vi.fn((_el, _open, landed) => {
        pending.push(landed);
      }),
    };

    const { rerender } = render(
      <DisclosureHarness
        controlledOpen={false}
        reduced={false}
        customMoves={customMoves}
      />
    );
    const panel = document.getElementById('disclosure-panel')!;

    // Opening in full motion: unclipped stays false until landed() fires.
    rerender(
      <DisclosureHarness
        controlledOpen={true}
        reduced={false}
        customMoves={customMoves}
      />
    );
    expect(customMoves.move).toHaveBeenCalledTimes(1);
    expect(panel).toHaveAttribute('data-open', 'true');
    expect(panel).toHaveAttribute('data-landed', 'false');
    expect(panel).not.toHaveAttribute('data-unclipped');

    act(() => {
      pending.shift()!();
    });
    expect(panel).toHaveAttribute('data-landed', 'true');
    expect(panel).toHaveAttribute('data-unclipped', 'true');

    // Closing in full motion: present stays true until landed() fires.
    rerender(
      <DisclosureHarness
        controlledOpen={false}
        reduced={false}
        customMoves={customMoves}
      />
    );
    expect(panel).toHaveAttribute('data-present', 'true');
    expect(panel).toHaveAttribute('data-landed', 'false');

    act(() => {
      pending.shift()!();
    });
    expect(panel).toHaveAttribute('data-present', 'false');
    expect(panel).toHaveAttribute('data-landed', 'true');
  });

  it('lands immediately when reduced, still, or inside data-still without calling moves.move', () => {
    const moveSpy = vi.fn();
    const customMoves: DisclosureMoves = { move: moveSpy };

    const { rerender } = render(
      <DisclosureHarness
        controlledOpen={false}
        reduced
        customMoves={customMoves}
      />
    );
    const panel = document.getElementById('disclosure-panel')!;
    expect(panel).toHaveAttribute('data-reduced', 'true');

    rerender(
      <DisclosureHarness
        controlledOpen={true}
        reduced
        customMoves={customMoves}
      />
    );
    expect(moveSpy).not.toHaveBeenCalled();
    expect(panel).toHaveAttribute('data-landed', 'true');

    // still={true} prop lands immediately even at full motion.
    rerender(
      <DisclosureHarness
        controlledOpen={false}
        reduced={false}
        still
        customMoves={customMoves}
      />
    );
    expect(moveSpy).not.toHaveBeenCalled();
    expect(panel).toHaveAttribute('data-landed', 'true');

    // Ancestor [data-still] also lands immediately.
    const { rerender: rerenderStill } = render(
      <div data-still="">
        <DisclosureHarness
          controlledOpen={false}
          reduced={false}
          customMoves={customMoves}
        />
      </div>
    );
    rerenderStill(
      <div data-still="">
        <DisclosureHarness
          controlledOpen={true}
          reduced={false}
          customMoves={customMoves}
        />
      </div>
    );
    expect(moveSpy).not.toHaveBeenCalled();
  });

  it('completes through real moveDisclosure and falls back to landed() when root is null', async () => {
    const { rerender } = render(
      <DisclosureHarness controlledOpen={false} reduced={false} />
    );
    rerender(<DisclosureHarness controlledOpen={true} reduced={false} />);

    // Flush the microtask queue used by moveDisclosure to measure and settle.
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(document.getElementById('disclosure-panel')).toHaveAttribute(
      'data-landed',
      'true'
    );

    // useDisclosureMoves calls landed() immediately when root resolves to null.
    const landed = vi.fn();
    function NullRootProbe() {
      const moves = useDisclosureMoves(() => null);
      return (
        <button
          type="button"
          onClick={() =>
            moves.move(document.createElement('div'), true, landed)
          }>
          Run
        </button>
      );
    }
    const user = userEvent.setup();
    render(<NullRootProbe />);
    await user.click(screen.getByRole('button', { name: 'Run' }));
    expect(landed).toHaveBeenCalledTimes(1);
  });
});
