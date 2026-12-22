/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import HeadingIcon from '@carbon/icons/es/heading/16.js';
import { Extension } from '@tiptap/core';
import type { ActionContext } from '../core/index.js';
import Heading from '@tiptap/extension-heading';
import HardBreak from '@tiptap/extension-hard-break';
import HorizontalRule from '@tiptap/extension-horizontal-rule';

const TYPOGRAPHY_OPTIONS = [
  { value: 'p', label: 'Paragraph' },
  { value: 'h1', label: 'Heading 1' },
  { value: 'h2', label: 'Heading 2' },
  { value: 'h3', label: 'Heading 3' },
  { value: 'h4', label: 'Heading 4' },
  { value: 'h5', label: 'Heading 5' },
  { value: 'h6', label: 'Heading 6' },
];

export const Typography = Extension.create({
  name: 'typography',
  /**
   * Adds heading and related typography extensions.
   * Note: Document, Paragraph, and Text extensions are internally included by the component.
   */
  addExtensions: () => [
    Heading.configure({
      levels: [1, 2, 3, 4, 5, 6],
    }),
    HardBreak,
    HorizontalRule,
  ],

  /** Declares the text style select */
  addActions() {
    return [
      {
        id: 'core.text-style',
        group: 'typography',
        priority: 30,
        label: 'Text style',
        kind: 'select' as const,
        icon: HeadingIcon,
        options: TYPOGRAPHY_OPTIONS,
        /**
         * Sets the block type.
         * @param {ActionContext} ctx - Context
         * @param {unknown} value - `p` or `h1`–`h6`
         * @returns {boolean} Whether it ran
         */
        run: ({ editor }: ActionContext, value: unknown) =>
          value === 'p'
            ? editor.chain().focus().setParagraph().run()
            : editor
                .chain()
                .focus()
                .setHeading({ level: Number(String(value).slice(1)) as any })
                .run(),
        /**
         * @param {ActionContext} ctx - Context
         * @returns {string} Current block type
         */
        value: ({ editor }: ActionContext) => {
          const level = [1, 2, 3, 4, 5, 6].find((l) =>
            editor.isActive('heading', { level: l })
          );
          return level ? `h${level}` : 'p';
        },
      },
    ];
  },
});
