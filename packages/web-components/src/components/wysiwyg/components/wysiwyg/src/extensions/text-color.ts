/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Extension } from '@tiptap/core';
import TextColorIcon from '@carbon/icons/es/text--color/16.js';
import TextHighlight16 from '@carbon/icons/es/text--highlight/16.js';
import Subtract from '@carbon/icons/es/subtract/16.js';
import Add from '@carbon/icons/es/add/16.js';
import { Color } from '@tiptap/extension-color';
import { Highlight } from '@tiptap/extension-highlight';
import { markToggle } from '../core/index.js';
import type {
  ActionContext,
  ActionDescriptor,
  ActionState,
} from '../core/index.js';

/** Carbon tokens offered as text colors, with English labels. */
const COLORS = [
  ['text-primary', 'Primary'],
  ['text-secondary', 'Secondary'],
  ['text-placeholder', 'Placeholder'],
  ['link-primary', 'Link'],
  ['support-info', 'Info'],
  ['support-success', 'Success'],
  ['support-error', 'Error'],
  ['support-warning', 'Warning'],
  ['support-caution-major', 'Caution'],
] as const;

/** Color values that are safe to place in an SVG `style` attribute. */
const SAFE_COLOR = /^[\w\s#(),.%-]+$/;

/**
 * @param {unknown} color - CSS color
 * @returns {string} The color, or `currentColor` if it isn't a plain value
 */
const safeColor = (color: unknown): string =>
  typeof color === 'string' && SAFE_COLOR.test(color) ? color : 'currentColor';

/**
 * Text color icon with its bar filled in the given color.
 * @param {ActionState} state - Menu state; `value` is the current color
 * @returns {unknown} Icon descriptor
 */
const colorIcon = (state: ActionState) => ({
  ...TextColorIcon,
  content: TextColorIcon.content.map((item: any, i: number) =>
    i === TextColorIcon.content.length - 1 && state.enabled
      ? {
          ...item,
          attrs: { ...item.attrs, style: `fill: ${safeColor(state.value)}` },
        }
      : item
  ),
});

/**
 * Square swatch icon in a Carbon color token, with a checkmark while the
 * color is applied, as in Carbon's text toolbar.
 * @param {string} token - Token name, e.g. `support-error`
 * @param {boolean} [checked] - Whether to show the checkmark
 * @returns {unknown} Icon descriptor
 */
const swatchIcon = (token: string) => ({
  elem: 'svg',
  attrs: {
    xmlns: 'http://www.w3.org/2000/svg',
    viewBox: '0 0 16 16',
    width: 16,
    height: 16,
  },
  content: [
    {
      elem: 'rect',
      attrs: {
        x: 1,
        y: 1,
        width: 14,
        height: 14,
        style: `fill: var(--cds-${token})`,
      },
    },
  ],
  name: `swatch--${token}`,
  size: 16,
});

export interface TextColorOptions {
  /**
   * Also offer a Highlight menu (mark, deletion, insertion). The text
   * toolbar pattern shows Text color only.
   */
  highlight: boolean;
}

export const TextColor = Extension.create<TextColorOptions>({
  name: 'textColor',

  /** @returns {TextColorOptions} Defaults */
  addOptions: () => ({ highlight: false }),
  /**
   * Adds the text color and highlight extensions.
   * Note: TextStyle is provided by the Typeface extension to avoid duplication.
   * Note: Del and Ins marks are provided by the TextFormatting extension.
   */
  addExtensions: () => [
    Color,
    Highlight.configure({
      multicolor: false,
    }),
  ],

  /** Declares the text color menu and, if configured, the highlight menu */
  addActions() {
    const actions: ActionDescriptor[] = [
      {
        id: 'core.text-color',
        group: 'formatting',
        category: 'color',
        priority: 20,
        order: 80,
        label: 'Text color',
        kind: 'menu' as const,
        presentation: 'picker' as const,
        icon: colorIcon,
        /**
         * @param {ActionContext} ctx - Context
         * @returns {boolean} Whether a color can be set
         */
        isEnabled: ({ editor }: ActionContext) =>
          editor.can().setColor('#000000'),
        /**
         * @param {ActionContext} ctx - Context
         * @returns {string} Color at the selection
         */
        value: ({ editor }: ActionContext) =>
          editor.getAttributes('textStyle')?.color || 'var(--cds-text-primary)',
        children: COLORS.map(([token, label]) => ({
          id: `core.text-color-${token}`,
          label,
          icon: swatchIcon(token),
          color: `var(--cds-${token})`,
          ...markToggle(
            { color: `var(--cds-${token})` },
            'setColor',
            `var(--cds-${token})`
          ),
        })),
      },
    ];
    if (!this.options.highlight) {
      return actions;
    }
    return [
      ...actions,
      {
        id: 'core.highlight',
        group: 'formatting',
        category: 'color',
        priority: 10,
        order: 90,
        label: 'Highlight',
        kind: 'menu' as const,
        icon: TextHighlight16,
        /**
         * @param {ActionContext} ctx - Context
         * @returns {boolean} Whether a highlight can be set
         */
        isEnabled: ({ editor }: ActionContext) =>
          editor.can().toggleHighlight(),
        children: [
          {
            id: 'core.mark',
            label: 'Mark',
            icon: TextHighlight16,
            shortcut: 'Mod-Shift-h',
            ...markToggle('highlight', 'toggleHighlight'),
          },
          {
            id: 'core.deletion',
            label: 'Deletion',
            icon: Subtract,
            ...markToggle('deleteMark', 'toggleMark', 'deleteMark'),
          },
          {
            id: 'core.insertion',
            label: 'Insertion',
            icon: Add,
            ...markToggle('insertMark', 'toggleMark', 'insertMark'),
          },
        ],
      },
    ];
  },
});
