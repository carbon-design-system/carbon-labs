/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A meter's labels on every card, as compiled.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { compile } from 'sass';
import { describe, expect, it } from 'vitest';
import { ThresholdMeter } from '../components/ThresholdMeter';

const here = path.dirname(fileURLToPath(import.meta.url));

const css = compile(path.join(here, '../components/status-card.scss'), {
  loadPaths: [path.resolve(here, '../../../../../../../node_modules')],
  quietDeps: true,
  style: 'expanded',
})
  .css.replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\s+/g, ' ')
  .replace(/"/g, '');

// Each label is placed by its own width against the track's, whatever its
// mark's place, and goes past the track only to a gap inside the card's edge.
describe('a meter’s labels', () => {
  const label = '.cds-status-card__meter-label';
  const track = '.cds-status-card__meter-track';

  it('keeps spacing-03 of the card’s side padding past the track', () => {
    expect(css).toContain(
      `${track} { --_gap: 0.5rem; --_pad: var(--cds-chart-pad-x);`
    );
    expect(css).toContain(
      `${label} { --_over: calc(100% - 100cqi); --_room: clamp(var(--_pad) - var(--_gap), var(--_over) / 2, var(--_pad)); --_past: var(--_pad);`
    );
  });

  it('has no padding to use where the plot runs to the edges', () => {
    expect(css).toContain(
      `.cds-status-card.cds-chart-card--bleed ${track} { --_pad: 0px; }`
    );
  });

  it('keeps the threshold’s centered until that takes it past an edge', () => {
    expect(css).toContain(
      `${label}--threshold { inset-block: auto 0; translate: clamp(var(--_at) * -100cqi - var(--_room), -50%, (1 - var(--_at)) * 100cqi + var(--_room) - 100%); }`
    );
  });

  // The step after the mark is for a label that would run past the card
  // (`--_out`); one that is only short of the gap (`--_short`) slides.
  it('slides the target’s toward its mark when only the gap is missing', () => {
    expect(css).toContain(
      `${label}--target { --_out: calc(100% + 0.375rem - var(--_at) * 100cqi - var(--_past)); --_short: calc(100% + 0.375rem - var(--_at) * 100cqi - var(--_room));`
    );
    expect(css).toContain(
      'max(clamp(0px, var(--_out) * 9999, 100% + 0.75rem), var(--_short))'
    );
  });

  it('puts the target’s after its mark where it would leave the card', () => {
    expect(css).toContain(
      `translate: min(max(clamp(0px, var(--_out) * 9999, 100% + 0.75rem), var(--_short)), (1 - var(--_at)) * 100cqi + var(--_room) + 0.375rem); }`
    );
  });

  it('gives each label its mark’s place on the track', () => {
    const markup = renderToStaticMarkup(
      createElement(ThresholdMeter, {
        name: 'Rollout',
        meter: {
          value: 60,
          target: { value: 25, label: 'Target 99.9%' },
          threshold: { value: 78, label: 'Alerting threshold' },
        },
      })
    );
    expect(markup).toMatch(/meter-label--target"[^>]*--_at:0\.25/);
    expect(markup).toMatch(/meter-label--threshold"[^>]*--_at:0\.78/);
  });
});
