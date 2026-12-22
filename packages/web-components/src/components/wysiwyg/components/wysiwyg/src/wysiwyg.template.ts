/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { LitElement, html, nothing } from 'lit';
import type { PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';
import type { AnyExtension, Editor } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';
import { createRef, ref } from 'lit/directives/ref.js';
import type { Ref } from 'lit/directives/ref.js';
/* @ts-ignore */
import styles from './wysiwyg.scss?inline';
import { BASE_CLASS } from './constants.js';
import type { ToolbarSize } from './types.js';
import { EditorController, defaultLocalize } from './core/index.js';
import type {
  ActionDescriptor,
  ActionGroup,
  EditorChange,
  HostContext,
} from './core/index.js';
import type { Localize } from './ui/action.js';
import type { ToolbarOverflow } from './ui/toolbar.js';
import './ui/toolbar.js';
import './ui/action.js';
import './ui/menu.js';

// Carbon components
import '@carbon/web-components/es/components/layer/index.js';

/** Event names. Prefixed with the element name, following `cds-*`. */
export const WYSIWYG_EVENTS = {
  change: `${BASE_CLASS}-change`,
  focus: `${BASE_CLASS}-focus`,
  blur: `${BASE_CLASS}-blur`,
  ready: `${BASE_CLASS}-ready`,
} as const;

/**
 * WYSIWYG editor component.
 *
 * The editor lifecycle lives in the framework-free {@link EditorController};
 * this element maps properties onto it and renders the Carbon UI.
 *
 * @fires clabs-wysiwyg-change - Document changed. `detail: { html, json }`
 * @fires clabs-wysiwyg-focus - Editing region gained focus
 * @fires clabs-wysiwyg-blur - Editing region lost focus
 * @fires clabs-wysiwyg-ready - Editor created or recreated. `detail: { editor }`
 * @csspart container - Outer border box
 * @csspart toolbar - Toolbar row
 * @csspart editor - Editing region wrapper
 * @csspart footer - Below the editing region, e.g. attached files
 * @cssprop --clabs-wysiwyg-min-height - Minimum height of the editing region
 * @cssprop --clabs-wysiwyg-max-height - Maximum height before it scrolls
 * @cssprop --clabs-wysiwyg-editor-padding - Padding of the editing region
 */
class Wysiwyg extends LitElement {
  static styles = styles;

  static formAssociated = true;

  /** Content as HTML. Empty string when the document is empty. */
  @property({ type: String })
  value = '';

  /** Tiptap extensions. Changing this recreates the editor and keeps the content. */
  @property({ type: Array })
  extensions: AnyExtension[] = [];

  /**
   * Toolbar group ids to show, in order. Unset shows every group in
   * extension order; an empty array hides the toolbar.
   */
  @property({ type: Array })
  toolbar?: string[];

  /**
   * How the toolbar handles actions that don't fit: `menu` wraps onto at
   * most `toolbar-rows` rows and moves the rest into a More menu; `wrap`
   * wraps onto as many rows as needed.
   */
  @property({ type: String, reflect: true, attribute: 'toolbar-overflow' })
  toolbarOverflow: ToolbarOverflow = 'menu';

  /**
   * Most toolbar rows before actions move into the More menu. Carbon's
   * responsive text toolbar uses up to two.
   */
  @property({ type: Number, reflect: true, attribute: 'toolbar-rows' })
  toolbarRows = 2;

  /** Label overrides keyed by action id, e.g. `{ 'core.bold': 'Fett' }`. */
  @property({ type: Object })
  labels: Record<string, string> = {};

  @property({ type: String, reflect: true, attribute: 'toolbar-size' })
  toolbarSize: ToolbarSize = 'md';

  /** Hides the toolbar and prevents editing. The value is still submitted. */
  @property({ type: Boolean, reflect: true })
  readonly = false;

  /** Prevents editing and interaction. The value is not submitted. */
  @property({ type: Boolean, reflect: true })
  disabled = false;

  /** Shown while the document is empty. */
  @property({ type: String })
  placeholder = '';

  /** Accessible name of the editing region. */
  @property({ type: String })
  label = 'Rich text editor';

  /** Form field name. */
  @property({ type: String, reflect: true })
  name = '';

  /** Fails form validation while the document is empty. */
  @property({ type: Boolean, reflect: true })
  required = false;

  @state()
  private formDisabled = false;

  /** The open context menu: its groups, and the point it opens at. */
  @state()
  private contextMenu: {
    groups: ActionGroup[];
    anchor: { getBoundingClientRect(): DOMRect };
  } | null = null;

  private controller: EditorController | null = null;
  private readonly internals: ElementInternals;
  private defaultValue: string | null = null;
  private editorRef: Ref<HTMLDivElement> = createRef();
  private liveRef: Ref<HTMLDivElement> = createRef();
  /** Resolves labels; replaced when `labels` changes so actions re-render. */
  private localize: Localize = defaultLocalize;

  /** Attaches form internals. */
  constructor() {
    super();
    this.internals = this.attachInternals();
  }

  /**
   * The underlying tiptap editor: an escape hatch, not covered by semver.
   * @returns {Editor | null} Editor, or null before the first render
   */
  get editor(): Editor | null {
    return this.controller?.editor ?? null;
  }

  /** The associated form, if any. */
  get form(): HTMLFormElement | null {
    return this.internals.form;
  }

  /** Current document as tiptap JSON. */
  get json() {
    return this.controller?.getJSON() ?? null;
  }

  /**
   * Replaces the document with tiptap JSON.
   * @param {object} json - tiptap JSON
   */
  set json(json) {
    if (json) {
      this.controller?.setContent(json);
      this.value = this.controller?.getHTML() ?? '';
    }
  }

  /** @returns {boolean} Disabled directly or by an ancestor fieldset */
  private get isDisabled(): boolean {
    return this.disabled || this.formDisabled;
  }

  /** @returns {boolean} Whether the user can edit */
  private get isEditable(): boolean {
    return !this.readonly && !this.isDisabled;
  }

  /**
   * Focuses the editing region.
   * @param {FocusOptions} options - Focus options
   */
  focus(options?: FocusOptions) {
    if (this.editor) {
      this.editor.commands.focus();
    } else {
      super.focus(options);
    }
  }

  /** Removes focus from the editing region. */
  blur() {
    this.editor?.commands.blur();
  }

  /** Recreates the editor when the element is reattached. */
  connectedCallback() {
    super.connectedCallback();
    // Recreate after the element is moved in the DOM.
    if (this.hasUpdated && !this.controller) {
      this.createEditor();
    }
  }

  /** Destroys the editor when the element is removed. */
  disconnectedCallback() {
    super.disconnectedCallback();
    this.controller?.destroy();
    this.controller = null;
  }

  /**
   * Recreates the editor before rendering when extensions change, so toolbars
   * never render against an editor that lacks their commands.
   * @param {PropertyValues} changed - Changed properties
   */
  willUpdate(changed: PropertyValues) {
    if (changed.has('labels')) {
      const labels = this.labels ?? {};
      /**
       * Resolves a label from `labels`, falling back to English.
       * @param {string} id - Action id
       * @param {string} fallback - English default
       * @returns {string} Label
       */
      this.localize = (id, fallback) => labels[id] ?? fallback;
    }
    if (changed.has('extensions')) {
      this.controller?.setExtensions(this.extensions);
    }
  }

  /**
   * Creates the editor on first render, then keeps it in sync with properties.
   * @param {PropertyValues} changed - Changed properties
   */
  updated(changed: PropertyValues) {
    if (!this.controller) {
      this.createEditor();
      return;
    }
    if (changed.has('value')) {
      this.controller.setContent(this.value);
      this.syncForm();
    }
    if (
      changed.has('readonly') ||
      changed.has('disabled') ||
      changed.has('formDisabled') ||
      changed.has('placeholder') ||
      changed.has('label') ||
      changed.has('required')
    ) {
      this.controller.update({
        editable: this.isEditable,
        label: this.label,
        placeholder: this.placeholder,
        required: this.required,
      });
      this.syncForm();
    }
  }

  /** Restores the value the element had when first created. */
  formResetCallback() {
    this.value = this.defaultValue ?? '';
  }

  /**
   * Reflects the disabled state of an ancestor fieldset.
   * @param {boolean} disabled - Whether the form disables the element
   */
  formDisabledCallback(disabled: boolean) {
    this.formDisabled = disabled;
  }

  /**
   * Restores a value after back/forward navigation or autofill.
   * @param {string | File | FormData | null} state - Restored state
   */
  formStateRestoreCallback(state: string | File | FormData | null) {
    if (typeof state === 'string') {
      this.value = state;
    }
  }

  /** Creates the controller and the editor. */
  private createEditor() {
    const element = this.editorRef.value;
    if (!element) {
      return;
    }
    this.defaultValue ??= this.value;
    this.controller = new EditorController({
      element,
      extensions: this.extensions,
      content: this.value,
      host: this.hostContext(),
      editable: this.isEditable,
      label: this.label,
      placeholder: this.placeholder,
      required: this.required,
      /**
       * Handles user edits.
       * @param {EditorChange} change - New content
       */
      onChange: (change) => this.handleChange(change),
      /** Emits focus. */
      onFocus: () => this.emit(WYSIWYG_EVENTS.focus),
      /** Emits blur. */
      onBlur: () => this.emit(WYSIWYG_EVENTS.blur),
      /**
       * Wires up a newly created editor.
       * @param {Editor} editor - New editor
       */
      onReady: (editor) => {
        this.syncForm();
        this.emit(WYSIWYG_EVENTS.ready, { editor });
        this.requestUpdate();
      },
    });
    this.controller.create();
  }

  /**
   * Updates the value and notifies listeners after the user edits.
   * @param {EditorChange} change - New content
   */
  private handleChange(change: EditorChange) {
    this.value = change.html;
    this.syncForm();
    this.emit(WYSIWYG_EVENTS.change, change);
  }

  /**
   * Services the host gives to actions.
   * @returns {HostContext} Host context
   */
  private hostContext(): HostContext {
    return {
      /**
       * Resolves a label through the current `labels`.
       * @param {string} id - Action id
       * @param {string} fallback - English default
       * @returns {string} Label
       */
      localize: (id, fallback) => this.localize(id, fallback),
      /**
       * Announces through the live region.
       * @param {string} message - Message
       */
      announce: (message) => this.announce(message),
      /**
       * Recomputes action state.
       * @param {string[]} [ids] - Actions to recompute, or all
       */
      invalidate: (ids) => {
        this.controller?.store?.refresh(ids);
      },
      /**
       * Dispatches a host event.
       * @param {string} type - Event name suffix
       * @param {object} [detail] - Event detail
       */
      emit: (type, detail) => this.emit(`${BASE_CLASS}-${type}`, detail),
    };
  }

  /**
   * Announces a message through the polite live region.
   * @param {string} message - Message
   */
  private announce(message: string) {
    const region = this.liveRef.value;
    if (!region) {
      return;
    }
    // Clear first so repeating the same message is announced again.
    region.textContent = '';
    queueMicrotask(() => {
      region.textContent = message;
    });
  }

  /**
   * Opens the context menu of the node at the pointer, or at the cursor from
   * the keyboard, when an action names its `context:<node>` surface. Anywhere
   * else the browser's menu opens.
   * @param {MouseEvent} event - `contextmenu`
   */
  private handleContextMenu(event: MouseEvent) {
    const { editor } = this;
    const actions = this.controller?.actions;
    if (!editor || !actions || !this.isEditable) {
      return;
    }
    const { view } = editor;
    const pointer = event.button === 2;
    if (pointer) {
      const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
      const { from, to } = view.state.selection;
      // Keep a selection under the pointer, e.g. cells to merge.
      if (at && (at.pos < from || at.pos > to)) {
        view.dispatch(
          view.state.tr.setSelection(
            TextSelection.near(view.state.doc.resolve(at.pos))
          )
        );
      }
    }
    const groups = ([] as ActionGroup[]).concat(
      ...actions.contextNodes
        .filter((node) => editor.isActive(node))
        .map((node) => actions.groups(`context:${node}`))
    );
    if (!groups.length) {
      return;
    }
    event.preventDefault();
    const caret = view.coordsAtPos(view.state.selection.from);
    const [x, y] = pointer
      ? [event.clientX, event.clientY]
      : [caret.left, caret.bottom];
    this.contextMenu = {
      groups,
      anchor: {
        /** @returns {DOMRect} The point, as an empty rectangle */
        getBoundingClientRect: () => new DOMRect(x, y, 0, 0),
      },
    };
  }

  /**
   * Closes the context menu.
   * @param {boolean} restoreFocus - Return focus to the editing region
   */
  private closeContextMenu(restoreFocus: boolean) {
    this.contextMenu = null;
    if (restoreFocus) {
      this.editor?.commands.focus();
    }
  }

  /**
   * Toolbar groups in extension order, filtered and ordered by `toolbar`.
   * @returns {ActionGroup[]} Groups
   */
  private toolbarGroups(): ActionGroup[] {
    if (this.readonly || (this.toolbar && this.toolbar.length === 0)) {
      return [];
    }
    const groups = this.controller?.actions?.groups('toolbar') ?? [];
    if (!this.toolbar) {
      return groups;
    }
    return this.toolbar
      .map((id) => groups.find((group) => group.id === id))
      .filter((group): group is ActionGroup => !!group);
  }

  /** Updates the submitted value and validity. */
  private syncForm() {
    const empty = this.controller?.isEmpty ?? !this.value;
    this.internals.setFormValue(empty ? '' : this.value, this.value);
    if (this.required && empty) {
      this.internals.setValidity(
        { valueMissing: true },
        'Fill in this field.',
        this.editor?.view.dom
      );
    } else {
      this.internals.setValidity({});
    }
  }

  /**
   * Dispatches a bubbling, composed event.
   * @param {string} type - Event type
   * @param {object} detail - Event detail
   */
  private emit(type: string, detail?: object) {
    this.dispatchEvent(
      new CustomEvent(type, { detail, bubbles: true, composed: true })
    );
  }

  /**
   * Renders the toolbar and the editing region.
   * @returns {TemplateResult} Template
   */
  render() {
    const groups = this.toolbarGroups();
    const footer = (this.controller?.actions?.groups('footer') ?? []).reduce<
      ActionDescriptor[]
    >((all, group) => [...all, ...group.actions], []);
    return html`
      <cds-layer>
        <div class="${BASE_CLASS}__container" part="container">
          ${groups.length
            ? html`<clabs-wysiwyg-toolbar
                class="${BASE_CLASS}__toolbar"
                part="toolbar"
                data-floating-menu-container
                ?inert=${this.isDisabled}
                .groups=${groups}
                .store=${this.controller?.store ?? null}
                .localize=${this.localize}
                size=${this.toolbarSize}
                overflow=${this.toolbarOverflow}
                rows=${this.toolbarRows}></clabs-wysiwyg-toolbar>`
            : nothing}
          <cds-layer>
            <div
              class="${BASE_CLASS}__editor"
              part="editor"
              @contextmenu=${this.handleContextMenu}
              ${ref(this.editorRef)}></div>
            ${footer.length
              ? html`<div class="${BASE_CLASS}__footer" part="footer">
                  ${footer.map(
                    (action) =>
                      html`<clabs-wysiwyg-action
                        .action=${action}
                        .store=${this.controller?.store ?? null}
                        .localize=${this.localize}
                        size=${this.toolbarSize}></clabs-wysiwyg-action>`
                  )}
                </div>`
              : nothing}
          </cds-layer>
        </div>
      </cds-layer>
      ${this.contextMenu
        ? html`<clabs-wysiwyg-menu
            open
            .groups=${this.contextMenu.groups}
            .anchor=${this.contextMenu.anchor}
            .store=${this.controller?.store ?? null}
            .localize=${this.localize}
            .size=${this.toolbarSize}
            .label=${this.localize('core.context-menu', 'Context menu')}
            .onRun=${() => this.closeContextMenu(false)}
            .onClose=${(restoreFocus: boolean) =>
              this.closeContextMenu(restoreFocus)}></clabs-wysiwyg-menu>`
        : nothing}
      <div
        class="${BASE_CLASS}__live"
        role="status"
        aria-live="polite"
        ${ref(this.liveRef)}></div>
    `;
  }
}

export default Wysiwyg;
