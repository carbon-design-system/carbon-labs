/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

// A TableBatchAction with a danger `kind` is red on the bar, as v11's is.

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { render, screen } from '@testing-library/react';
import { compile } from 'sass';
import { beforeAll, describe, expect, it } from 'vitest';
import '../../../vitest.setup';
import { setReducedMotion } from '../../../vitest.dom';
import { TableBatchAction, TableBatchActions } from '../index';

setReducedMotion(true);

// jsdom has no canvas: the bar reads its colors through one, and goes without.
HTMLCanvasElement.prototype.getContext = (() =>
  null) as unknown as HTMLCanvasElement['getContext'];

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../../../../../..');

// Sass from source, not from a build.
const sources: Record<string, string> = {
  '@carbon-labs/v12-styles/scss': 'packages/v12-styles/src/styles',
  '@carbon-labs/v12-motion/scss': 'packages/v12-motion/src/styles',
};
let rules: CSSStyleRule[] = [];
beforeAll(() => {
  const { css } = compile(path.join(here, '../components/data-table.scss'), {
    importers: [
      {
        findFileUrl(url: string) {
          for (const [prefix, dir] of Object.entries(sources)) {
            if (url.startsWith(prefix)) {
              const rest = url.slice(prefix.length).replace(/^\//, '');
              return pathToFileURL(path.join(repo, dir, rest || 'index'));
            }
          }
          return null;
        },
      },
    ],
    loadPaths: [path.join(repo, 'node_modules')],
    quietDeps: true,
    silenceDeprecations: ['import'],
    style: 'expanded',
  });
  const sheet = document.createElement('style');
  sheet.textContent = css.replace(/@charset[^;]*;/g, '');
  document.head.append(sheet);
  // The colors at rest: the hover and press rules are left out.
  rules = Array.from(sheet.sheet!.cssRules).filter(
    (r): r is CSSStyleRule =>
      'selectorText' in r &&
      /__batch-action--danger/.test((r as CSSStyleRule).selectorText) &&
      !/:hover|data-rollover/.test((r as CSSStyleRule).selectorText)
  );
  // Read, then off the page: jsdom cannot style a render with all of it.
  sheet.remove();
}, 30000);

/** What the danger rules reaching `element` set `property` to. */
function set(element: Element, property: string) {
  let value = '';
  for (const rule of rules) {
    if (element.matches(rule.selectorText)) {
      value = rule.style.getPropertyValue(property) || value;
    }
  }
  return value;
}

/** The bar's button for an action with the given v11 Button props. */
function action(props: Record<string, unknown>) {
  render(
    <div>
      <TableBatchActions
        shouldShowBatchActions
        totalSelected={1}
        onCancel={() => {}}>
        <TableBatchAction className="mine" {...props}>
          Delete
        </TableBatchAction>
      </TableBatchActions>
    </div>
  );
  return screen.getByRole('button', { name: 'Delete' });
}

describe('TableBatchAction: a danger kind', () => {
  it.each(['danger', 'danger--primary'])('%s is filled red', (kind) => {
    const el = action({ kind });
    expect(el).toHaveClass('mine');
    expect(set(el, '--rollover-rest')).toContain('--cds-button-danger-primary');
    expect(set(el, '--rollover-hover')).toContain('--cds-button-danger-hover');
    expect(set(el, 'color')).toContain('--cds-text-on-color');
  });

  it.each(['danger--tertiary', 'danger--ghost'])(
    '%s has a red label and icon',
    (kind) => {
      const el = action({ kind });
      expect(set(el, '--rollover-tone')).toContain(
        '--cds-button-danger-secondary'
      );
      expect(set(el, 'color')).toContain('--rollover-tone');
    }
  );

  it.each([
    ['another kind', { kind: 'ghost' }],
    ['no kind', {}],
    ['disabled', { kind: 'danger', disabled: true }],
  ])('leaves %s as it is', (_, props) => {
    const el = action(props);
    expect(set(el, '--rollover-rest')).toBe('');
    expect(set(el, 'color')).toBe('');
  });
});
