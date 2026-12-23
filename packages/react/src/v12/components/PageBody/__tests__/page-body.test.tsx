/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

// @vitest-environment jsdom

import { createRef } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { KitDefaults } from '@carbon-labs/react-kit-defaults';
import { PageBody } from '../index';

afterEach(cleanup);

const body = () => screen.getByTestId('body');

describe('PageBody', () => {
  it('is a div with its class, its children and no other attributes by default', () => {
    render(
      <PageBody data-testid="body" className="mine">
        <p>One</p>
      </PageBody>
    );
    expect(body().tagName).toBe('DIV');
    expect(body().className).toBe('cds-page-body mine');
    expect(body().textContent).toBe('One');
    for (const name of ['data-inset', 'data-gap', 'data-density']) {
      expect(body().hasAttribute(name)).toBe(false);
    }
  });

  it('forwards its ref', () => {
    const ref = createRef<HTMLDivElement>();
    render(<PageBody ref={ref} data-testid="body" />);
    expect(ref.current).toBe(body());
  });

  it('says flush and its gap when given them', () => {
    render(<PageBody data-testid="body" inset="flush" gap="spacious" />);
    expect(body().getAttribute('data-inset')).toBe('flush');
    expect(body().getAttribute('data-gap')).toBe('spacious');
  });

  it('takes the provider’s density, except the default one', () => {
    const { rerender } = render(
      <KitDefaults density="compact">
        <PageBody data-testid="body" />
      </KitDefaults>
    );
    expect(body().getAttribute('data-density')).toBe('compact');
    rerender(
      <KitDefaults density="default">
        <PageBody data-testid="body" />
      </KitDefaults>
    );
    expect(body().hasAttribute('data-density')).toBe(false);
  });
});
