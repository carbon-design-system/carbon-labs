/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { html } from 'lit';
import '../components/wysiwyg/wysiwyg';
import { demoContent, allExtensions } from './story-helpers.js';
import '@carbon/web-components/es/components/button/index.js';

/**
 * WYSIWYG Editor component built with TipTap
 */
export default {
  title: 'Components/Wysiwyg',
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
    readonly: {
      control: 'boolean',
      description: 'Hides the toolbar and prevents editing',
    },
    disabled: {
      control: 'boolean',
      description: 'Prevents editing and interaction',
    },
    placeholder: {
      control: 'text',
      description: 'Shown while the document is empty',
    },
  },
  args: {
    toolbarSize: 'md',
    value: demoContent,
    readonly: false,
    disabled: false,
    placeholder: 'Start writing…',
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

/**
 * Logs host events.
 * @param {CustomEvent} e - Event
 */
const log = (e) => console.log(e.type, e.detail);

/**
 * Every extension and every optional control.
 */
export const Default = {
  /**
   * Render the WYSIWYG editor with every extension
   * @param {object} args - Story arguments
   * @returns {TemplateResult} Template result
   */
  render: (args) => {
    return html`
      <clabs-wysiwyg
        .extensions=${allExtensions}
        @clabs-wysiwyg-attachments-change=${log}
        .value=${args.value}
        ?readonly=${args.readonly}
        ?disabled=${args.disabled}
        placeholder=${args.placeholder}
        @clabs-wysiwyg-change=${(e) => {
          console.log('clabs-wysiwyg-change', e.detail);
        }}
        toolbar-size=${args.toolbarSize}>
      </clabs-wysiwyg>
    `;
  },
};

/**
 * Editor without toolbar - extensions are used but toolbar is hidden
 */
export const NoToolbar = {
  /**
   * Render the WYSIWYG editor without toolbar
   * @param {object} args - Story arguments
   * @returns {TemplateResult} Template result
   */
  render: (args) => html`
    <clabs-wysiwyg
      .extensions=${allExtensions}
      .toolbar=${[]}
      .value=${args.value}
      @clabs-wysiwyg-change=${(e) => {
        console.log('clabs-wysiwyg-change', e.detail);
      }}
      toolbar-size=${args.toolbarSize}>
    </clabs-wysiwyg>
  `,
};
