/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import { forwardRef, type HTMLAttributes } from 'react';
import { useKitDefaults } from '@carbon-labs/react-kit-defaults';
import { cx } from '@carbon-labs/react-util';
import './page-body.scss';

/* ============================================================================
 * PageBody: the body under a page header, a column of sections.
 *
 *   gutter    `--cds-page-gutter` in from the sides: 32px; 16px in a
 *             compact shell (`data-size-class='compact'` on it or round
 *             it); none at `inset="flush"`
 *   gap       `--cds-page-gap` between sections, and above the first: 24px;
 *             16px compact (the shell or the density), 32px spacious. 64px
 *             under the last
 *   density   the `gap` prop, else the kit's (`KitDefaults density`). A
 *             compact shell is compact whatever the density; `gap` is not
 *             overridden by either
 *
 * Layout only: it has no motion.
 * ========================================================================== */

/** The page's gutter (`page`, default), or none (`flush`). */
export type PageBodyInset = 'page' | 'flush';
/** The space between sections: 16, 24 or 32px. */
export type PageBodyGap = 'compact' | 'default' | 'spacious';

export interface PageBodyProps extends HTMLAttributes<HTMLDivElement> {
  /** `page` (default): the page's gutter at its sides. `flush`: none, for a body in a box that has its own. */
  inset?: PageBodyInset;
  /** The space between sections and above the first: `compact` 16px, `default` 24px, `spacious` 32px. Default: from the kit's density. */
  gap?: PageBodyGap;
}

/** The body under a page header: the page's gutter, and its sections a gap apart. */
export const PageBody = forwardRef<HTMLDivElement, PageBodyProps>(
  function PageBody(
    { inset = 'page', gap, className, children, ...rest },
    ref
  ) {
    const { density } = useKitDefaults();
    return (
      <div
        data-density={density === 'default' ? undefined : density}
        {...rest}
        ref={ref}
        className={cx('cds-page-body', className)}
        data-inset={inset === 'flush' ? 'flush' : undefined}
        data-gap={gap}>
        {children}
      </div>
    );
  }
);
PageBody.displayName = 'PageBody';
