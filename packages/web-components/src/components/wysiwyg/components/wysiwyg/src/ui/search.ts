/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { html, nothing } from 'lit';
import { customElement } from 'lit/decorators.js';
import { createRef, ref } from 'lit/directives/ref.js';
import { settings } from '@carbon-labs/utilities';
import '@carbon/web-components/es/components/search/index.js';
import '@carbon/web-components/es/components/tag/index.js';
import { BASE_CLASS } from '../constants.js';
import { ActionElement } from './action-element.js';

const { stablePrefix: clabsPrefix } = settings;

/** Value of the `core.search` action. */
export interface SearchValue {
  term: string;
  count: number;
  /** Increments each time the search field is asked to take focus. */
  focus: number;
}

type SearchField = HTMLElement & { value: string };

/**
 * Search field for the `core.search` action: always shown as a field in the
 * toolbar, never collapsed into a button.
 *
 * - Matches are highlighted and counted in a tag inside the search bar;
 *   dismissing the tag clears the search. The tag is out of the tab order:
 *   keyboard users clear with the field's close button or Escape, and the
 *   toolbar keeps a single tab stop.
 * - The field's close button clears the search. The search stays while the
 *   user edits the text, so matches stay highlighted.
 */
@customElement(`${clabsPrefix}-wysiwyg-search`)
export class WysiwygSearch extends ActionElement {
  private field = createRef<SearchField>();
  private focusSeen = -1;

  /** @returns {SearchValue} Current search */
  private get search(): SearchValue {
    return (
      (this.state.value as SearchValue) ?? { term: '', count: 0, focus: 0 }
    );
  }

  /** Focuses the field when shown from the overflow menu. */
  firstUpdated() {
    if (this.inline) {
      requestAnimationFrame(() => this.field.value?.focus());
    }
  }

  /** Focuses the field when the search shortcut asks for it. */
  updated() {
    const { focus } = this.search;
    if (this.focusSeen >= 0 && focus > this.focusSeen) {
      this.field.value?.focus();
    }
    this.focusSeen = focus;
  }

  /** Clears the search; closes it when shown from the overflow menu. */
  private clear() {
    if (this.search.term) {
      this.run('', false);
    }
    if (this.field.value) {
      this.field.value.value = '';
    }
    if (this.inline) {
      this.onDone?.();
    }
  }

  /**
   * Clears when the field's close button is pressed.
   * @param {Event} event - Click event
   */
  private handleClick(event: Event) {
    const closing = event
      .composedPath()
      .some((node) =>
        (node as Element).classList?.contains('cds--search-close')
      );
    if (closing) {
      // Let the field clear itself first.
      queueMicrotask(() => this.clear());
    }
  }

  /** @returns {unknown} Search field */
  render() {
    if (!this.action) {
      return nothing;
    }
    const { term, count } = this.search;
    // Styles pad the input so typed text stays clear of the count.
    this.toggleAttribute('counting', !!term);
    return html`
      <cds-search
        ${ref(this.field)}
        class="${BASE_CLASS}__search"
        size=${this.size}
        placeholder=${this.label}
        label-text=${this.label}
        close-button-label-text=${this.localize(
          'core.search-clear',
          'Clear search input'
        )}
        .value=${term}
        @click=${this.handleClick}
        @input=${(e: Event) =>
          this.run((e.currentTarget as SearchField).value, false)}>
      </cds-search>
      ${term
        ? html`<cds-dismissible-tag
            class="${BASE_CLASS}__search-count"
            tabindex="-1"
            size=${this.size}
            type="high-contrast"
            text=${String(count)}
            dismiss-tooltip-label=${this.localize(
              'core.search-clear-results',
              'Clear results'
            )}
            @cds-dismissible-tag-beingclosed=${(e: Event) => {
              e.preventDefault();
              this.run('', false);
              this.field.value?.focus();
            }}></cds-dismissible-tag>`
        : nothing}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'clabs-wysiwyg-search': WysiwygSearch;
  }
}
