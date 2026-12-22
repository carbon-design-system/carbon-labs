/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { html } from 'lit';
import { Extension, Mark, mergeAttributes } from '@tiptap/core';
import '../components/wysiwyg/wysiwyg';
import { allExtensions, processWithAI } from './story-helpers.js';
import AiGenerate from '@carbon/icons/es/ai-generate/16.js';

/**
 * Custom Mark-AI extension for AI processing indicator.
 * Renders as <span class="ai-processing"> and doesn't save to history.
 * Used for AI-highlighted content in the editor during processing.
 */
const MarkAI = Mark.create({
  name: 'markAI',

  addOptions() {
    return {
      HTMLAttributes: {
        class: 'ai-processing',
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'span.ai-processing',
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes),
      0,
    ];
  },

  addCommands() {
    return {
      /**
       * Set mark-ai on selected text (doesn't save to history)
       * @returns {Function} Command function
       */
      setMarkAI:
        () =>
        ({ commands }) => {
          return commands.setMark(this.name, undefined, {
            addToHistory: false,
          });
        },
      /**
       * Remove mark-ai from selected text (doesn't save to history)
       * @returns {Function} Command function
       */
      unsetMarkAI:
        () =>
        ({ commands }) => {
          return commands.unsetMark(this.name, { addToHistory: false });
        },
    };
  },
});

/**
 * Rewrites the selection with a (simulated) AI service. Declares one `input`
 * action: the editor renders the prompt field, and `run` receives the text.
 */
const AIRefactoring = Extension.create({
  name: 'aiRefactoring',

  /** Adds the processing mark */
  addExtensions: () => [MarkAI],

  /** Declares the prompt action */
  addActions() {
    return [
      {
        id: 'example.ai-generate',
        group: 'ai',
        label: 'AI generate',
        icon: AiGenerate,
        kind: 'input',
        placeholder: 'Enter prompt',
        /**
         * Enabled while text is selected.
         * @param {object} ctx - Action context
         * @param {object} ctx.editor - Editor
         * @returns {boolean} Whether text is selected
         */
        isEnabled: ({ editor }) => !editor.state.selection.empty,
        /**
         * Marks the selection, sends it to the service, then replaces it.
         * @param {object} ctx - Action context
         * @param {object} ctx.editor - Editor
         * @param {object} ctx.host - Host services
         * @returns {boolean} Whether it started
         */
        run: ({ editor, host }) => {
          const { from, to } = editor.state.selection;
          const selectedText = editor.state.doc.textBetween(from, to, ' ');
          if (!selectedText.trim()) {
            return false;
          }

          // Highlight without adding an undo step.
          const markTr = editor.state.tr
            .addMark(from, to, editor.schema.marks.markAI.create())
            .setMeta('addToHistory', false);
          editor.view.dispatch(markTr);
          editor.chain().focus().setTextSelection(to).run();
          host.announce('Generating');

          processWithAI(selectedText).then((result) => {
            const removeTr = editor.state.tr
              .removeMark(from, to, editor.schema.marks.markAI)
              .setMeta('addToHistory', false);
            editor.view.dispatch(removeTr);

            // Replacing the text is one undoable step.
            editor
              .chain()
              .focus()
              .setTextSelection({ from, to })
              .deleteSelection()
              .insertContent(result)
              .run();
            host.announce('Text replaced');
          });
          return true;
        },
      },
    ];
  },
});

export default {
  title: 'Components/Wysiwyg/Customizations',
  tags: ['squad', 'incubating'],
  component: 'clabs-wysiwyg',
  argTypes: {
    toolbarSize: {
      control: 'select',
      options: ['sm', 'md', 'lg'],
    },
  },
  args: {
    toolbarSize: 'md',
    value: `
      <h2>AI-Powered Editing</h2>
      <p>Select text and click the AI button to transform it.</p>
      <h3>Example: Plain Text to List</h3>
      <p>Benefits of cloud computing: scalability, cost efficiency, flexibility, automatic updates, disaster recovery, security, collaboration, competitive edge</p>
      <h3>Example: Text Enhancement</h3>
      <p>The quick brown fox jumps over the lazy dog.</p>
      <br>
      <hr>
      <p><strong>Note:</strong> This is a simulated story for demonstration purposes and does not require a prompt. In a real product implementation, the prompt, selected text, and the entire content can be sent to your backend AI service to generate a real AI response.</p>
      <p>This example demonstrates simplified custom extension. See also: <a target="_blank" rel="noopener noreferrer" href="https://tiptap.dev/docs/content-ai/getting-started/overview">Build AI-powered editors</a></p>
    `,
  },
  decorators: [
    (story) => html`
      <style>
        #main-content {
          block-size: 100dvh;
        }
        /* Fill the viewport; without a height the editor grows with content. */
        clabs-wysiwyg {
          block-size: 100%;
        }
      </style>
      ${story()}
    `,
  ],
};

export const AIPoweredEditing = {
  /**
   * Render story
   * @param {object} args - Story args
   * @returns {TemplateResult} Template
   */
  render: (args) => {
    const extensions = [...allExtensions, AIRefactoring];

    return html`
      <clabs-wysiwyg
        .extensions=${extensions}
        .value=${args.value}
        toolbar-size=${args.toolbarSize}
        @clabs-wysiwyg-change=${(e) => {
          console.log('clabs-wysiwyg-change', e.detail);
        }}></clabs-wysiwyg>
    `;
  },
};
