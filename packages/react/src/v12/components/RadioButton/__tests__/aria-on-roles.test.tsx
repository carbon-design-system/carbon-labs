/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { setReducedMotion } from '../../../vitest.dom';
import { RadioButton, RadioMark } from '../index';

setReducedMotion(true);

/** Every element with an `aria-*` state or property and no role, implicit or explicit. */
function ariaWithoutRole(root: Element): string[] {
  const roleless = (el: Element) =>
    !el.hasAttribute('role') &&
    ['SPAN', 'DIV'].includes(el.tagName) &&
    // aria-hidden and the naming and describing attributes are global and fine anywhere.
    [...el.attributes].some(
      (a) =>
        a.name.startsWith('aria-') &&
        !['aria-hidden', 'aria-describedby', 'aria-live'].includes(a.name)
    );
  return [...root.querySelectorAll('*')]
    .filter(roleless)
    .map((el) => el.outerHTML.slice(0, el.outerHTML.indexOf('>') + 1));
}

describe('RadioButton’s ARIA sits on its radio', () => {
  it.each([
    ['disabled', { disabled: true }],
    ['read-only', { readOnly: true }],
  ])('%s: on the input, none on the circle', (_, props) => {
    const { container } = render(
      <RadioButton labelText="Small" value="s" name="size" {...props} />
    );
    expect(ariaWithoutRole(container)).toEqual([]);
    const input = container.querySelector('input')!;
    if ('disabled' in props) expect(input).toBeDisabled();
    else expect(input).toHaveAttribute('aria-readonly', 'true');
  });

  it('a disabled mark holding its radio: the state on the radio', () => {
    const { container } = render(
      <RadioMark checked={false} disabled>
        <input type="radio" className="cds-radio__input" disabled />
      </RadioMark>
    );
    expect(ariaWithoutRole(container)).toEqual([]);
    expect(container.querySelector('input')).toBeDisabled();
  });
});
