/*
 * Copyright IBM Corp. 2022, 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Column, FluidDropdown, Grid, Link } from '@carbon/react';
import { clsx } from 'clsx';
import PropTypes from 'prop-types';
import React, { useEffect, useRef, useState } from 'react';

import { Caption } from '../caption/caption';
import { MdxComponent } from '../interfaces';
import { withPrefix } from '../utils';

interface StorybookDemoProps {
  tall?: boolean | null;
  themeSelector?: boolean | null;
  wide?: boolean | null;
  /**
   * Defer loading the iframe until it enters the viewport.
   * Use for demos that contain stories that steal focus or cause scroll jank
   * on mount (e.g. ActionableNotification, Popover with autoAlign, Menu).
   */
  lazy?: boolean | null;
  url: string;
  variants?: Array<{
    label: string;
    variant: string;
  }> | null;
}

/**
 * The `<StorybookDemo>` component displays an iframe embed for the Storybook story
 * for a component. It has the option to show different variants and themes. It also has a
 * `wide` prop to span the full width, and `tall` for larger components. If you would like
 * to use the theme selector, please use the Carbon React Storybook url,
 * https://react.carbondesignsystem.com/?path=/story/components-button--default&globals=theme:g10
 *  as an example. The `themeSelector` appends `&globals=theme:g10;backgrounds.value:g10` to the url.
 */
export const StorybookDemo: MdxComponent<StorybookDemoProps> = ({
  tall,
  themeSelector,
  wide,
  lazy,
  url,
  variants,
}) => {
  const themeItems = [
    {
      id: 'white',
      label: 'White',
      src: 'white',
    },
    {
      id: 'g10',
      label: 'Gray 10',
      src: 'g10',
    },
    {
      id: 'g90',
      label: 'Gray 90',
      src: 'g90',
    },
    {
      id: 'g100',
      label: 'Gray 100',
      src: 'g100',
    },
  ];

  const columnWidth = wide ? 12 : 8;

  const demoClassNames = clsx(withPrefix('storybook-demo'), {
    [withPrefix('tall')]: tall,
    [withPrefix('wide')]: wide,
  });

  const [theme, setTheme] = useState(themeItems[0]?.src ?? 'white');
  const onThemeChange = (item: {
    selectedItem: { src: React.SetStateAction<string> };
  }) => {
    setTheme(item.selectedItem.src);
  };

  const multipleVariants = variants && variants.length > 1;

  const [variant, setVariant] = useState(variants?.[0]?.variant);

  const onVariantChange = (item: {
    selectedItem: { label: string; variant: string };
  }) => {
    setVariant(item.selectedItem.variant);
  };

  // Carbon's React Storybook (Storybook 9) no longer has a `theme` global: it
  // reads the theme from the backgrounds global (`backgrounds.value`), whose
  // option keys are the theme ids. Other Storybooks (Carbon Labs, older
  // builds) still read `theme`. Send both; Storybook ignores a global it
  // doesn't declare.
  const themeGlobals = `theme:${theme};backgrounds.value:${theme}`;

  const iframeUrl = `${url}/iframe.html?id=${variant}&globals=${themeGlobals}`;

  // For lazy demos, observe the Link below the iframe — once it enters the
  // viewport the user has scrolled the whole component into view, so it's
  // safe to load the iframe without causing a scroll jump.
  const linkRef = useRef<HTMLAnchorElement>(null);
  const [isVisible, setIsVisible] = useState(!lazy);

  useEffect(() => {
    // Non-lazy demos load immediately — no observer needed.
    if (!lazy) {
      setIsVisible(true);
      return;
    }

    setIsVisible(false);

    const link = linkRef.current;
    if (!link) {
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '0px', threshold: 0 }
    );

    observer.observe(link);
    return () => {
      observer.disconnect();
    };
  }, [lazy, variant]);

  // Only add border separator when BOTH theme and variant selectors are displayed
  const border = clsx({
    [withPrefix('theme-selector')]: themeSelector && multipleVariants,
  });

  return (
    <>
      <Grid condensed className={withPrefix('demo-dropdowns')}>
        {themeSelector && (
          <Column sm={2} md={4}>
            <FluidDropdown
              id="theme-selector"
              titleText="Theme selector"
              label="theme"
              items={themeItems}
              itemToString={(item: { label?: string } | null) =>
                item?.label || ''
              }
              onChange={onThemeChange}
              initialSelectedItem={themeItems[0]}
              className={border}
              isCondensed
            />
          </Column>
        )}
        {multipleVariants && (
          <Column sm={2} md={4}>
            <FluidDropdown
              id="variant-selector"
              titleText="Variant selector"
              label="variant"
              items={variants}
              itemToString={(item: { label?: string } | null) =>
                item?.label || ''
              }
              initialSelectedItem={variants[0]}
              onChange={onVariantChange}
              isCondensed
            />
          </Column>
        )}
      </Grid>
      <Grid condensed>
        <Column sm={4} md={8} lg={columnWidth} className={demoClassNames}>
          <iframe
            title="Component demo"
            className={withPrefix('iframe')}
            src={isVisible ? iframeUrl : undefined}
            frameBorder="no"
            sandbox="allow-forms allow-scripts"
          />
        </Column>
      </Grid>
      <Grid>
        <Column sm={4} md={7}>
          <Caption>
            This live demo contains only a preview of functionality and styles
            available for this component. View the{' '}
            <Link
              ref={linkRef}
              href={`${url}/?path=/story/${variant}&globals=${themeGlobals}`}>
              full demo
            </Link>{' '}
            on Storybook for additional information such as its version,
            controls, and API documentation.
          </Caption>
        </Column>
      </Grid>
    </>
  );
};

StorybookDemo.propTypes = {
  /**
   * Defer loading the iframe until it enters the viewport
   */
  lazy: PropTypes.bool,
  /**
   * Storybook demo height
   */
  tall: PropTypes.bool,
  /**
   * Storybook demo display or hide theme selector
   */
  themeSelector: PropTypes.bool,
  /**
   * Storybook demo url to change themes and variants
   */
  url: PropTypes.string.isRequired,
  /**
   * Storybook demo variants for the specified component
   */
  variants: PropTypes.arrayOf(
    PropTypes.shape({
      label: PropTypes.string.isRequired,
      variant: PropTypes.string.isRequired,
    }).isRequired
  ),
  /**
   * Storybook demo width
   */
  wide: PropTypes.bool,
};
