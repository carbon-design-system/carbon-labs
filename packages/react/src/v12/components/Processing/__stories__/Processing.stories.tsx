/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React, { useRef, useState } from 'react';
import { Button } from '@carbon-labs/react-button';
import {
  Processing,
  type ProcessingExit,
  type ProcessingHandle,
  type ProcessingMode,
  type ProcessingShape,
  type ProcessingSize,
  type ProcessingVariant,
} from '../index';
import mdx from './Processing.mdx';

// Under reduced motion each mode is its still picture (the wave held at one
// moment), out hides the dots at once, the wiggle does nothing and converge
// shows the square at once: every pattern lands at once.
const PATTERNS = [
  'load-in',
  'pulse',
  'square-shape',
  'wave',
  'swing',
  'swing-clock',
  'spin',
  'square-s-fourth-dot',
  'converge',
  'wiggle',
  'out',
  'converge-exit',
  'shared-clock',
  'interruption',
];

export default {
  title: 'V12/Processing',
  component: Processing,
  tags: ['alpha'],
  parameters: {
    docs: {
      page: mdx,
    },
    v12: {
      motion: PATTERNS,
      reduced: Object.fromEntries(PATTERNS.map((p) => [p, 'at-once'])),
      states: ['loading', 'triangle', 'square', 'out'],
    },
  },
};

const MODES: ProcessingMode[] = ['loading', 'triangle', 'square', 'out'];
const SHAPES: ProcessingShape[] = ['circle', 'square'];

/** The marks a story shows: each size, neutral and hero. */
const SIZES: ProcessingSize[] = [32, 24, 20, 16];
const MARKS: { size: ProcessingSize; variant: ProcessingVariant }[] = [
  ...SIZES.map((size) => ({ size, variant: 'neutral' as const })),
  ...SIZES.map((size) => ({ size, variant: 'hero' as const })),
];

/** Every size, neutral and hero: each mode and shape a button, the wave and the exit toggles, and the handle's one-offs on every mark. */
function Working({
  initialMode = 'loading',
  initialShape = 'circle',
  initialWave = false,
  initialExit = 'shrink',
  sizes = SIZES,
}: {
  initialMode?: ProcessingMode;
  initialShape?: ProcessingShape;
  initialWave?: boolean;
  initialExit?: ProcessingExit;
  sizes?: ProcessingSize[];
}) {
  const [mode, setMode] = useState<ProcessingMode>(initialMode);
  const [shape, setShape] = useState<ProcessingShape>(initialShape);
  const [wave, setWave] = useState(initialWave);
  const [exit, setExit] = useState<ProcessingExit>(initialExit);
  const marks = useRef<(ProcessingHandle | null)[]>([]);
  const each = (fn: (m: ProcessingHandle) => unknown) => () =>
    marks.current.forEach((m) => m && fn(m));
  return (
    <div style={{ display: 'grid', gap: '1.5rem', justifyItems: 'start' }}>
      <div style={{ display: 'flex', gap: '2rem', alignItems: 'center' }}>
        {MARKS.map(({ size, variant }, k) =>
          sizes.includes(size) ? (
            <Processing
              key={k}
              ref={(h) => {
                marks.current[k] = h;
              }}
              mode={mode}
              shape={shape}
              wave={wave}
              exit={exit}
              size={size}
              variant={variant}
            />
          ) : null
        )}
      </div>
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        {MODES.map((m) => (
          <Button
            key={m}
            kind={m === mode ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setMode(m)}>
            {m}
          </Button>
        ))}
        {SHAPES.map((s) => (
          <Button
            key={s}
            kind={s === shape ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setShape(s)}>
            {`${s} shape`}
          </Button>
        ))}
        <Button
          kind={wave ? 'primary' : 'secondary'}
          size="sm"
          onClick={() => setWave(!wave)}>
          Wave
        </Button>
        <Button
          kind={exit === 'converge' ? 'primary' : 'secondary'}
          size="sm"
          onClick={() => setExit(exit === 'converge' ? 'shrink' : 'converge')}>
          Converge exit
        </Button>
        <Button
          frame="ghost"
          size="sm"
          onClick={each((m) => m.triggerConverge())}>
          Converge
        </Button>
        <Button
          frame="ghost"
          size="sm"
          onClick={each((m) => m.triggerWiggle())}>
          Wiggle
        </Button>
      </div>
    </div>
  );
}

/** The mark, neutral and hero, at 32, 24, 20 and 16px. */
export const Default = {
  render: () => <Working />,
};

/** The square shape: in every mode, each pulse opens into a square in place of a ring. */
export const SquareShape = {
  render: () => <Working initialShape="square" />,
};

/** The wave: one continuous loop in place of the pulse, in the line; a shape, the wiggle or converge holds it off. */
export const Wave = {
  render: () => <Working initialWave />,
};

/** Converge, from the square here: press Converge, in any mode. */
export const Converge = {
  render: () => <Working initialMode="square" />,
};

/** The converge exit: out sends every dot to the center, gone as it arrives. Press out, then any mode. */
export const ConvergeExit = {
  render: () => <Working initialExit="converge" />,
};

/** 20px, the small open mark, in every mode: press each, the wave, converge and the converge exit. */
export const Small = {
  render: () => <Working sizes={[20]} />,
};

/** The sizes: 32px the standard, 24px compact and 20px small in open rings, 16px the smallest fallback in solid dots. */
export const Sizes = {
  render: () => (
    <div style={{ display: 'flex', gap: '2rem', alignItems: 'center' }}>
      {SIZES.map((size) => (
        <Processing key={size} size={size} label={`Processing, ${size}px`} />
      ))}
    </div>
  ),
};
