/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// `actions` as compiled: at the row's end on a line they share, at the start
// edge on a line of their own. The free space of the shared line goes after a
// spacer before them, so nothing pushes them once they've wrapped.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile } from 'sass';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../../../../../..');

const css = compile(path.join(here, '../components/contextual-bar.scss'), {
  loadPaths: [path.join(repo, 'node_modules')],
  quietDeps: true,
  style: 'expanded',
}).css.replace(/\/\*[\s\S]*?\*\//g, '');

/** The declarations of the rules with exactly this selector. */
function rule(selector: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [, head, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (head.trim().replace(/\s+/g, ' ') !== selector) {
      continue;
    }
    for (const declaration of body.split(';')) {
      const [name, value] = declaration.split(':');
      if (value) {
        out[name.trim()] = value.trim();
      }
    }
  }
  return out;
}

describe('the bar’s actions on a line of their own', () => {
  it('start at the start edge, wrapped lines too', () => {
    const actions = rule('.cds-contextual-bar__actions');
    expect(actions['margin-inline-start']).toBeUndefined();
    expect(actions['justify-content']).toBeUndefined();
  });

  it('sit at the end of a shared line, past a spacer that leaves a growing child its space', () => {
    const spacer = rule('.cds-contextual-bar__row[data-actions]::after');
    // It doesn't grow: only what the bar's own children leave is its margin's.
    expect(spacer.flex).toBe('0 0 0');
    expect(spacer['margin-inline']).toBe('-1rem auto');
    // The spacer and its gap take no room, so the row wraps where it did.
    expect(rule('.cds-contextual-bar__row')['gap']).toMatch(/ 1rem$/);
    expect(rule('.cds-contextual-bar__actions').order).toBe('1');
  });
});
