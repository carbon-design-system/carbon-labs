/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { useLayoutEffect, useRef } from 'react';
import { onThemeChange } from '@carbon-labs/react-util';
import {
  inverseTheme,
  themeZoneAt,
  writeZone,
} from '@carbon-labs/react-theme-zone';

/**
 * The tooltip's theme: the toggletip's fill for every tooltip (`.sel__tip`).
 * The tooltip is made a zone in the opposite of the theme round it (white ↔
 * g100, v12 light ↔ v12 dark), as the Popover's `inverse` layer is, so its
 * frame's `--cds-surface` and its `$text-primary` read in that theme. It
 * follows the page's or a zone's theme when one changes round it.
 */
export function applyTipTheme(tip: HTMLElement): void {
  writeZone(tip, inverseTheme(themeZoneAt(tip.parentElement)));
}

/**
 * Keeps a tooltip in the opposite theme (`applyTipTheme`) from its first
 * paint: set on every render (a render can rewrite its class) and on a theme
 * change round it. `tip` is the tooltip's id (a trigger hook's `id`) or a
 * function that returns the element; none, or an element that is not a
 * tooltip (a trigger's label inside a group, whose tooltip is the group's),
 * is left alone.
 */
export function useTipTheme(tip: string | (() => HTMLElement | null)): void {
  const watched = useRef<{ el: HTMLElement; stop: () => void } | null>(null);
  useLayoutEffect(() => {
    const found =
      typeof tip === 'string' ? document.getElementById(tip) : tip();
    const el = found?.classList.contains('sel__tip') ? found : null;
    if (el) {
      applyTipTheme(el);
    }
    if (watched.current?.el === el) {
      return;
    }
    watched.current?.stop();
    watched.current = el
      ? { el, stop: onThemeChange(el, () => applyTipTheme(el)) }
      : null;
  });
  useLayoutEffect(
    () => () => {
      watched.current?.stop();
      watched.current = null;
    },
    []
  );
}
