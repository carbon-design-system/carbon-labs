/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import { forwardRef, useId, type HTMLAttributes, type ReactNode } from 'react';
import { cx } from '@carbon-labs/react-util';
import './status-card.scss';

/* ============================================================================
 * StatusCardGroup: several status cards as one group, the way Carbon v11
 * groups tiles (TileGroup): a wrapper with a `legend` that names the group,
 * and the cards as its children. A card stays whole inside it.
 *
 *   label      `legend`, shown above the cards, names the group. Without
 *              one, give the group an `aria-label`
 *   layout     the cards side by side at their own sizes, wrapping onto
 *              the next line, 16px apart; right to left they start at the
 *              right
 *   a11y       a group (`role="group"`), not a fieldset: the cards are not
 *              a form's controls
 *
 * v11's TileGroup props it keeps: `legend`, `children`, `className`. Its
 * choice (`name`, `valueSelected`, `defaultSelected`, `onChange`,
 * `required`, `disabled`) is a radio group's, and a status card is not
 * chosen.
 * ========================================================================== */

export interface StatusCardGroupProps extends HTMLAttributes<HTMLDivElement> {
  /** The status cards. */
  children?: ReactNode;
  /** The group's label, above the cards. Without one, give it an `aria-label`. */
  legend?: ReactNode;
}

/** Several status cards as one group, named by its legend. */
export const StatusCardGroup = forwardRef<HTMLDivElement, StatusCardGroupProps>(
  function StatusCardGroup({ children, legend, className, ...rest }, ref) {
    const legendId = `cds-status-card-group-${useId().replace(/:/g, '')}`;
    const named = legend != null && legend !== '';
    return (
      <div
        aria-labelledby={named ? legendId : undefined}
        {...rest}
        ref={ref}
        role="group"
        className={cx('cds-status-card-group', className)}>
        {named ? (
          <p id={legendId} className="cds-status-card-group__legend">
            {legend}
          </p>
        ) : null}
        <div className="cds-status-card-group__cards">{children}</div>
      </div>
    );
  }
);
StatusCardGroup.displayName = 'StatusCardGroup';
