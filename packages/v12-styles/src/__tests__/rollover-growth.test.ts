/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A rollover does not grow on hover unless `--rollover-expand` asks it to, and
// with no growth a press pushes it 1px in. Read from the compiled mixin and the
// component styles.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compileString } from 'sass';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const styles = path.resolve(here, '../styles');
const packages = path.resolve(here, '../../..');
const nodeModules = path.resolve(packages, '../node_modules');
const components = path.join(packages, 'react/src/v12/components');

const importer = {
  findFileUrl(url: string) {
    return url === 'rollover'
      ? pathToFileURL(path.join(styles, '_rollover.scss'))
      : null;
  },
};

const css = compileString("@use 'rollover' as *; .x { @include rollover; }", {
  importers: [importer],
  loadPaths: [nodeModules],
  quietDeps: true,
  silenceDeprecations: ['if-function'],
}).css;

/** Every component and shared style source, not a build's copy. */
const sources = () => [
  ...fs
    .readdirSync(styles)
    .filter((f) => f.endsWith('.scss'))
    .map((f) => path.join(styles, f)),
  ...fs.readdirSync(components).flatMap((name) => {
    const dir = path.join(components, name, 'components');
    return fs.existsSync(dir)
      ? (fs.readdirSync(dir, { recursive: true }) as string[])
          .filter((f) => f.endsWith('.scss'))
          .map((f) => path.join(dir, f))
      : [];
  }),
];

describe('rollover hover growth', () => {
  it('is 0px by default, on hover and in the press that would reverse it', () => {
    const fallbacks = [
      ...css.matchAll(/var\(--rollover-expand, ([^)]*)\)/g),
    ].map((m) => m[1]);
    expect(fallbacks.length).toBeGreaterThan(0);
    expect(new Set(fallbacks)).toEqual(new Set(['0px']));
  });

  it('pushes a press 1px in while there is no growth to reverse', () => {
    // -1px * (1 - exclusive * sign(expand)): the whole inset at 0px of growth,
    // nothing (back to rest) once a growth is opted in.
    const flat = css
      .replace(/\s+/g, ' ')
      .replace(/\( /g, '(')
      .replace(/ \)/g, ')');
    expect(flat).toContain(
      '-1 * var(--rollover-press-inset, 1px) * (1 - var(--rollover-size-exclusive, 1) * sign(var(--rollover-expand, 0px)))'
    );
  });

  it('has no component style that falls back to a growth of its own', () => {
    const growing = sources().filter((f) =>
      /var\(\s*--rollover-expand\s*,(?!\s*(0(px)?\s*\)|#\{))/.test(
        fs.readFileSync(f, 'utf8')
      )
    );
    expect(growing).toEqual([]);
  });

  it('gives the Slider and the range handles no hover growth and a 1px press', () => {
    for (const file of [
      'Slider/components/slider.scss',
      'AreaChart/components/area-chart.scss',
    ]) {
      const source = fs.readFileSync(path.join(components, file), 'utf8');
      const values = (name: string) =>
        [...source.matchAll(new RegExp(`^\\s*${name}: ([^;]+);`, 'gm'))].map(
          (m) => m[1]
        );
      expect(values('--_grow'), file).toEqual(['0px']);
      expect(values('--_pressed'), file).toEqual(['1px']);
    }
  });
});
