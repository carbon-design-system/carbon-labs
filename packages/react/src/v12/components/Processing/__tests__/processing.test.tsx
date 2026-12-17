/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { KitDefaults } from '@carbon-labs/react-kit-defaults';
import { Processing } from '../components/Processing';

/** The mark's root classes. */
const classes = (html: string) =>
  /class="(cds-processing[^"]*)"/.exec(html)?.[1]?.split(' ') ?? [];

describe('Processing variant', () => {
  it('is neutral by default: the host’s color', () => {
    expect(classes(renderToStaticMarkup(<Processing />))).not.toContain(
      'cds-processing--hero'
    );
  });

  it('takes hero, the kit’s brand, at both sizes', () => {
    expect(
      classes(renderToStaticMarkup(<Processing variant="hero" />))
    ).toContain('cds-processing--hero');
    const small = classes(
      renderToStaticMarkup(<Processing variant="hero" size={16} />)
    );
    expect(small).toContain('cds-processing--hero');
    expect(small).toContain('cds-processing--solid');
  });

  it('follows KitDefaults variant when none is given, as every loader, and its own over it', () => {
    expect(
      classes(
        renderToStaticMarkup(
          <KitDefaults variant="hero">
            <Processing />
          </KitDefaults>
        )
      )
    ).toContain('cds-processing--hero');
    expect(
      classes(
        renderToStaticMarkup(
          <KitDefaults variant="hero">
            <Processing variant="neutral" />
          </KitDefaults>
        )
      )
    ).not.toContain('cds-processing--hero');
    // Not a loader's treatment: ignored.
    expect(
      classes(
        renderToStaticMarkup(
          <KitDefaults variant="inverse">
            <Processing />
          </KitDefaults>
        )
      )
    ).not.toContain('cds-processing--hero');
  });
});

describe('Processing size', () => {
  it('draws 24 and 20px in open rings, as 32px, and only 16px solid', () => {
    const at = (size: 16 | 20 | 24 | 32) =>
      renderToStaticMarkup(<Processing size={size} />);
    expect(classes(at(24))).not.toContain('cds-processing--solid');
    expect(at(24)).toContain('--cds-processing-size:24px');
    expect(classes(at(20))).not.toContain('cds-processing--solid');
    expect(at(20)).toContain('--cds-processing-size:20px');
    // 24px centers in its box; 20px moves half a pixel inline, never up or down, so it still
    // centers in its row.
    expect(at(20)).toContain('transform="translate(0.8 0)"');
    expect(at(24)).not.toContain('transform="translate(');
    expect(classes(at(32))).not.toContain('cds-processing--solid');
    expect(classes(at(16))).toContain('cds-processing--solid');
  });

  it('draws each dot as its wave group of rings and its tile', () => {
    const html = renderToStaticMarkup(<Processing wave />);
    expect(html.match(/cds-processing__wave/g)).toHaveLength(4);
    expect(html.match(/cds-processing__tile/g)).toHaveLength(4);
    expect(html).toMatch(
      /class="cds-processing__dot"><g class="cds-processing__wave"><rect class="cds-processing__ring"/
    );
  });
});
