/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The theme at an element, kept as it changes: for DOM beside a plot (a
// legend's keys) that draws in the plot's colors.

import { useLayoutEffect, useState, type RefObject } from 'react';
import { KIT_THEME, themeZoneAt } from '@carbon-labs/react-theme-zone';
import { onThemeChange } from '@carbon-labs/react-util';
import type { ChartTheme } from '@carbon-labs/react-charts';

/**
 * The theme of the nearest zone round an element, light when none names one.
 *
 * @param ref The element.
 * @returns The theme.
 */
export function useZoneTheme(ref: RefObject<HTMLElement | null>): ChartTheme {
  const [theme, setTheme] = useState<ChartTheme>('light');
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    const read = () => {
      const zone = themeZoneAt(el);
      setTheme(zone ? KIT_THEME[zone] : 'light');
    };
    read();
    return onThemeChange(el, read);
  }, [ref]);
  return theme;
}
