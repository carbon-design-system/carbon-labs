/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { html, nothing } from 'lit';
import type { TemplateResult } from 'lit';
import { iconLoader } from '@carbon/web-components/es/globals/internal/icon-loader.js';
import {
  TOOLTIP_ENTER_DELAY_MS,
  TOOLTIP_LEAVE_DELAY_MS,
} from '../constants.js';
import type { ToolbarSize } from '../types.js';

/**
 * Options for the icon button helper
 */
export interface IconButtonOptions {
  /** Whether the button is disabled */
  disabled?: boolean;
  /** Whether the button is selected/active */
  selected?: boolean;
  /** Tooltip text */
  tooltip: string;
  /** Button kind - defaults to 'ghost' */
  kind?: 'ghost' | 'danger-ghost';
  /** Whether to show a caret */
  caret?: boolean;
  /** Slot of the button in its parent, e.g. `trigger` */
  slot?: string;
  /**
   * Keeps the icon out of the tab order. Safari otherwise tabs to the icon of
   * a button that triggers a popover, e.g. a style picker.
   */
  iconUnfocusable?: boolean;
  /** Mousedown handler, e.g. to keep focus in an open menu */
  onMouseDown?: (e: MouseEvent) => void;
}

/**
 * Universal icon button helper with preset common props.
 * Reduces boilerplate by presetting all common button properties.
 *
 * @param {any} icon - Carbon icon to display
 * @param {Function} onClick - Click handler
 * @param {ToolbarSize} toolbarSize - Size of the button
 * @param {IconButtonOptions} options - Additional button options
 * @returns {TemplateResult} Lit template for the icon button
 *
 */
export const iconButton = (
  icon: any,
  onClick: (e: Event) => void,
  toolbarSize: ToolbarSize,
  options: IconButtonOptions
): TemplateResult => html`
  <cds-icon-button
    kind=${options.kind ?? 'ghost'}
    autoalign
    align="top"
    .size=${toolbarSize as any}
    enter-delay-ms="${TOOLTIP_ENTER_DELAY_MS}"
    leave-delay-ms="${TOOLTIP_LEAVE_DELAY_MS}"
    ?disabled=${options.disabled ?? false}
    ?isselected=${options.selected ?? false}
    ?caret=${options.caret ?? false}
    slot=${options.slot ?? nothing}
    @click=${onClick}
    @mousedown=${options.onMouseDown}>
    ${iconLoader(icon, {
      slot: 'icon',
      // `tabIndex`: Carbon's icon helper drops `tabindex` from unlabelled icons.
      ...(options.iconUnfocusable ? { tabIndex: '-1' } : {}),
    })}
    <span slot="tooltip-content">${options.tooltip}</span>
  </cds-icon-button>
`;

/**
 * The viewport, as a `cds-popover` `autoalign-boundary`. The default boundary
 * is the popover's clipping ancestors, which includes the toolbar: below it
 * never fits, so the popover would flip over the toolbar instead.
 * @returns {string} Viewport rectangle
 */
export const viewportBoundary = (): string =>
  `rect(0,0,${window.innerWidth},${window.innerHeight})`;
