/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { html } from 'lit';
import { Extension } from '@tiptap/core';
import HTMLIcon from '@carbon/icons/es/HTML/16.js';
import '@carbon/web-components/es/components/textarea/index.js';
import '../components/wysiwyg/wysiwyg';
import { allExtensions } from './story-helpers.js';

/**
 * Puts each tag on its own line, so the source is readable.
 * @param {string} source - HTML
 * @returns {string} HTML with line breaks between tags
 */
const lineBreaks = (source) => source.replace(/></g, '>\n<');

/**
 * A custom extension: an "HTML source" toggle. While it is on, the document
 * shows as HTML in a Carbon textarea; turning it off applies the edits,
 * replacing the document.
 */
const HtmlSource = Extension.create({
  name: 'htmlSource',

  /** @returns {object} The open textarea, if any */
  addStorage: () => ({ field: null }),

  /** @returns {Array<object>} Actions */
  addActions() {
    const { storage } = this;
    return [
      {
        id: 'example.html-source',
        group: 'html-source',
        label: 'HTML source',
        icon: HTMLIcon,
        kind: 'toggle',
        /** @returns {boolean} Whether the source is showing */
        isActive: () => !!storage.field,
        /**
         * Shows the source, or applies it and shows the document again.
         * @param {object} ctx - Action context
         * @param {object} ctx.editor - Editor
         * @param {object} ctx.host - Host context
         * @returns {boolean} Whether it ran
         */
        run: ({ editor, host }) => {
          const { dom } = editor.view;
          if (storage.field) {
            editor.commands.setContent(storage.field.value, {
              emitUpdate: true,
            });
            storage.field.remove();
            storage.field = null;
            dom.hidden = false;
            editor.commands.focus();
          } else {
            const field = document.createElement('cds-textarea');
            field.label = 'HTML source';
            field.rows = 16;
            field.style.padding = 'var(--clabs-wysiwyg-editor-padding, 1rem)';
            field.value = lineBreaks(editor.getHTML());
            dom.after(field);
            dom.hidden = true;
            storage.field = field;
            field.updateComplete.then(() => field.focus());
          }
          host.invalidate(['example.html-source']);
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
      description: 'Toolbar button size',
    },
    value: {
      control: 'text',
      description: 'Editor content as HTML',
    },
  },
  args: {
    toolbarSize: 'md',
    value: `<h2>HTML source view</h2>
<p>A custom extension adds an <strong>HTML source</strong> toggle (the HTML icon at the end of the toolbar). It shows this document as HTML; edit it and toggle again to see the result.</p>
<p>Only markup the editor's extensions understand is kept, so unknown tags are dropped when you switch back.</p>`,
  },
};

export const HtmlSourceView = {
  /**
   * Render story
   * @param {object} args - Story args
   * @returns {TemplateResult} Template
   */
  render: (args) => html`
    <clabs-wysiwyg
      .extensions=${[...allExtensions, HtmlSource]}
      .value=${args.value}
      toolbar-size=${args.toolbarSize}></clabs-wysiwyg>
  `,
};
