/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Button } from '@carbon-labs/react-button';
import { KitDefaults } from '@carbon-labs/react-kit-defaults';
import { PageHeader } from '../components/PageHeader';

/** The header's class list. */
function classes(el: ReactElement): string[] {
  const m = renderToStaticMarkup(el).match(/<header\sclass="([^"]*)"/);
  return m ? m[1]!.split(/\s+/) : [];
}
const rounded = (el: ReactElement) =>
  classes(el).includes('cds-page-header--rounded');

describe('PageHeader corners', () => {
  it('is square by default (v11)', () => {
    expect(rounded(<PageHeader title="Atlas" />)).toBe(false);
  });

  it('rounds when asked', () => {
    expect(rounded(<PageHeader title="Atlas" corners="rounded" />)).toBe(true);
    expect(rounded(<PageHeader title="Atlas" corners="square" />)).toBe(false);
  });

  it("takes the provider's container corners when it isn't given; a controls' full leaves it square", () => {
    expect(
      rounded(
        <KitDefaults corners="rounded">
          <PageHeader title="Atlas" />
        </KitDefaults>
      )
    ).toBe(true);
    expect(
      rounded(
        <KitDefaults corners="full">
          <PageHeader title="Atlas" />
        </KitDefaults>
      )
    ).toBe(false);
    expect(
      rounded(
        <KitDefaults corners="square">
          <PageHeader title="Atlas" />
        </KitDefaults>
      )
    ).toBe(false);
  });

  it("its own prop wins over the provider's", () => {
    expect(
      rounded(
        <KitDefaults corners="rounded">
          <PageHeader title="Atlas" corners="square" />
        </KitDefaults>
      )
    ).toBe(false);
  });
});

/** The live page actions' markup (the grid's, not the sizer's copy). */
function actions(el: ReactElement): string {
  const html = renderToStaticMarkup(el);
  const at = html.indexOf('cds-page-header__actions');
  return html.slice(at, html.indexOf('cds-page-header__sizer'));
}
const ACTIONS = [{ key: 'deploy', label: 'Deploy' }];

describe('PageHeader buttons: one size down from the density', () => {
  it('are sm at the default density, its own default', () => {
    expect(
      actions(<PageHeader title="Atlas" pageActions={ACTIONS} />)
    ).toContain('cds-btn--sm');
    expect(
      actions(
        <KitDefaults density="compact">
          <PageHeader title="Atlas" pageActions={ACTIONS} />
        </KitDefaults>
      )
    ).toContain('cds-btn--sm');
  });

  it('are md in a spacious region', () => {
    expect(
      actions(
        <KitDefaults density="spacious">
          <PageHeader title="Atlas" pageActions={ACTIONS} />
        </KitDefaults>
      )
    ).toContain('cds-btn--md');
  });

  it('reach page actions given as a node', () => {
    expect(
      actions(<PageHeader title="Atlas" pageActions={<Button>Mine</Button>} />)
    ).toContain('cds-btn--sm');
  });
});

describe('PageHeader toolbar', () => {
  const TOOLS = <Button>Filter</Button>;

  it('is in the actions region, before the page actions', () => {
    const html = actions(
      <PageHeader title="Atlas" toolbar={TOOLS} pageActions={ACTIONS} />
    );
    expect(html).toContain('cds-page-header__toolbar');
    expect(html.indexOf('Filter')).toBeGreaterThan(-1);
    expect(html.indexOf('Filter')).toBeLessThan(html.indexOf('Deploy'));
  });

  it('makes the region by itself', () => {
    expect(actions(<PageHeader title="Atlas" toolbar={TOOLS} />)).toContain(
      'Filter'
    );
  });

  it('adds nothing without one', () => {
    const plain = renderToStaticMarkup(
      <PageHeader title="Atlas" pageActions={ACTIONS} />
    );
    expect(plain).not.toContain('cds-page-header__toolbar');
    expect(renderToStaticMarkup(<PageHeader title="Atlas" />)).not.toContain(
      'cds-page-header__actions'
    );
  });

  it('gives its controls 32px by default and 24px at xs, whatever the density', () => {
    expect(actions(<PageHeader title="Atlas" toolbar={TOOLS} />)).toContain(
      'cds-btn--sm'
    );
    expect(
      actions(<PageHeader title="Atlas" toolbar={TOOLS} toolbarSize="xs" />)
    ).toContain('cds-btn--xs');
    expect(
      actions(
        <KitDefaults density="spacious">
          <PageHeader title="Atlas" toolbar={TOOLS} />
        </KitDefaults>
      )
    ).toContain('cds-btn--sm');
  });

  it('leaves a control its own size, and a provider inside it its density', () => {
    expect(
      actions(
        <PageHeader
          title="Atlas"
          toolbarSize="xs"
          toolbar={<Button size="md">Filter</Button>}
        />
      )
    ).toContain('cds-btn--md');
    expect(
      actions(
        <PageHeader
          title="Atlas"
          toolbarSize="xs"
          toolbar={<KitDefaults density="spacious">{TOOLS}</KitDefaults>}
        />
      )
    ).toContain('cds-btn--lg');
  });

  it('leaves the page actions at the header’s own size', () => {
    const html = actions(
      <PageHeader
        title="Atlas"
        toolbarSize="xs"
        toolbar={TOOLS}
        pageActions={<Button>Mine</Button>}
      />
    );
    expect(html).toContain('cds-btn--xs');
    expect(html).toContain('cds-btn--sm');
  });
});

describe('PageHeader frame', () => {
  it('is flush by default; ghost when asked', () => {
    expect(classes(<PageHeader title="Atlas" />)).not.toContain(
      'cds-page-header--ghost'
    );
    expect(renderToStaticMarkup(<PageHeader title="Atlas" />)).toContain(
      'data-frame="flush"'
    );
    expect(classes(<PageHeader title="Atlas" frame="ghost" />)).toContain(
      'cds-page-header--ghost'
    );
  });
});

describe('PageHeader element', () => {
  it('takes no name: a header inside main has no role to name', () => {
    const markup = renderToStaticMarkup(<PageHeader title="Atlas" />);
    const header = /^<header\b[^>]*>/.exec(markup)?.[0] ?? '';
    expect(header).not.toBe('');
    expect(header).not.toContain('aria-labelledby');
    expect(markup).toMatch(/<h1 id="page-header-title-[^"]*"/);
  });
});

describe('PageHeader with a toolbar: its layout’s markup', () => {
  const TOOLS = <Button>Filter</Button>;

  it('says so in its class, and only then', () => {
    expect(classes(<PageHeader title="Atlas" toolbar={TOOLS} />)).toContain(
      'cds-page-header--with-toolbar'
    );
    expect(
      classes(<PageHeader title="Atlas" pageActions={ACTIONS} />)
    ).not.toContain('cds-page-header--with-toolbar');
  });

  it('measures the title’s own width, beside described actions', () => {
    const size = 'data-ph-size="title"';
    expect(
      renderToStaticMarkup(
        <PageHeader title="Atlas" toolbar={TOOLS} pageActions={ACTIONS} />
      )
    ).toContain(size);
    for (const header of [
      <PageHeader key="tools" title="Atlas" toolbar={TOOLS} />,
      <PageHeader key="actions" title="Atlas" pageActions={ACTIONS} />,
    ]) {
      expect(renderToStaticMarkup(header)).not.toContain(size);
    }
  });
});
