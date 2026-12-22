/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import TextScale from '@carbon/icons/es/text--scale/16.js';
import { Extension } from '@tiptap/core';
import { FontSize } from '@tiptap/extension-text-style';
import type { ActionContext } from '../core/index.js';

/** Sizes from the Carbon type scale. An empty value is the default size. */
const SIZES = [
  { value: '', label: 'Default' },
  { value: '12px', label: '12' },
  { value: '14px', label: '14' },
  { value: '16px', label: '16' },
  { value: '18px', label: '18' },
  { value: '20px', label: '20' },
  { value: '24px', label: '24' },
  { value: '28px', label: '28' },
  { value: '32px', label: '32' },
];

/**
 * Type size dropdown. Needs the `textStyle` mark, which the Typeface
 * extension provides.
 */
export const TypeSize = Extension.create({
  name: 'typeSize',
  /** Adds the font size extension */
  addExtensions: () => [FontSize.configure({ types: ['textStyle'] })],

  /** Declares the type size select */
  addActions() {
    return [
      {
        id: 'core.type-size',
        group: 'formatting',
        category: 'font',
        priority: 30,
        order: 20,
        label: 'Type size',
        kind: 'select' as const,
        icon: TextScale,
        options: SIZES,
        /**
         * Sets the size of the selection, or removes it for the default.
         * @param {ActionContext} ctx - Context
         * @param {unknown} value - Size, e.g. `16px`, or empty
         * @returns {boolean} Whether it ran
         */
        run: ({ editor }: ActionContext, value: unknown) =>
          value
            ? editor.chain().focus().setFontSize(String(value)).run()
            : editor.chain().focus().unsetFontSize().run(),
        /**
         * @param {ActionContext} ctx - Context
         * @returns {boolean} Whether a size can be set
         */
        isEnabled: ({ editor }: ActionContext) =>
          editor.can().setFontSize('16px'),
        /**
         * @param {ActionContext} ctx - Context
         * @returns {string} Size at the selection, or empty for the default
         */
        value: ({ editor }: ActionContext) =>
          editor.getAttributes('textStyle').fontSize ?? '',
      },
    ];
  },
});
