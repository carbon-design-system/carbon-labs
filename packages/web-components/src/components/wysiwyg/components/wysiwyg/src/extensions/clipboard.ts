/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Extension } from '@tiptap/core';
import type { Editor } from '@tiptap/core';
import Copy from '@carbon/icons/es/copy/16.js';
import Cut from '@carbon/icons/es/cut/16.js';
import Paste from '@carbon/icons/es/paste/16.js';
import type { ActionContext } from '../core/index.js';

/**
 * Returns the currently selected text in the editor.
 * @param {Editor} editor - The tiptap editor
 * @returns {string} Selected text, or an empty string
 */
const selectedText = (editor: Editor): string => {
  const { from, to } = editor.state.selection;
  return editor.state.doc.textBetween(from, to, ' ');
};

/**
 * Whether there is a selection to copy or cut.
 * @param {ActionContext} ctx - Context
 * @param {Editor} ctx.editor - Editor
 * @returns {boolean} Whether text is selected
 */
const hasSelection = ({ editor }: ActionContext) =>
  !editor.state.selection.empty;

/**
 * Copy, cut and paste through the asynchronous Clipboard API. Keyboard
 * shortcuts are handled natively by the browser.
 */
export const Clipboard = Extension.create({
  name: 'clipboard',

  /** Declares copy, cut and paste actions */
  addActions() {
    return [
      {
        id: 'core.copy',
        group: 'actions',
        category: 'clipboard',
        order: 40,
        label: 'Copy',
        icon: Copy,
        shortcut: 'Mod-c',
        isEnabled: hasSelection,
        /**
         * Copies the selected text.
         * @param {ActionContext} ctx - Context
         * @returns {boolean} Whether it ran
         */
        run: ({ editor, host }: ActionContext) => {
          navigator.clipboard
            .writeText(selectedText(editor))
            .then(() => host.announce(host.localize('core.copied', 'Copied')))
            .catch(() => undefined);
          return true;
        },
      },
      {
        id: 'core.cut',
        group: 'actions',
        category: 'clipboard',
        order: 30,
        label: 'Cut',
        icon: Cut,
        shortcut: 'Mod-x',
        /**
         * Whether there is a selection the user may remove.
         * @param {ActionContext} ctx - Context
         * @returns {boolean} Whether it can run
         */
        isEnabled: (ctx: ActionContext) =>
          hasSelection(ctx) && ctx.editor.isEditable,
        /**
         * Copies the selected text, then deletes it.
         * @param {ActionContext} ctx - Context
         * @returns {boolean} Whether it ran
         */
        run: ({ editor }: ActionContext) => {
          const { from, to } = editor.state.selection;
          navigator.clipboard
            .writeText(selectedText(editor))
            .then(() => editor.chain().focus().deleteRange({ from, to }).run())
            .catch(() => undefined);
          return true;
        },
      },
      {
        id: 'core.paste',
        group: 'actions',
        category: 'clipboard',
        order: 50,
        label: 'Paste',
        icon: Paste,
        shortcut: 'Mod-v',
        /**
         * @param {ActionContext} ctx - Context
         * @returns {boolean} Whether the editor accepts input
         */
        isEnabled: ({ editor }: ActionContext) => editor.isEditable,
        /**
         * Inserts the clipboard text at the selection.
         * @param {ActionContext} ctx - Context
         * @returns {boolean} Whether it ran
         */
        run: ({ editor }: ActionContext) => {
          navigator.clipboard
            .readText()
            .then((text) => editor.chain().focus().insertContent(text).run())
            .catch(() => undefined);
          return true;
        },
      },
    ];
  },
});
