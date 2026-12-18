/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import '../../../vitest.dom';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import React from 'react';
import { fireEvent, render } from '@testing-library/react';
import { compileString } from 'sass';
import { TextArea } from '../components/TextArea';

/** A 300 × 100 text area at the page's origin, its resize zone 16px (4px in, 12px). */
function area(props: Partial<React.ComponentProps<typeof TextArea>> = {}) {
  const { container } = render(
    <TextArea id="note" labelText="Note" {...props} />
  );
  const field = container.querySelector<HTMLElement>('.cds-text-area__field')!;
  const textarea = container.querySelector('textarea')!;
  field.style.setProperty('--ta-resize-inset', '4px');
  field.style.setProperty('--ta-resize-size', '12px');
  textarea.style.resize = props.cols ? 'none' : 'vertical';
  textarea.getBoundingClientRect = () =>
    ({
      left: 0,
      top: 0,
      right: 300,
      bottom: 100,
      width: 300,
      height: 100,
    }) as DOMRect;
  return { field };
}

const at = (x: number, y: number) => ({ clientX: x, clientY: y, button: 0 });

describe('TextArea resize grip', () => {
  it('takes its hover look over the resize corner, and its rest look away from it', () => {
    const { field } = area();
    expect(field).not.toHaveAttribute('data-grip');
    fireEvent.pointerMove(field, at(290, 90));
    expect(field).toHaveAttribute('data-grip');
    fireEvent.pointerMove(field, at(200, 90));
    expect(field).not.toHaveAttribute('data-grip');
    fireEvent.pointerMove(field, at(290, 90));
    fireEvent.pointerLeave(field);
    expect(field).not.toHaveAttribute('data-grip');
  });

  it('takes the press look while dragging, until the pointer is released', () => {
    const { field } = area();
    fireEvent.pointerMove(field, at(295, 95));
    expect(field).toHaveAttribute('data-grip', 'hover');
    fireEvent.pointerDown(field, at(295, 95));
    expect(field).toHaveAttribute('data-grip', 'press');
    fireEvent.pointerLeave(field);
    fireEvent.pointerMove(field, at(100, 50));
    expect(field).toHaveAttribute('data-grip');
    fireEvent.pointerUp(document, at(100, 160));
    expect(field).not.toHaveAttribute('data-grip');
  });

  it('has no hover when it cannot be resized', () => {
    const { field } = area({ cols: 30 });
    fireEvent.pointerMove(field, at(290, 90));
    expect(field).not.toHaveAttribute('data-grip');
  });

  it('draws two aria-hidden strokes in an inline SVG', () => {
    const { container } = render(<TextArea id="note" labelText="Note" />);
    const svg = container.querySelector('svg.cds-text-area__grip')!;
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg.querySelectorAll('path')).toHaveLength(2);
    expect(svg.querySelector('.cds-text-area__grip-stroke--long')).toBeTruthy();
    expect(
      svg.querySelector('.cds-text-area__grip-stroke--short')
    ).toBeTruthy();
  });
});

/* The grip's geometry, as compiled: the stylesheet's own rules, with their
   custom properties and calc() evaluated, give each stroke's endpoints in px
   from the field's outer corner. The specified centerlines (round caps, in px
   from the right edge and up from the bottom edge):
     rest   long (3, 12.79) to (12.79, 3), short (3, 8.415) to (8.415, 3)
     hover  long (3, 16.25) to (16.25, 3), short (3, 10.5) to (10.5, 3)
   and the same while pressed (the press changes only its color and the clock). */
const here = path.dirname(fileURLToPath(import.meta.url));
const sheet = path.resolve(here, '../components/text-area.scss');
const nodeModules = path.resolve(here, '../../../../../../../node_modules');
const css = compileString(fs.readFileSync(sheet, 'utf8'), {
  loadPaths: [nodeModules],
  url: pathToFileURL(sheet),
  silenceDeprecations: ['if-function'],
})
  .css.replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/@charset[^;]*;/, '');

const rules = [...css.matchAll(/([^{}@]+)\{([^{}]*)\}/g)].map((m) => ({
  selectors: m[1]!.split(',').map((x) => x.trim().replace(/\s+/g, ' ')),
  body: m[2]!,
}));

/** A declaration of the last rule listing `selector` that sets `prop`. */
function decl(selector: string, prop: string): string {
  const esc = prop.replace(/-/g, '\\-');
  for (const r of [...rules].reverse()) {
    if (r.selectors.includes(selector)) {
      const d = new RegExp(`(?:^|;)\\s*${esc}:\\s*([^;]+)`).exec(r.body);
      if (d) {
        return d[1]!.trim();
      }
    }
  }
  throw new Error(`${selector} has no ${prop}`);
}

const ROOT = '.cds-text-area';
const FIELD = '.cds-text-area .cds-text-area__field';
const GRIP = '.cds-text-area .cds-text-area__grip';
const STROKE = '.cds-text-area .cds-text-area__grip-stroke';
const SUB = {
  grip: '.cds-text-area__grip',
  stroke: '.cds-text-area__grip-stroke',
};
const HOVER = '.cds-text-area .cds-text-area__field[data-grip]';
const PRESS = '.cds-text-area .cds-text-area__field[data-grip=press]';

/** Evaluates `+ - * /`, parentheses, numbers, `max(a, b)` and `calc()` (px dropped). */
function arithmetic(src: string): number {
  const tokens = src.match(/max|\d*\.?\d+|[-+*/(),]/g) ?? [];
  let i = 0;
  const peek = () => tokens[i];
  const next = () => tokens[i++];
  function primary(): number {
    const t = next();
    if (t === '(') {
      const v = sum();
      next();
      return v;
    }
    if (t === 'max') {
      next();
      const a = sum();
      next();
      const b = sum();
      next();
      return Math.max(a, b);
    }
    if (t === '-') {
      return -primary();
    }
    return Number(t);
  }
  function product(): number {
    let v = primary();
    while (peek() === '*' || peek() === '/') {
      const op = next();
      const r = primary();
      v = op === '*' ? v * r : v / r;
    }
    return v;
  }
  function sum(): number {
    let v = product();
    while (peek() === '+' || peek() === '-') {
      const op = next();
      const r = product();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }
  return sum();
}

/** A value of px lengths, `calc()`, `max()`, `var()` and numbers, in px. */
function num(value: string, vars: Record<string, string>): number {
  let v = value;
  for (let n = 0; n < 12 && /var\(/.test(v); n++) {
    v = v.replace(
      /var\((--[\w-]+)(?:,\s*([^()]*(?:\([^()]*\))?[^()]*))?\)/g,
      (_, name: string, fallback?: string) => {
        const got = vars[name] ?? fallback;
        if (got === undefined) {
          throw new Error(`${name} is not set`);
        }
        return `(${got})`;
      }
    );
  }
  return arithmetic(v.replace(/px/g, '').replace(/calc\(/g, '('));
}

type Pt = [number, number];
interface Stroke {
  /** The stroke's two ends, in px from the corner as (in from the side, up from the bottom). */
  a: Pt;
  b: Pt;
  width: number;
}

/** A stroke's centerline for a state, from the compiled rules. */
function stroke(
  kind: 'long' | 'short',
  state: 'rest' | 'hover' | 'press',
  extra: Record<string, string> = {}
): Stroke {
  const rest = `${STROKE}--${kind}`;
  const hover = `${HOVER} ${SUB.stroke}--${kind}`;
  const vars: Record<string, string> = {
    '--ta-grip-edge': decl(ROOT, '--ta-grip-edge'),
    '--ta-grip-curve': decl(ROOT, '--ta-grip-curve'),
    '--ta-grip-shift': decl(ROOT, '--ta-grip-shift'),
    '--ta-grip-stroke': decl(ROOT, '--ta-grip-stroke'),
    '--tf-radius': '8px',
    // the press sets no end of its own: it keeps the hover's
    '--ta-grip-end': decl(state === 'rest' ? rest : hover, '--ta-grip-end'),
    ...extra,
  };
  vars['--ta-grip-len'] = decl(STROKE, '--ta-grip-len');
  const len = num(decl(STROKE, 'stroke-dasharray').split(' 99px')[0]!, vars);
  const t = /translate\((.*)\)$/.exec(decl(STROKE, 'transform'))![1]!;
  // split the two arguments at the top-level comma
  let depth = 0;
  let cut = -1;
  for (let k = 0; k < t.length; k++) {
    depth += t[k] === '(' ? 1 : t[k] === ')' ? -1 : 0;
    if (t[k] === ',' && depth === 0) {
      cut = k;
    }
  }
  const x = num(t.slice(0, cut), vars);
  const y = num(t.slice(cut + 1), vars);
  const k = len / Math.SQRT2;
  // the path runs up and to the side from its start (screen +1, -1)
  return {
    a: [-x, -y],
    b: [-x - k, -y + k],
    width: num(vars['--ta-grip-stroke']!, vars),
  };
}

const close = (p: Pt, q: Pt) => {
  expect(p[0]).toBeCloseTo(q[0], 2);
  expect(p[1]).toBeCloseTo(q[1], 2);
};

describe('TextArea resize grip geometry', () => {
  it('draws the rest centerlines: long 3 to 12.79, short 3 to 8.415', () => {
    const long = stroke('long', 'rest');
    close(long.a, [12.79, 3]);
    close(long.b, [3, 12.79]);
    const short = stroke('short', 'rest');
    close(short.a, [8.415, 3]);
    close(short.b, [3, 8.415]);
  });

  it('draws the hover centerlines: long 3 to 16.25, short 3 to 10.5', () => {
    const long = stroke('long', 'hover');
    close(long.a, [16.25, 3]);
    close(long.b, [3, 16.25]);
    const short = stroke('short', 'hover');
    close(short.a, [10.5, 3]);
    close(short.b, [3, 10.5]);
  });

  it('keeps the hover centerlines while pressed, changing only the color and the clock', () => {
    expect(() =>
      decl(`${PRESS} ${SUB.stroke}--long`, '--ta-grip-end')
    ).toThrow();
    expect(() =>
      decl(`${PRESS} ${SUB.stroke}--short`, '--ta-grip-end')
    ).toThrow();
    close(stroke('long', 'press').a, [16.25, 3]);
    close(stroke('short', 'press').b, [3, 10.5]);
    expect(decl(`${PRESS} ${SUB.grip}`, 'transition')).toBe('none');
    expect(decl(`${PRESS} ${SUB.grip}`, 'stroke')).toMatch(/color-mix/);
  });

  it('ends every stroke 3px in from the outer edge, at rest and hovered', () => {
    expect(decl(ROOT, '--ta-grip-edge')).toBe('3px');
    for (const kind of ['long', 'short'] as const) {
      for (const state of ['rest', 'hover'] as const) {
        const s = stroke(kind, state);
        expect(s.a[1]).toBeCloseTo(3, 2);
        expect(s.b[0]).toBeCloseTo(3, 2);
      }
    }
  });

  it('is 1px wide with round caps, the width one custom property', () => {
    expect(decl(ROOT, '--ta-grip-stroke')).toBe('1px');
    expect(decl(GRIP, 'stroke-width')).toBe('var(--ta-grip-stroke)');
    expect(decl(GRIP, 'stroke-linecap')).toBe('round');
    expect(stroke('long', 'rest').width).toBe(1);
    expect(stroke('long', 'rest', { '--ta-grip-stroke': '2px' }).width).toBe(2);
  });

  it('keeps the strokes within a pixel of the textarea’s 16px resize corner', () => {
    expect(decl(ROOT, '--ta-resize-inset')).toBe('4px');
    expect(decl(ROOT, '--ta-resize-size')).toBe('12px');
    const reach = stroke('long', 'hover').a[0] + 0.5;
    expect(Math.abs(reach - 16)).toBeLessThanOrEqual(1);
  });

  it('moves both strokes in along the diagonal on a rounder corner, not their lengths', () => {
    const base = stroke('long', 'hover');
    const round = stroke('long', 'hover', { '--tf-radius': '24px' });
    const shift = (24 - 8) * 0.2929;
    expect(round.a[0] - base.a[0]).toBeCloseTo(shift, 2);
    expect(round.a[1] - base.a[1]).toBeCloseTo(shift, 2);
    const length = (s: Stroke) => Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
    expect(length(round)).toBeCloseTo(length(base), 2);
  });

  it('mirrors for right to left, and has no grip with cols, disabled or read-only', () => {
    expect(decl(`${FIELD}:dir(rtl)`, '--ta-dir')).toBe('-1');
    expect(decl(ROOT, '--ta-dir')).toBe('1');
    expect(decl(GRIP, 'scale')).toBe('var(--ta-dir) 1');
    const hidden = rules.find((r) =>
      r.selectors.includes('.cds-text-area--cols .cds-text-area__grip')
    )!;
    expect(hidden.body).toMatch(/display:\s*none/);
    expect(hidden.selectors).toContain(
      '.cds-text-area.cds-text-input--disabled .cds-text-area__grip'
    );
    expect(hidden.selectors).toContain(
      '.cds-text-area.cds-text-input--readonly .cds-text-area__grip'
    );
  });

  it('moves on the shared motion tokens: fast-02 in, fast-01 out, the press and reduced motion at once', () => {
    const ease = 'var(--cds-motion-easing-standard-productive)';
    expect(decl(STROKE, 'transition')).toBe(
      `--ta-grip-end var(--cds-motion-duration-fast-01) ${ease}`
    );
    expect(decl(`${HOVER} ${SUB.stroke}`, 'transition')).toBe(
      `--ta-grip-end var(--cds-motion-duration-fast-02) ${ease}`
    );
    expect(decl(`${PRESS} ${SUB.stroke}`, 'transition')).toBe('none');
    expect(decl(`${FIELD}[data-reduced] ${SUB.stroke}`, 'transition')).toBe(
      'none'
    );
    // no duration of its own anywhere in the sheet
    expect(css).not.toMatch(/transition:[^;]*\b\d+(\.\d+)?m?s\b/);
  });
});
