/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import TextFont from '@carbon/icons/es/text--font/16.js';
import { Extension } from '@tiptap/core';
import { FontFamily } from '@tiptap/extension-font-family';
import { TextStyle } from '@tiptap/extension-text-style';
import type { ActionContext } from '../core/index.js';

const FONT_FAMILIES = [
  'IBM Plex Sans',
  'IBM Plex Serif',
  'IBM Plex Mono',
  'Arial',
  'Helvetica',
  'Times New Roman',
  'Courier New',
];

const DEFAULT_FONT = FONT_FAMILIES[0];

export const Typeface = Extension.create({
  name: 'typeface',
  /** Adds the font family extensions */
  addExtensions: () => [
    TextStyle,
    FontFamily.configure({ types: ['textStyle'] }),
  ],

  /** Declares the font family select */
  addActions() {
    return [
      {
        id: 'core.typeface',
        group: 'formatting',
        category: 'font',
        priority: 30,
        order: 10,
        label: 'Typeface',
        kind: 'select' as const,
        icon: TextFont,
        options: FONT_FAMILIES.map((font) => ({ value: font, label: font })),
        /**
         * Sets the font family of the selection.
         * @param {ActionContext} ctx - Context
         * @param {unknown} value - Font family
         * @returns {boolean} Whether it ran
         */
        run: ({ editor }: ActionContext, value: unknown) =>
          editor.chain().focus().setFontFamily(String(value)).run(),
        /**
         * @param {ActionContext} ctx - Context
         * @returns {boolean} Whether a font can be set
         */
        isEnabled: ({ editor }: ActionContext) =>
          editor.can().setFontFamily(DEFAULT_FONT),
        /**
         * @param {ActionContext} ctx - Context
         * @returns {string} Font family at the selection
         */
        value: ({ editor }: ActionContext) =>
          editor.getAttributes('textStyle').fontFamily?.replace(/['"]/g, '') ??
          DEFAULT_FONT,
      },
    ];
  },
});
