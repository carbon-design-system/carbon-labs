/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The color a tooltip's key resolves to on a tooltip in a theme: a key that
// reads a property takes it from the compiled stylesheet, as the page would.

import { resolveChartSkin, type ChartTheme } from '../components/color';
import { compiled, rule } from './scss';

const sheet = compiled('Charts/components/plot/hover.scss');

/** The query the key properties sit in: none of them in forced colors. */
export const KEY_QUERY = '@media (forced-colors: none)';

/**
 * A key's color on the tooltip.
 *
 * @param color The key's fill or stroke, as written.
 * @param tip The tooltip's theme.
 * @returns `#rrggbb`: the property's value there, or the color itself.
 */
export function tipKey(color: string | null, tip: ChartTheme): string {
  const name = /^var\((--[\w-]+),/.exec(color ?? '')?.[1];
  if (!name) {
    return color ?? '';
  }
  const value = rule(sheet, `.cds-chart-hover__tip.cds--v12-${tip}`, KEY_QUERY)[
    name
  ];
  if (!value) {
    throw new Error(`the ${tip} tooltip sets no ${name}`);
  }
  // The quiet ink is the theme's own secondary text role.
  return value === 'var(--cds-text-secondary)'
    ? resolveChartSkin(tip).inkSoft
    : value;
}
