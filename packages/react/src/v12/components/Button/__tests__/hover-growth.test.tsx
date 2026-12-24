/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

// These controls do not grow on hover by default; growth is an opt-in through
// `--rollover-expand`. Read from the stylesheets, compiled from source (the
// painted size is the browser's to measure).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { compileString } from 'sass';
import { describe, expect, it } from 'vitest';
import { Button } from '../components/Button';

const here = path.dirname(fileURLToPath(import.meta.url));
const components = path.resolve(here, '../..');
const packages = path.resolve(components, '../../../..');
const nodeModules = path.resolve(packages, '../node_modules');

const sources: Record<string, string> = {
  '@carbon-labs/v12-styles/scss': path.join(packages, 'v12-styles/src/styles'),
  '@carbon-labs/v12-motion/scss': path.join(packages, 'v12-motion/src/styles'),
};
const importer = {
  findFileUrl(url: string) {
    for (const [prefix, dir] of Object.entries(sources)) {
      if (url.startsWith(prefix)) {
        return pathToFileURL(path.join(dir, url.slice(prefix.length + 1)));
      }
    }
    return null;
  },
};

const compile = (file: string) =>
  compileString(fs.readFileSync(path.join(components, file), 'utf8'), {
    importers: [importer],
    loadPaths: [nodeModules],
    url: pathToFileURL(path.join(components, file)),
    silenceDeprecations: ['if-function'],
  })
    .css.replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\( /g, '(')
    .replace(/ \)/g, ')');

const button = compile('Button/components/button.scss');
const dataTable = compile('DataTable/components/data-table.scss');
const tabs = compile('Tabs/components/tabs.scss');
const appShell = compile('AppShell/components/app-shell.scss');

/** The declarations of the rule whose selector is exactly `selector`. */
const declarations = (css: string, selector: string) => {
  const start = css.indexOf(`${selector} {`);
  return start < 0
    ? null
    : css.slice(start, css.indexOf('}', start)).replace(/^[^{]*\{/, '');
};

const Icon = (p: { className?: string }) => <svg className={p.className} />;

describe('hover growth', () => {
  it('is off by default on Button and on icon-only Button, at no specificity', () => {
    const rule = declarations(
      button,
      ':where(.cds-btn, .cds-icon-btn.cds-btn--icon-only)'
    );
    expect(rule).toMatch(/--rollover-expand: 0px/);
  });

  it('is not set again on .cds-btn, so an opt-in on the button wins', () => {
    expect(declarations(button, '.cds-btn')).not.toMatch(/--rollover-expand/);
    expect(button).not.toMatch(/--rollover-expand: [1-9]/);
  });

  it('keeps the exclusive mode, so an opted-in growth is returned on press', () => {
    expect(declarations(button, '.cds-btn')).toMatch(
      /--rollover-size-exclusive: 1/
    );
  });

  it('tags icon-only Button with the class the default selects', () => {
    const markup = renderToStaticMarkup(
      <Button hasIconOnly renderIcon={Icon} iconDescription="Add" />
    );
    expect(markup).toMatch(
      /class="[^"]*\bcds-icon-btn\b[^"]*\bcds-btn--icon-only\b/
    );
  });

  it('is off by default on the row expand button, the tabs scroll buttons and the app header home link, at no specificity', () => {
    const controls = [
      [dataTable, 'cds-table-expand__button'],
      [tabs, 'tabs__scroll'],
      [appShell, 'cds-app-header__home'],
    ];
    for (const [css, name] of controls) {
      expect(declarations(css, `:where(.${name})`), name).toMatch(
        /--rollover-expand: 0px/
      );
      // The element's own rule exists and does not set it again.
      expect(declarations(css, `.${name}`), name).not.toBeNull();
      expect(declarations(css, `.${name}`), name).not.toMatch(
        /--rollover-expand/
      );
    }
  });
});
