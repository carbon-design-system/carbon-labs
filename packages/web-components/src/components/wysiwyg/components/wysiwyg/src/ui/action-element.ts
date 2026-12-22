/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { LitElement } from 'lit';
import type { PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import type { ToolbarSize } from '../types.js';
import { defaultLocalize, iconOf } from '../core/index.js';
import type {
  ActionDescriptor,
  ActionState,
  StateStore,
} from '../core/index.js';

export type Localize = (id: string, fallback: string) => string;

const IS_MAC =
  typeof navigator !== 'undefined' &&
  /Mac|iP(hone|ad)/.test(navigator.platform);

/** Mac symbols for modifier keys. */
const MAC_SYMBOLS: Record<string, string> = {
  Mod: '⌘',
  Shift: '⇧',
  Alt: '⌥',
  Ctrl: '⌃',
};

/**
 * Formats a tiptap shortcut for display. On a Mac, shortcuts with ⌘ use
 * symbols run together (`Mod-Shift-8` → `⌘⇧8`); other shortcuts, and all
 * shortcuts elsewhere, use key names joined with `+` (`Shift-Tab` →
 * `Shift+Tab`, `Mod-Shift-8` → `Ctrl+Shift+8`).
 * @param {string} shortcut - Shortcut, e.g. `Mod-Shift-z`
 * @param {boolean} [mac] - Format for a Mac; defaults to the current platform
 * @returns {string} Human-readable shortcut
 */
export const formatShortcut = (shortcut: string, mac = IS_MAC): string => {
  const keys = shortcut
    .split('-')
    .map((key) => (key.length === 1 ? key.toUpperCase() : key));
  if (mac && keys.includes('Mod')) {
    return keys.map((key) => MAC_SYMBOLS[key] ?? key).join('');
  }
  return keys.map((key) => (key === 'Mod' ? 'Ctrl' : key)).join('+');
};

/**
 * Base class for elements that render one action, including the elements
 * named by `custom` actions. Subscribes to the action's state, re-renders
 * only when it changes, and renders into light DOM so the surrounding roving
 * tabindex and the host's styles reach its controls.
 */
export class ActionElement extends LitElement {
  /** Action to render. */
  @property({ attribute: false })
  action!: ActionDescriptor;

  /** Store providing this action's state. */
  @property({ attribute: false })
  store: StateStore | null = null;

  /** Resolves labels by action id. */
  @property({ attribute: false })
  localize: Localize = defaultLocalize;

  @property({ type: String, reflect: true })
  size: ToolbarSize = 'md';

  /** Called after the action runs, e.g. to close a containing menu. */
  @property({ attribute: false })
  onDone?: () => void;

  /**
   * Renders the control itself rather than a trigger for it, e.g. the field
   * of an `input` action shown from the overflow menu.
   */
  @property({ type: Boolean, reflect: true })
  inline = false;

  /** Current state of the action. */
  protected state: ActionState = {
    active: false,
    enabled: false,
    value: null,
    reveal: false,
  };
  private unsubscribe?: () => void;

  /** @returns {this} Renders into light DOM */
  createRenderRoot() {
    return this;
  }

  /** Subscribes again after being reattached. */
  connectedCallback() {
    super.connectedCallback();
    if (this.hasUpdated) {
      this.subscribe();
    }
  }

  /** Stops listening for state changes. */
  disconnectedCallback() {
    super.disconnectedCallback();
    this.unsubscribe?.();
    this.unsubscribe = undefined;
  }

  /**
   * Subscribes when the store or action changes.
   * @param {PropertyValues} changed - Changed properties
   */
  willUpdate(changed: PropertyValues) {
    if (changed.has('store') || changed.has('action')) {
      this.subscribe();
    }
    if (changed.has('action') && this.action) {
      this.dataset.action = this.action.id;
    }
  }

  /** Reads current state and listens for changes to this action only. */
  private subscribe() {
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    if (!this.store || !this.action) {
      return;
    }
    this.state = this.store.get(this.action.id);
    this.unsubscribe = this.store.subscribe(this.action.id, (state) => {
      this.state = state;
      this.requestUpdate();
    });
  }

  /** @returns {string} Localized label */
  protected get label(): string {
    return this.localize(this.action.id, this.action.label);
  }

  /** @returns {unknown} Icon for the current state */
  protected get icon(): unknown {
    return iconOf(this.action, this.state);
  }

  /** @returns {string} Tooltip text, with the shortcut if any */
  protected get tooltip(): string {
    const { shortcut } = this.action;
    return shortcut
      ? `${this.label} (${formatShortcut(shortcut)})`
      : this.label;
  }

  /**
   * Runs the action and, unless `done` is false, notifies the container so
   * it can close, e.g. a menu.
   * @param {unknown} [value] - Value for `select`, `input` or `custom`
   * @param {boolean} [done] - Whether the interaction is finished. Pass
   *   false while the user keeps working in this control, e.g. typing.
   * @returns {boolean} Whether it ran
   */
  protected run(value?: unknown, done = true): boolean {
    const ran = this.store?.run(this.action.id, value) ?? false;
    if (done) {
      this.onDone?.();
    }
    return ran;
  }
}
