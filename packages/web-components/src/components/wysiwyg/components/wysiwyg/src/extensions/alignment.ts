/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Extension } from '@tiptap/core';
import TextAlignLeft from '@carbon/icons/es/text--align--left/16.js';
import TextAlignCenter from '@carbon/icons/es/text--align--center/16.js';
import TextAlignRight from '@carbon/icons/es/text--align--right/16.js';
import TextAlignJustify from '@carbon/icons/es/text--align--justify/16.js';
import TextAlign from '@tiptap/extension-text-align';
import { markToggle } from '../core/index.js';
import type { ActionContext, ActionState } from '../core/index.js';

const ALIGNMENTS = [
  ['left', TextAlignLeft, 'Align left', 'Mod-Shift-l'],
  ['center', TextAlignCenter, 'Align center', 'Mod-Shift-e'],
  ['right', TextAlignRight, 'Align right', 'Mod-Shift-r'],
  ['justify', TextAlignJustify, 'Justify', 'Mod-Shift-j'],
] as const;

/**
 * Alignment extension for text alignment controls (left, center, right, justify).
 * Declares a menu whose icon shows the current alignment.
 */
export const Alignment = Extension.create({
  name: 'alignment',
  /** Adds the TextAlign extension with configured alignment options */
  addExtensions: () => [
    TextAlign.configure({
      types: ['heading', 'paragraph'],
      alignments: ALIGNMENTS.map(([alignment]) => alignment),
      defaultAlignment: 'left',
    }),
  ],

  /** Declares the alignment menu */
  addActions() {
    return [
      {
        id: 'core.align',
        group: 'paragraph',
        order: 10,
        priority: 20,
        label: 'Alignment',
        kind: 'menu' as const,
        presentation: 'picker' as const,
        /**
         * @param {ActionState} state - Menu state
         * @returns {unknown} Icon of the current alignment
         */
        icon: (state: ActionState) =>
          (ALIGNMENTS.find(([alignment]) => alignment === state.value) ??
            ALIGNMENTS[0])[1],
        /**
         * @param {ActionContext} ctx - Context
         * @returns {boolean} Whether the selection can be aligned
         */
        isEnabled: ({ editor }: ActionContext) =>
          editor.can().setTextAlign('left'),
        /**
         * @param {ActionContext} ctx - Context
         * @returns {string} Alignment at the selection
         */
        value: ({ editor }: ActionContext) =>
          ALIGNMENTS.find(([alignment]) =>
            editor.isActive({ textAlign: alignment })
          )?.[0] ?? 'left',
        children: ALIGNMENTS.map(([alignment, icon, label, shortcut]) => ({
          id: `core.align-${alignment}`,
          label,
          icon,
          shortcut,
          ...markToggle({ textAlign: alignment }, 'setTextAlign', alignment),
        })),
      },
    ];
  },
});
