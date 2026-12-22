/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Extension } from '@tiptap/core';
import CodeBlock from '@carbon/icons/es/code-block/16.js';
import Quotes from '@carbon/icons/es/quotes/16.js';
import { markToggle } from '../core/index.js';
import TiptapCodeBlock from '@tiptap/extension-code-block';
import TiptapBlockquote from '@tiptap/extension-blockquote';
import { Node, mergeAttributes } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';

/**
 * Custom Cite node for blockquote citations.
 * Creates a <cite> element that can be used within blockquotes.
 */
const Cite = Node.create({
  name: 'cite',
  group: 'block',
  content: 'inline*',
  defining: true,

  parseHTML() {
    return [{ tag: 'cite' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['cite', mergeAttributes(HTMLAttributes), 0];
  },

  addKeyboardShortcuts() {
    return {
      /**
       * Exits cite blocks on Enter by inserting a paragraph after the cite node.
       * @returns {boolean} Whether the shortcut was handled
       */
      Enter: () => {
        const { state, dispatch } = this.editor.view;
        const { $from } = state.selection;

        if ($from.parent.type.name !== 'cite') {
          return false;
        }

        const pos = $from.after();
        const tr = state.tr.insert(pos, state.schema.nodes.paragraph.create());
        tr.setSelection(TextSelection.near(tr.doc.resolve(pos + 1)));
        dispatch(tr);
        return true;
      },
    };
  },
});

/**
 * Custom Blockquote extension with cite support.
 * Extends the default TipTap blockquote to support nested cite elements.
 */
const Blockquote = TiptapBlockquote.extend({
  content: 'block+',

  parseHTML() {
    return [{ tag: 'blockquote', preserveWhitespace: 'full' }];
  },
});

/**
 * Blocks extension for code blocks and blockquotes.
 * Provides toolbar controls for inserting code blocks and blockquotes.
 */
export const Blocks = Extension.create({
  name: 'blocks',
  /** Adds the code block, blockquote, and cite extensions */
  addExtensions: () => [TiptapCodeBlock, Blockquote, Cite],

  /** Declares code block and blockquote toggles */
  addActions() {
    return [
      {
        id: 'core.code-block',
        group: 'blocks',
        label: 'Code block',
        icon: CodeBlock,
        shortcut: 'Mod-Alt-c',
        ...markToggle('codeBlock', 'toggleCodeBlock'),
      },
      {
        id: 'core.blockquote',
        group: 'blocks',
        label: 'Blockquote',
        icon: Quotes,
        shortcut: 'Mod-Shift-b',
        ...markToggle('blockquote', 'toggleBlockquote'),
      },
    ];
  },
});
