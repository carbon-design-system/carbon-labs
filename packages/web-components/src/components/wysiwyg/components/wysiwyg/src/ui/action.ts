/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { createRef, ref } from 'lit/directives/ref.js';
import { settings } from '@carbon-labs/utilities';
import '@carbon/web-components/es/components/dropdown/index.js';
import '@carbon/web-components/es/components/icon-button/index.js';
import '@carbon/web-components/es/components/popover/index.js';
import '@carbon/web-components/es/components/text-input/index.js';
import '@carbon-labs/wc-style-picker/es/index.js';
import { iconLoader } from '@carbon/web-components/es/globals/internal/icon-loader.js';
import Close from '@carbon/icons/es/close/16.js';
import { BASE_CLASS } from '../constants.js';
import { ActionElement } from './action-element.js';
import { iconButton, viewportBoundary } from './button-helper.js';
import './menu.js';
import '../roving-tabindex.js';

const { stablePrefix: clabsPrefix } = settings;

export { formatShortcut } from './action-element.js';
export type { Localize } from './action-element.js';

/**
 * Renders one action by its kind.
 */
@customElement(`${clabsPrefix}-wysiwyg-action`)
export class WysiwygAction extends ActionElement {
  /** Whether the menu or the field of an `input` action is open. */
  @state()
  private expanded = false;

  /** Whether the field was opened by `reveal` rather than by the user. */
  private revealed = false;
  private trigger?: HTMLElement | null;
  private field = createRef<HTMLElement & { value: string }>();
  private customElement?: HTMLElement & Record<string, unknown>;

  /**
   * Opens or closes the menu or field.
   * @param {boolean} open - Whether to open
   * @param {object} [options] - Options
   * @param {boolean} [options.focus] - Move focus into the field
   * @param {boolean} [options.restoreFocus] - Return focus to the trigger
   */
  private setExpanded(
    open: boolean,
    { focus = true, restoreFocus = false } = {}
  ) {
    if (open === this.expanded) {
      return;
    }
    this.trigger = this.querySelector<HTMLElement>(':scope cds-icon-button');
    this.expanded = open;
    if (open && this.action.presentation === 'picker') {
      this.updateComplete.then(() => this.focusPicker());
    }
    this.revealed = open && !focus;
    if (open && this.action.kind === 'input') {
      this.updateComplete.then(() => {
        const field = this.field.value;
        if (field) {
          field.value = String(this.state.value ?? '');
          if (focus) {
            requestAnimationFrame(() => field.focus());
          }
        }
      });
    }
    if (!open && restoreFocus) {
      this.trigger?.focus();
    }
  }

  /** Focuses the picker's selected option, or its first, once shown. */
  private async focusPicker() {
    type Updating = HTMLElement & { updateComplete?: Promise<unknown> };
    const picker = this.querySelector<Updating>('clabs-style-picker');
    await picker?.updateComplete;
    await picker?.shadowRoot?.querySelector<Updating>('cds-popover')
      ?.updateComplete;
    (
      this.querySelector<HTMLElement>('clabs-style-picker-option[selected]') ??
      this.querySelector<HTMLElement>('clabs-style-picker-option')
    )?.focus();
  }

  /** Fills and focuses an inline field, e.g. one pinned from the More menu. */
  firstUpdated() {
    if (this.inline && this.action?.kind === 'input') {
      const field = this.field.value;
      if (field) {
        field.value = String(this.state.value ?? '');
        // After the menu that pinned it has restored focus.
        requestAnimationFrame(() => field.focus());
      }
    }
  }

  /** Opens or closes the field of an `input` action as `reveal` changes. */
  updated() {
    if (this.action?.kind !== 'input' || this.inline) {
      return;
    }
    const { reveal } = this.state;
    if (reveal && !this.expanded && !this.dismissedReveal) {
      this.setExpanded(true, { focus: false });
    } else if (!reveal) {
      this.dismissedReveal = false;
      const focused = this.field.value?.matches(':focus-within');
      if (this.expanded && this.revealed && !focused) {
        this.setExpanded(false);
      }
    }
  }

  /** Set when the user closes a revealed field, until `reveal` resets. */
  private dismissedReveal = false;

  /** @returns {unknown} Template for the action's kind */
  render() {
    if (!this.action) {
      return nothing;
    }
    switch (this.action.kind) {
      case 'select':
        return this.renderSelect();
      case 'menu':
        return this.renderMenu();
      case 'input':
        return this.inline ? this.renderField() : this.renderInput();
      case 'custom':
        return this.renderCustom();
      default:
        return iconButton(this.icon, () => this.run(), this.size, {
          tooltip: this.tooltip,
          kind: this.action.kind === 'danger' ? 'danger-ghost' : 'ghost',
          disabled: !this.state.enabled,
          selected: this.action.kind === 'toggle' && this.state.active,
        });
    }
  }

  /** @returns {unknown} Dropdown for `select` actions */
  private renderSelect() {
    return html`
      <cds-dropdown
        class="${BASE_CLASS}__select"
        label=${this.label}
        hide-label
        title-text=${this.label}
        .size=${this.size as any}
        .value=${String(this.state.value ?? '')}
        ?disabled=${!this.state.enabled}
        @cds-dropdown-selected=${(e: CustomEvent) =>
          this.run(e.detail.item.value)}>
        ${(this.action.options ?? []).map(
          (option) => html`
            <cds-dropdown-item value=${option.value}>
              ${this.localize(
                `${this.action.id}.${option.value}`,
                option.label
              )}
            </cds-dropdown-item>
          `
        )}
      </cds-dropdown>
    `;
  }

  /** @returns {unknown} Trigger and Carbon menu of child actions */
  private renderMenu() {
    if (this.action.presentation === 'picker') {
      return this.renderPicker();
    }
    return html`
      ${iconButton(
        this.icon,
        () => this.setExpanded(!this.expanded, { restoreFocus: true }),
        this.size,
        {
          tooltip: this.tooltip,
          caret: true,
          disabled: !this.state.enabled,
          selected: this.state.active,
          /**
           * Keeps focus while the menu is open, so a click toggles it closed.
           * @param {MouseEvent} e - Mouse down
           * @returns {unknown} Nothing useful
           */
          onMouseDown: (e: MouseEvent) => this.expanded && e.preventDefault(),
        }
      )}
      <clabs-wysiwyg-menu
        .groups=${[{ id: this.action.id, actions: this.action.children ?? [] }]}
        .store=${this.store}
        .localize=${this.localize}
        .size=${this.size}
        .label=${this.label}
        .open=${this.expanded}
        .anchor=${this.trigger}
        .onRun=${() => this.onDone?.()}
        .onClose=${(restoreFocus: boolean) =>
          this.setExpanded(false, { restoreFocus })}></clabs-wysiwyg-menu>
    `;
  }

  /**
   * Trigger and a Carbon Labs style picker of the children: color swatches
   * for children with a `color`, icons otherwise. Escape or Tab closes it.
   * @returns {unknown} Style picker
   */
  private renderPicker() {
    const children = this.action.children ?? [];
    return html`
      <clabs-style-picker
        align="bottom-start"
        autoalign
        heading=${this.label}
        ?open=${this.expanded}
        @clabs-style-picker-close=${() => (this.expanded = false)}
        @clabs-style-picker-option-select=${(e: CustomEvent) => {
          this.store?.run(e.detail.value);
          this.setExpanded(false, { restoreFocus: true });
          this.onDone?.();
        }}
        @keydown=${(e: KeyboardEvent) => {
          if (e.key === 'Escape' && this.expanded) {
            e.stopPropagation();
            this.setExpanded(false, { restoreFocus: true });
          }
        }}
        @focusout=${(e: FocusEvent) => {
          const to = e.relatedTarget as Node | null;
          // Tab out closes it; a press elsewhere is the picker's own job.
          if (to && !(e.currentTarget as Node).contains(to)) {
            this.setExpanded(false);
          }
        }}>
        ${iconButton(
          this.icon,
          () => this.setExpanded(!this.expanded, { restoreFocus: true }),
          this.size,
          {
            tooltip: this.tooltip,
            caret: true,
            disabled: !this.state.enabled,
            selected: this.state.active,
            slot: 'trigger',
            iconUnfocusable: true,
          }
        )}
        <clabs-style-picker-section>
          ${children.map((child) => {
            const label = this.localize(child.id, child.label);
            return html`
              <clabs-style-picker-option
                value=${child.id}
                label=${label}
                ?selected=${!!this.store?.get(child.id)?.active}>
                ${child.color
                  ? html`<clabs-style-picker-color
                      color=${child.color}
                      label=${label}></clabs-style-picker-color>`
                  : html`<clabs-style-picker-icon
                      >${iconLoader(child.icon as any)}</clabs-style-picker-icon
                    >`}
              </clabs-style-picker-option>
            `;
          })}
        </clabs-style-picker-section>
      </clabs-style-picker>
    `;
  }

  /**
   * Runs the action with the field's text. An empty field runs it with an
   * empty string, e.g. to remove a link.
   */
  private apply() {
    const text = this.field.value?.value.trim() ?? '';
    // Keep the field open when the text is rejected, e.g. an invalid URL.
    if (this.store?.run(this.action.id, text)) {
      // The applied selection would reveal the field again at once; wait
      // until the selection moves.
      this.dismissedReveal = true;
      this.setExpanded(false);
      this.onDone?.();
    }
  }

  /** Closes the field without applying it. */
  private dismiss() {
    if (this.revealed) {
      this.dismissedReveal = true;
    }
    if (this.inline) {
      this.onDone?.();
    } else {
      this.setExpanded(false, { restoreFocus: true });
    }
  }

  /** @returns {unknown} Field, apply button, extra buttons and close button */
  private renderField() {
    const { id, placeholder = '' } = this.action;
    return html`
      <clabs-roving-tabindex
        class="${BASE_CLASS}__field"
        @keydown=${(e: KeyboardEvent) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            this.dismiss();
          }
        }}>
        <cds-text-input
          ${ref(this.field)}
          hide-label
          label=${this.label}
          placeholder=${this.localize(`${id}.placeholder`, placeholder)}
          .size=${this.size as any}
          .value=${String(this.state.value ?? '')}
          @keydown=${(e: KeyboardEvent) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              this.apply();
            }
          }}></cds-text-input>
        ${iconButton(this.icon, () => this.apply(), this.size, {
          tooltip: this.label,
        })}
        ${(this.action.children ?? []).map(
          (child) => html`
            <clabs-wysiwyg-action
              .action=${child}
              .store=${this.store}
              .localize=${this.localize}
              .onDone=${() => this.setExpanded(false)}
              size=${this.size}></clabs-wysiwyg-action>
          `
        )}
        ${iconButton(Close, () => this.dismiss(), this.size, {
          tooltip: this.localize('core.close', 'Close'),
        })}
      </clabs-roving-tabindex>
    `;
  }

  /** @returns {unknown} Trigger and popover with the field of `input` actions */
  private renderInput() {
    return html`
      <cds-popover
        align="bottom-start"
        autoalign
        .dropShadow=${false}
        autoalign-boundary=${viewportBoundary()}
        .open=${this.expanded}
        @cds-popover-closed=${() => {
          if (this.revealed) {
            this.dismissedReveal = true;
          }
          this.expanded = false;
        }}>
        ${iconButton(
          this.icon,
          () => this.setExpanded(!this.expanded, { restoreFocus: true }),
          this.size,
          {
            tooltip: this.tooltip,
            disabled: !this.state.enabled,
            selected: this.state.active,
          }
        )}
        <cds-popover-content
          class="${BASE_CLASS}__popover ${BASE_CLASS}__popover--input"
          slot="content">
          ${this.renderField()}
        </cds-popover-content>
      </cds-popover>
    `;
  }

  /** @returns {unknown} The extension's own element for `custom` actions */
  private renderCustom() {
    const tag = this.action.element;
    if (!tag) {
      return nothing;
    }
    if (this.customElement?.localName !== tag) {
      this.customElement = document.createElement(tag) as HTMLElement &
        Record<string, unknown>;
    }
    Object.assign(this.customElement, {
      action: this.action,
      store: this.store,
      localize: this.localize,
      size: this.size,
      inline: this.inline,
      onDone: this.onDone,
    });
    return this.customElement;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'clabs-wysiwyg-action': WysiwygAction;
  }
}
