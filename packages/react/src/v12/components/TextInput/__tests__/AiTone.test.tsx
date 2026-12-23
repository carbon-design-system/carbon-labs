/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import '../../../vitest.dom';
import React from 'react';
import { fireEvent, render } from '@testing-library/react';
import { TextInput } from '../components/TextInput';
import type { FieldAiState } from '../components/aiFill';

const FILLED = 'north-region-sales';

function field(value: string, aiState?: FieldAiState) {
  return (
    <TextInput
      id="team"
      labelText="Team name"
      value={value}
      onChange={() => {}}
      aiState={aiState}
      onRevert={() => {}}
    />
  );
}

const tone = (c: HTMLElement) =>
  c.querySelector('.cds-text-input__field')!.hasAttribute('data-ai-tone');

describe('the AI tone', () => {
  it('follows the filled value: off once edited away, back when the value returns to it', () => {
    const { container, rerender } = render(field('north-team'));
    expect(tone(container)).toBe(false);
    rerender(field(FILLED, 'filled'));
    expect(tone(container)).toBe(true);
    rerender(field('north-region', 'edited'));
    expect(tone(container)).toBe(false);
    rerender(field(FILLED, 'edited'));
    expect(tone(container)).toBe(true);
    rerender(field('north-team'));
    expect(tone(container)).toBe(false);
  });

  it('turns off on typing in an uncontrolled field', () => {
    const { container } = render(
      <TextInput
        id="team"
        labelText="Team name"
        defaultValue={FILLED}
        aiState="filled"
      />
    );
    expect(tone(container)).toBe(true);
    const input = container.querySelector('input')!;
    fireEvent.input(input, { target: { value: `${FILLED}s` } });
    expect(tone(container)).toBe(false);
    fireEvent.input(input, { target: { value: FILLED } });
    expect(tone(container)).toBe(true);
  });
});
