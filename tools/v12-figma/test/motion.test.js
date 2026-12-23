/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ROOT, SOURCES } from '../src/config.js';
import {
  FAMILY_GATES,
  GATE_SKIP,
  GATE_VIA_CHILD,
  GLIDE_ROWS,
  STATE_ITEMS,
  gateAllows,
  glideOf,
  readContract,
  readHoverLegs,
  tokensOfItem,
  tokensOfStateItem,
} from '../src/motion.js';

const REGISTRY = [
  'duration-fast-01',
  'duration-fast-02',
  'easing-standard-productive',
  'pattern-hover-intent-close',
  'pattern-hover-intent-open',
  'pattern-rollover-lightness',
  'pattern-rollover-rehover',
  'pattern-rollover-shape',
  'pattern-snap-mark',
];
const BY_NAME = {
  'duration-fast-01': { value: 80 },
  'duration-fast-02': { value: 120 },
  'easing-standard-productive': { value: [0.3, 0, 0.45, 1] },
};
const LEGS = {
  in: { duration: 'fast-02', easing: 'standard-productive' },
  out: { duration: 'fast-01', easing: 'standard-productive' },
};
// carbon-motion 0.3.2's standard-productive: cubic-bezier(0.3, 0, 0.45, 1) (0.3.0 had 0.4, 0, 0.2, 1).
const STANDARD = {
  token: 'easing-standard-productive',
  bezier: [0.3, 0, 0.45, 1],
};

describe('which tokens an item owns', () => {
  it('matches whole words only', () => {
    // `roll` is the number's roll, not the rollover's family.
    expect(tokensOfItem('roll', REGISTRY)).toEqual([]);
    expect(tokensOfItem('rollover', REGISTRY)).toEqual([
      'pattern-rollover-lightness',
      'pattern-rollover-rehover',
      'pattern-rollover-shape',
    ]);
    expect(tokensOfItem('snap', REGISTRY)).toEqual(['pattern-snap-mark']);
  });

  it('gives a state item nothing by its name', () => {
    expect(STATE_ITEMS.has('hover')).toBe(true);
    // `hover` starts the tooltip's `hover-intent` family; it is not that.
    expect(tokensOfItem('hover', REGISTRY)).toEqual([]);
    expect(tokensOfItem('press', REGISTRY)).toEqual([]);
  });
});

describe("the rollover stylesheet's hover legs", () => {
  it('reads the in leg and the out leg', () => {
    const text = `@mixin _rollover-hover-in($x) {
      transition:
        --cds-motion-rollover-hover var(--cds-motion-duration-fast-02)
          var(--cds-motion-easing-standard-productive),
        inset var(--cds-motion-duration-fast-01) var(--cds-motion-easing-standard-productive);
    }
    /* The OUT leg: this rule governs the transition back to rest. */
    transition:
      --cds-motion-rollover-hover var(--cds-motion-duration-fast-01)
        var(--cds-motion-easing-standard-productive);`;
    expect(readHoverLegs(text)).toEqual(LEGS);
  });

  it('names what is missing', () => {
    expect(() => readHoverLegs('a { b: c }')).toThrow(/no in leg/);
    expect(() =>
      readHoverLegs(
        '@mixin _rollover-hover-in { transition: --cds-motion-rollover-hover var(--cds-motion-duration-fast-02) var(--cds-motion-easing-standard-productive); }'
      )
    ).toThrow(/no out leg/);
  });

  it("never reads the next rule's legs when a rule loses its own", () => {
    const text = `@mixin _rollover-hover-in($x) {
      transition: inset var(--cds-motion-duration-fast-01) var(--cds-motion-easing-standard-productive);
    }
    /* The OUT leg */
    transition:
      --cds-motion-rollover-hover var(--cds-motion-duration-fast-01)
        var(--cds-motion-easing-standard-productive);`;
    expect(() => readHoverLegs(text)).toThrow(/no in leg/);
  });

  it("reads v12's own stylesheet", () => {
    const text = fs.readFileSync(
      path.join(ROOT, SOURCES.rolloverStyles),
      'utf8'
    );
    expect(readHoverLegs(text)).toEqual(LEGS);
  });
});

describe('what a state item owns through the seam', () => {
  it('reads the rollover family and the hover legs from attachRollover', () => {
    const hover = tokensOfStateItem(
      'hover',
      ['attachRollover'],
      REGISTRY,
      BY_NAME,
      LEGS
    );
    expect(hover.tokens).toEqual([
      'duration-fast-01',
      'duration-fast-02',
      'easing-standard-productive',
      'pattern-rollover-lightness',
      'pattern-rollover-rehover',
      'pattern-rollover-shape',
    ]);
    expect(hover.timing).toEqual({
      in: { token: 'duration-fast-02', ms: 120, easing: STANDARD },
      out: { token: 'duration-fast-01', ms: 80, easing: STANDARD },
    });
  });

  it('gives press the family but no legs', () => {
    const press = tokensOfStateItem(
      'press',
      ['attachRollover'],
      REGISTRY,
      BY_NAME,
      LEGS
    );
    expect(press.tokens).toContain('pattern-rollover-lightness');
    expect(press.tokens).not.toContain('duration-fast-02');
    expect(press.timing).toBeNull();
  });

  it('gives nothing to a row that does not import the rollover', () => {
    expect(
      tokensOfStateItem('hover', ['attachScroller'], REGISTRY, BY_NAME, LEGS)
    ).toEqual({ tokens: [], timing: null });
  });

  it('refuses a step the registry does not have', () => {
    expect(() =>
      tokensOfStateItem('hover', ['attachRollover'], REGISTRY, BY_NAME, {
        ...LEGS,
        in: { duration: 'fast-99', easing: 'standard-productive' },
      })
    ).toThrow(/fast-99/);
  });
});

describe('the v12 snapshot', () => {
  const motion = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'figma-sync/motion.code.json'), 'utf8')
  );
  /**
   * A snapshot row by id.
   * @param {string} id The row's id.
   * @returns {object} The row.
   */
  const row = (id) => motion.items.find((r) => r.id === id);

  it("lists the Button's rollover tokens, pinned to 120 ms in and 80 ms out", async () => {
    const hover = row('button').items.find((i) => i.item === 'hover');
    expect(hover.tokens).toEqual(
      expect.arrayContaining([
        'pattern-rollover-rehover',
        'duration-fast-02',
        'duration-fast-01',
        'easing-standard-productive',
      ])
    );
    expect(hover.tokens.some((t) => t.startsWith('pattern-hover-intent'))).toBe(
      false
    );
    expect(hover.timing).toEqual({
      in: { token: 'duration-fast-02', ms: 120, easing: STANDARD },
      out: { token: 'duration-fast-01', ms: 80, easing: STANDARD },
    });
    // The registry says the same, so the pin cannot drift from the tokens.
    const { tokens } = await import(
      pathToFileURL(path.join(ROOT, SOURCES.motionTokens)).href
    );
    expect(tokens['duration-fast-02'].value).toBe(120);
    expect(tokens['duration-fast-01'].value).toBe(80);
    expect(tokens['easing-standard-productive'].value).toEqual(STANDARD.bezier);
  });

  it('gives no row the tooltip delays through a state word', () => {
    for (const r of motion.items) {
      for (const i of r.items) {
        if (STATE_ITEMS.has(i.item)) {
          expect(
            i.tokens.filter((t) => t.startsWith('pattern-hover-intent')),
            `${r.id} ${i.item}`
          ).toEqual([]);
        }
      }
    }
  });

  it('gives a state item the rollover only when the row imports it', () => {
    for (const r of motion.items) {
      for (const i of r.items) {
        if (STATE_ITEMS.has(i.item)) {
          expect(i.tokens.length > 0, `${r.id} ${i.item}`).toBe(
            r.seam.includes('attachRollover')
          );
        }
      }
    }
  });
});

describe('the selection glide', () => {
  const motion = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'figma-sync/motion.code.json'), 'utf8')
  );
  /**
   * The glide item of a snapshot row.
   * @param {string} id The row's id.
   * @returns {object} The glide item.
   */
  const glideOfRow = (id) =>
    motion.items.find((r) => r.id === id).items.find((i) => i.item === 'glide');

  it('builds the steps from the registry', () => {
    const reg = {
      'pattern-selection-timing': {
        value: [
          { under: 16, token: 'fast-00' },
          { under: null, token: 'fast-01' },
        ],
      },
      'pattern-selection-lead-curve': { value: [0.05, 0.7, 0.1, 1] },
      'easing-standard-productive': { value: [0.4, 0, 0.2, 1] },
      'duration-fast-00': { value: 40 },
      'duration-fast-01': { value: 80 },
    };
    const { tokens, timing } = glideOf(reg);
    expect(timing.by).toBe('travel');
    expect(timing.steps).toEqual([
      { under: 16, token: 'duration-fast-00', ms: 40 },
      { under: null, token: 'duration-fast-01', ms: 80 },
    ]);
    expect(tokens).toContain('pattern-selection-timing');
    expect(() => glideOf({ ...reg, 'duration-fast-00': {} })).toThrow(
      /fast-00/
    );
    expect(() => glideOf({})).toThrow(/lacks/);
  });

  it('gives the toggle and the content switcher 40, 80, 120 and 160 ms by travel', () => {
    for (const id of GLIDE_ROWS) {
      const t = glideOfRow(id).timing;
      expect(
        t.steps.map((s) => [s.under, s.ms]),
        id
      ).toEqual([
        [16, 40],
        [64, 80],
        [128, 120],
        [null, 160],
      ]);
      expect(t.easing.token).toBe('easing-standard-productive');
    }
  });

  it('gives no other row a glide timing until its source is read', () => {
    for (const r of motion.items) {
      for (const i of r.items) {
        if (i.item === 'glide' && !GLIDE_ROWS.has(r.id)) {
          expect(i.timing, r.id).toBeUndefined();
        }
      }
    }
  });

  it("matches the engine's own table and its body easing", async () => {
    const core = await import(
      pathToFileURL(
        path.join(ROOT, 'node_modules/@carbon-labs/motion-core/index.js')
      ).href
    );
    const t = glideOfRow('toggle').timing;
    expect(
      core.SELECTION_TIMING.map((s) => [
        Number.isFinite(s.under) ? s.under : null,
        `duration-${s.token}`,
      ])
    ).toEqual(t.steps.map((s) => [s.under, s.token]));
    // The glide's body runs on the kit's ease and its leading edge on the
    // lead curve: the engine's own exports must equal the snapshot's.
    expect(core.SELECTION_MOTION.ease).toEqual(t.easing.bezier);
    expect(core.SELECTION_LEAD_CURVE).toEqual(t.leadCurve.bezier);
    for (const s of t.steps) {
      expect(core.motionTokens.duration[s.token.replace('duration-', '')]).toBe(
        s.ms
      );
    }
  });

  it('holds for the two rows only while they set no timing of their own', () => {
    // The premise of GLIDE_ROWS: neither component overrides the engine's
    // timing table or its ease. The snapshot is for default props.
    const root = path.join(ROOT, 'packages/react/src/v12/components');
    for (const file of [
      'Toggle/components/Toggle.tsx',
      'ContentSwitcher/components/ContentSwitcher.tsx',
    ]) {
      const src = fs.readFileSync(path.join(root, file), 'utf8');
      expect(src, file).not.toMatch(/\.configure\(\{[^}]*(timing|ease)/);
      expect(src, file).not.toMatch(
        /selectionDuration|SELECTION_TIMING|SELECTION_LIST_TIMING/
      );
    }
  });
});

describe('items whose name is also a plain word', () => {
  const snap = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'figma-sync/motion.code.json'), 'utf8')
  );
  /**
   * A snapshot row by id.
   * @param {string} id The row's id.
   * @returns {object} The row.
   */
  const row = (id) => snap.items.find((r) => r.id === id);
  /**
   * The tokens of one item in a snapshot row.
   * @param {string} id The row's id.
   * @param {string} item The item's name.
   * @returns {string[]} The item's tokens.
   */
  const tokensOf = (id, item) =>
    row(id).items.find((i) => i.item === item).tokens;

  it('owns the family only when the row imports an export of it', () => {
    expect(gateAllows('snap', 'popover', ['snapAnimations'])).toBe(true);
    expect(gateAllows('snap', 'slider', ['selectionDuration'])).toBe(false);
    expect(gateAllows('selection', 'tile', ['attachRollover'])).toBe(false);
    expect(gateAllows('selection', 'x', ['useSelectionEngine'])).toBe(true);
    // Not a gated word, and the skipped row.
    expect(gateAllows('fold', 'x', [])).toBe(true);
    expect(gateAllows('snap', 'x', ['useSnapSurface'])).toBe(true);
    expect(gateAllows('snap', 'toggletip', ['attachRollover'])).toBe(true);
    expect(GATE_SKIP.has('chat')).toBe(true);
    expect(gateAllows('selection', 'chat', [])).toBe(true);
  });

  it('has a gate that matches a real export of the motion contract', () => {
    // A rename in the contract would leave a gate that matches nothing.
    const { exports } = readContract(
      fs.readFileSync(path.join(ROOT, SOURCES.contract), 'utf8')
    );
    const names = new Set(snap.items.flatMap((r) => r.seam));
    for (const [item, gate] of Object.entries(FAMILY_GATES)) {
      expect(
        [...names].some((n) => gate.test(n)) ||
          exports.some((e) => gate.test(e.name)),
        item
      ).toBe(true);
    }
  });

  it('keeps the surface snap on the rows that run it and drops it elsewhere', () => {
    for (const id of ['dropdown', 'popover', 'notification', 'snap']) {
      expect(tokensOf(id, 'snap'), id).toContain('pattern-snap-surface');
    }
    // The slider's snap is a value snap, not the surface snap.
    expect(tokensOf('slider', 'snap')).toEqual([]);
    // These reach the surface snap through a component they render.
    for (const id of Object.keys(GATE_VIA_CHILD)) {
      expect(tokensOf(id, 'snap'), id).toContain('pattern-snap-surface');
    }
  });

  it("keeps the selection engine's family on the rows that run it", () => {
    expect(tokensOf('tile', 'selection')).toEqual([]);
    // A row in `GATE_SKIP` keeps the match by name alone.
    expect(tokensOf('chat', 'selection')).toContain('pattern-selection-timing');
  });
});
