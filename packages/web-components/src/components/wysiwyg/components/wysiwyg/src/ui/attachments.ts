/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { html, nothing } from 'lit';
import { customElement } from 'lit/decorators.js';
import { settings } from '@carbon-labs/utilities';
import '@carbon/web-components/es/components/file-uploader/index.js';
import { BASE_CLASS } from '../constants.js';
import { ActionElement } from './action-element.js';

const { stablePrefix: clabsPrefix } = settings;

/**
 * Lists attached files below the editing region, at its bottom left, each
 * with a close button that removes it. Renders the `core.attachments`
 * action, whose value is the list of files.
 */
@customElement(`${clabsPrefix}-wysiwyg-attachments`)
export class WysiwygAttachments extends ActionElement {
  /** @returns {unknown} Attached files */
  render() {
    const files = (this.state.value as File[] | null) ?? [];
    if (!this.action || !files.length) {
      return nothing;
    }
    const remove = this.localize('core.remove-file', 'Remove file');
    return html`
      <ul class="${BASE_CLASS}__attachments" aria-label=${this.label}>
        ${files.map(
          (file) => html`
            <li>
              <cds-file-uploader-item
                size=${this.size}
                state=${this.state.enabled ? 'edit' : 'complete'}
                icon-description=${`${remove} ${file.name}`}
                @cds-file-uploader-item-beingdeleted=${(e: Event) => {
                  e.preventDefault();
                  this.run({ remove: file }, false);
                }}
                >${file.name}</cds-file-uploader-item
              >
            </li>
          `
        )}
      </ul>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'clabs-wysiwyg-attachments': WysiwygAttachments;
  }
}
