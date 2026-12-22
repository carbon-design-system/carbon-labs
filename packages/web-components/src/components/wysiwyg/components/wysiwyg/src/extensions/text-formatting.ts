/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Extension, Mark, mergeAttributes } from '@tiptap/core';
import TextBold from '@carbon/icons/es/text--bold/16.js';
import TextItalic from '@carbon/icons/es/text--italic/16.js';
import TextUnderline from '@carbon/icons/es/text--underline/16.js';
import TextStrikethrough from '@carbon/icons/es/text--strikethrough/16.js';
import Code from '@carbon/icons/es/code/16.js';
import { markToggle } from '../core/index.js';
import Bold from '@tiptap/extension-bold';
import Italic from '@tiptap/extension-italic';
import Underline from '@tiptap/extension-underline';
import Strike from '@tiptap/extension-strike';
import CodeMark from '@tiptap/extension-code';

/** Custom Delete mark extension for <del> tag */
const Delete = Mark.create({
  name: 'deleteMark',

  parseHTML() {
    return [{ tag: 'del' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['del', mergeAttributes(HTMLAttributes), 0];
  },
});

/** Custom Insert mark extension for <ins> tag */
const InsertMark = Mark.create({
  name: 'insertMark',

  parseHTML() {
    return [{ tag: 'ins' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['ins', mergeAttributes(HTMLAttributes), 0];
  },
});

/** Custom Strike extension configured to use <s> tag only, not <del> */
const StrikeCustom = Strike.extend({
  parseHTML() {
    return [
      { tag: 's' },
      { tag: 'strike' },
      {
        style: 'text-decoration',
        consuming: false,
        /**
         * Gets attributes from style string
         * @param {string} style - CSS style string
         */
        getAttrs: (style) =>
          (style as string).includes('line-through') ? {} : false,
      },
    ];
  },
});

const BUTTONS = [
  ['core.bold', TextBold, 'toggleBold', 'bold', 'Bold', 'Mod-b'],
  ['core.italic', TextItalic, 'toggleItalic', 'italic', 'Italic', 'Mod-i'],
  [
    'core.underline',
    TextUnderline,
    'toggleUnderline',
    'underline',
    'Underline',
    'Mod-u',
  ],
  [
    'core.strike',
    TextStrikethrough,
    'toggleStrike',
    'strike',
    'Strikethrough',
    'Mod-Shift-s',
  ],
  ['core.code', Code, 'toggleCode', 'code', 'Code', 'Mod-e'],
] as const;

/** Marks shown in the toolbar unless configured otherwise. */
const DEFAULT_MARKS = ['bold', 'italic', 'underline'];

export interface TextFormattingOptions {
  /**
   * Marks to show in the toolbar, in this order. The text toolbar pattern
   * shows bold, italic and underline; add `strike` and `code` to offer them.
   * Every mark is still supported in content and through its shortcut.
   */
  marks: string[];
}

export const TextFormatting = Extension.create<TextFormattingOptions>({
  name: 'textFormatting',

  /** @returns {TextFormattingOptions} Defaults */
  addOptions: () => ({ marks: DEFAULT_MARKS }),
  /** Adds the text formatting extensions (bold, italic, underline, strike, code) */
  addExtensions: () => [
    Bold,
    Italic,
    Underline,
    StrikeCustom,
    CodeMark,
    Delete,
    InsertMark,
  ],

  /** Declares one toggle per configured mark */
  addActions() {
    const { marks } = this.options;
    return BUTTONS.filter(([, , , mark]) => marks.includes(mark))
      .sort(([, , , a], [, , , b]) => marks.indexOf(a) - marks.indexOf(b))
      .map(([id, icon, command, mark, label, shortcut], index) => ({
        id,
        group: 'formatting',
        category: 'style',
        priority: 10,
        order: 30 + index,
        label,
        icon,
        shortcut,
        ...markToggle(mark, command),
      }));
  },
});
