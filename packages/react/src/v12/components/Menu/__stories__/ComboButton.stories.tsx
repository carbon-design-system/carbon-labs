/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React, { useEffect, useState } from 'react';
import '@carbon-labs/react-selection-kit/scss/selection-kit.scss';
import { ComboButton, MenuItem } from '../index';
import type { ComboButtonProps } from '../index';
import mdx from './ComboButton.mdx';

export default {
  title: 'V12/ComboButton',
  component: ComboButton,
  subcomponents: { MenuItem },
  tags: ['alpha'],
  parameters: {
    docs: {
      page: mdx,
    },
    v12: {
      motion: [
        'menu',
        'chevron',
        'tooltip',
        'hover',
        'press-and-release',
        'busy',
        'focus',
      ],
      reduced: {
        menu: 'at-once',
        chevron: 'at-once',
        tooltip: 'at-once',
        hover: 'at-once',
        'press-and-release': 'at-once',
        busy: 'at-once',
      },
      states: ['closed', 'open', 'disabled', 'busy'],
    },
  },
  argTypes: {
    size: { control: 'inline-radio', options: ['xs', 'sm', 'md', 'lg'] },
    corners: {
      control: 'inline-radio',
      options: ['rounded', 'full', 'square'],
    },
    menuVariant: {
      control: 'inline-radio',
      options: ['inverse', 'tonal', 'outlined'],
    },
    menuAlignment: {
      control: 'select',
      options: [
        'top',
        'top-start',
        'top-end',
        'bottom',
        'bottom-start',
        'bottom-end',
      ],
    },
    timeScale: { control: { type: 'range', min: 0.1, max: 4, step: 0.1 } },
    motion: { control: false },
    children: { control: false },
  },
};

/** Room below and beside the buttons, so their menus are never clipped. */
const stage = {
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'flex-start',
  gap: 24,
  flexWrap: 'wrap' as const,
  padding: '32px 240px 320px',
};

/** ComboButton: a primary action, and a chevron that opens a menu of related actions. ↓, Enter or Space on the chevron open the menu on its first row, ↑ on its last. */
export const WithComboButton = {
  args: {
    label: 'Save',
    kind: 'primary',
    variant: 'filled',
    size: 'lg',
    disabled: false,
    busy: false,
  },
  argTypes: {
    kind: { control: 'inline-radio', options: ['primary', 'secondary'] },
    variant: {
      control: 'inline-radio',
      options: ['filled', 'outlined', 'tonal'],
    },
  },
  render: (args: ComboButtonProps) => (
    <div style={stage}>
      <ComboButton {...args}>
        <MenuItem label="Save as draft" />
        <MenuItem label="Save and close" />
        <MenuItem label="Save a copy" />
      </ComboButton>
    </div>
  ),
};

/** ComboButton's looks: primary and secondary, filled, outlined and tonal. The seam between the cells follows the look. */
export const ComboButtonLooks = {
  render: () => (
    <div style={{ display: 'grid', gap: 8 }}>
      {(['primary', 'secondary'] as const).map((kind) => (
        <div key={kind} style={{ ...stage, padding: '16px 120px' }}>
          {(['filled', 'outlined', 'tonal'] as const).map((variant) => (
            <ComboButton
              key={variant}
              label="Save"
              kind={kind}
              variant={variant}
              size="md">
              <MenuItem label="Save as draft" />
              <MenuItem label="Save and close" />
            </ComboButton>
          ))}
        </div>
      ))}
    </div>
  ),
};

/** ComboButton's sizes: xs 24, sm 32, md 40 and lg 48. An xs button opens an sm menu. */
export const ComboButtonSizes = {
  render: () => (
    <div style={stage}>
      {(['xs', 'sm', 'md', 'lg'] as const).map((size) => (
        <ComboButton key={size} label="Save" size={size}>
          <MenuItem label="Save as draft" />
          <MenuItem label="Save and close" />
        </ComboButton>
      ))}
    </div>
  ),
};

/** Click Save: the action shows a spinner while it runs, and the chevron is disabled. */
export const ComboButtonBusy = {
  render: function ComboButtonBusyStory() {
    const [busy, setBusy] = useState(false);
    useEffect(() => {
      if (!busy) {
        return;
      }
      const t = window.setTimeout(() => setBusy(false), 1500);
      return () => window.clearTimeout(t);
    }, [busy]);
    return (
      <div style={stage}>
        <ComboButton label="Save" busy={busy} onClick={() => setBusy(true)}>
          <MenuItem label="Save as draft" />
          <MenuItem label="Save and close" />
          <MenuItem label="Save a copy" />
        </ComboButton>
      </div>
    );
  },
};
