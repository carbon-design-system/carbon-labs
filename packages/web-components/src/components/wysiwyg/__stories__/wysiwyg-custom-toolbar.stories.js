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
import Printer from '@carbon/icons/es/printer/16.js';
import '../components/wysiwyg/wysiwyg';
import { allExtensions, customToolbarContent } from './story-helpers.js';
import { BASE_CLASS } from '../components/wysiwyg/src/constants.js';

/**
 * Prints a snapshot of the document as it looks in the editor: its theme
 * tokens and the editor's styles, in a hidden frame, so only the document
 * prints. `getHTML()` alone would lose the styling.
 * @param {import('@tiptap/core').Editor} editor - Editor
 */
const printDocument = (editor) => {
  const source = editor.view.dom;
  const frame = document.createElement('iframe');
  frame.style.cssText =
    'position: fixed; inline-size: 0; block-size: 0; border: 0';
  document.body.append(frame);
  const { contentDocument: doc, contentWindow: win } = frame;
  const computed = getComputedStyle(source);
  const tokens = [...computed]
    .filter((name) => name.startsWith('--'))
    .map((name) => `${name}: ${computed.getPropertyValue(name)}`);
  const rules = [...(source.getRootNode().adoptedStyleSheets ?? [])].flatMap(
    (sheet) => [...sheet.cssRules].map((rule) => rule.cssText)
  );
  doc.head.innerHTML = `<style>
    :root { ${tokens.join('; ')} }
    body { margin: 0; font-family: ${computed.fontFamily}; color: var(--cds-text-primary); }
    .ProseMirror { overflow: visible !important; block-size: auto !important; }
    * { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
    ${rules.join('\n')}
  </style>`;
  doc.body.className = `${BASE_CLASS}__editor`;
  doc.body.append(source.cloneNode(true));
  win.addEventListener('afterprint', () => frame.remove());
  win.print();
};

/**
 * A custom extension: declares a Print action. The toolbar places it, gives
 * it a tooltip and moves it into the More menu when space runs out.
 */
const Print = Extension.create({
  name: 'print',
  /** @returns {Array<object>} Actions */
  addActions() {
    return [
      {
        id: 'example.print',
        group: 'print',
        label: 'Print',
        icon: Printer,
        /**
         * @param {object} ctx - Action context
         * @param {object} ctx.editor - Editor
         * @returns {boolean} Whether it ran
         */
        run: ({ editor }) => {
          printDocument(editor);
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
    value: customToolbarContent,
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

export const CustomToolbar = {
  /**
   * Render story
   * @param {object} args - Story args
   * @returns {TemplateResult} Template
   */
  render: (args) => html`
    <clabs-wysiwyg
      .extensions=${[...allExtensions, Print]}
      .value=${args.value}
      toolbar-size=${args.toolbarSize}></clabs-wysiwyg>
  `,
};
