/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  createElement,
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
  type ElementType,
  type HTMLAttributes,
  type Ref,
} from 'react';
import { Layer, ThemeContext, useLayer, useTheme } from '@carbon/react';
import { useThemeZone, zoneAttrs } from './useThemeZone';
import { BASE_THEME, type CarbonThemeName, type ZoneTheme } from './zone';

export interface ThemeZoneProps extends HTMLAttributes<HTMLElement> {
  /** `light`, `dark`, `page` (the page's own: no zone) or `inverse` (the opposite of the theme round it). */
  theme: ZoneTheme;
  /** The element. Default `div`. */
  as?: ElementType;
}

/** The zone's element under Carbon's `<Layer>`, which passes no ref on: the ref comes as `elementRef`. A zone takes
 * its v12 class; no zone drops the layer's class, so the element is a plain box in the theme round it. */
function ZoneElement({
  element: As,
  elementRef,
  zone,
  className,
  ...rest
}: HTMLAttributes<HTMLElement> & {
  element: ElementType;
  elementRef: Ref<HTMLElement>;
  zone: CarbonThemeName | null;
}) {
  const classes = (className ?? '')
    .split(' ')
    .filter((c) => c && (zone || !c.startsWith('cds--layer-')))
    .concat(zone ? [`cds--${zone}`] : [])
    .join(' ');
  return createElement(As, {
    ...rest,
    className: classes || undefined,
    ref: elementRef,
  });
}

/** An area in a theme of its own, as Carbon's `<Theme>` draws one (its class, its tokens, its context, the first
 * layer): white and g100, or v12 light and v12 dark on a page in a v12 theme. `page` is the same element with the
 * contexts round it passed on, so a zone that comes and goes with the page's theme keeps what's in it mounted. */
export const ThemeZone = forwardRef<HTMLElement, ThemeZoneProps>(
  function ThemeZone({ theme, as = 'div', children, ...rest }, forwarded) {
    const ref = useRef<HTMLElement | null>(null);
    useImperativeHandle(forwarded, () => ref.current!, []);
    const zone = useThemeZone(theme, ref);
    const round = useTheme();
    const { level } = useLayer();
    // Carbon's `<Theme>` knows only its own themes: a v12 zone's context is the theme it is built on.
    const base = zone ? BASE_THEME[zone] : undefined;
    const value = useMemo(
      () => (base ? { theme: base, isDark: base === 'g100' } : round),
      [base, round]
    );
    return (
      <ThemeContext.Provider value={value}>
        <Layer
          as={ZoneElement}
          // A zone starts at the first layer, as `<Theme>`; no zone keeps the level round it.
          level={(zone ? 0 : Math.max(0, level - 1)) as 0 | 1 | 2}
          element={as}
          elementRef={ref}
          zone={zone}
          {...rest}
          {...zoneAttrs(theme, zone)}>
          {children}
        </Layer>
      </ThemeContext.Provider>
    );
  }
);
