/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/**
 * IconStillInPlace: an icon that turns still and back keeps its svg (a
 * selection's selected face); outside it, still is Carbon's art, a new svg.
 */
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ChevronDownToggle,
  Copy,
  IconStillInPlace,
  MotionIconProvider,
} from '../index';

afterEach(cleanup);

function Faces({ animated, inPlace }: { animated: boolean; inPlace: boolean }) {
  return (
    <IconStillInPlace.Provider value={inPlace}>
      <MotionIconProvider animated={animated}>
        <span data-testid="toggle">
          <ChevronDownToggle size={16} toggled={false} disableToggle />
        </span>
        <span data-testid="hover">
          <Copy size={16} />
        </span>
      </MotionIconProvider>
    </IconStillInPlace.Provider>
  );
}

const svgs = (c: HTMLElement) =>
  ['toggle', 'hover'].map(
    (id) => c.querySelector(`[data-testid="${id}"] svg`) as SVGSVGElement
  );

describe('IconStillInPlace', () => {
  it('keeps each icon’s svg as it turns animated and still again', () => {
    const { container, rerender } = render(<Faces animated={false} inPlace />);
    const still = svgs(container);
    rerender(<Faces animated inPlace />);
    expect(svgs(container)).toEqual(still);
    rerender(<Faces animated={false} inPlace />);
    expect(svgs(container)).toEqual(still);
  });

  it('draws the still icon from its geometry, as it draws when animated', () => {
    const { container, rerender } = render(<Faces animated inPlace />);
    const moving = svgs(container).map((s) => s.innerHTML);
    rerender(<Faces animated={false} inPlace />);
    expect(svgs(container).map((s) => s.innerHTML)).toEqual(moving);
  });

  it('outside it, a still toggle is Carbon’s art, a new svg', () => {
    const { container, rerender } = render(
      <Faces animated={false} inPlace={false} />
    );
    const [still] = svgs(container);
    rerender(<Faces animated inPlace={false} />);
    expect(svgs(container)[0]).not.toBe(still);
  });
});
