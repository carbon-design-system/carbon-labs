/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The plot's colors. A canvas takes sRGB strings and can't read a custom
// property, so the plot resolves the card's roles once, against the theme
// zone it sits in, and again whenever a theme changes round it.

import { useLayoutEffect, useState, type RefObject } from 'react';
import { KIT_THEME, themeZoneAt } from '@carbon-labs/react-theme-zone';
import { onThemeChange } from '@carbon-labs/react-util';
import { resolveChartSkin, type ChartSkin, type ChartTheme } from '../color';

/** The plot's theme and every role in it, as sRGB. */
export interface PlotSkin {
  theme: ChartTheme;
  skin: ChartSkin;
}

/**
 * The skin at an element: the theme of the nearest zone (light when none
 * names one), each role read from the element's own computed style.
 *
 * @param el The plot's element.
 * @returns The skin.
 */
export function readPlotSkin(el: HTMLElement): PlotSkin {
  const zone = themeZoneAt(el);
  const theme: ChartTheme = zone ? KIT_THEME[zone] : 'light';
  const style = getComputedStyle(el);
  return {
    theme,
    skin: resolveChartSkin(theme, (property) =>
      style.getPropertyValue(property)
    ),
  };
}

/**
 * Whether two skins draw alike.
 *
 * @param a One skin.
 * @param b The other.
 * @returns True when every role matches.
 */
const sameSkin = (a: PlotSkin | null, b: PlotSkin): boolean =>
  !!a &&
  a.theme === b.theme &&
  (Object.keys(b.skin) as (keyof ChartSkin)[]).every(
    (field) => a.skin[field] === b.skin[field]
  );

/**
 * The live skin at a plot's element: read before the first paint, and again
 * when a theme changes round it. Null until the element is there.
 *
 * @param ref The plot's element.
 * @returns The skin.
 */
export function usePlotSkin(
  ref: RefObject<HTMLElement | null>
): PlotSkin | null {
  const [skin, setSkin] = useState<PlotSkin | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    const read = () => {
      const next = readPlotSkin(el);
      setSkin((was) => (sameSkin(was, next) ? was : next));
    };
    read();
    return onThemeChange(el, read);
  }, [ref]);
  return skin;
}
