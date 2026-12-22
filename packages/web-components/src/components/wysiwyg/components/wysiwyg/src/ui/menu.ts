/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { LitElement, html, nothing } from 'lit';
import type { PropertyValues, TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { settings } from '@carbon-labs/utilities';
import { iconLoader } from '@carbon/web-components/es/globals/internal/icon-loader.js';
import '@carbon/web-components/es/components/menu/index.js';
import type { ToolbarSize } from '../types.js';
import { defaultLocalize, iconOf } from '../core/index.js';
import type { ActionDescriptor, StateStore } from '../core/index.js';
import { formatShortcut } from './action-element.js';
import type { Localize } from './action-element.js';
import { buildMenu, sectionsOf } from './menu-tree.js';
import type { MenuEntry, MenuGroup } from './menu-tree.js';

const { stablePrefix: clabsPrefix } = settings;

/**
 * Collects the ids of actions and their descendants.
 * @param {ActionDescriptor[]} actions - Actions
 * @returns {string[]} Ids
 */
const idsOf = (actions: ActionDescriptor[]): string[] =>
  actions.reduce<string[]>(
    (ids, action) => [...ids, action.id, ...idsOf(action.children ?? [])],
    []
  );

/** Carbon's menu, as far as its selectable-items flag goes. */
interface MenuHost extends HTMLElement {
  context?: { hasSelectableItems?: boolean; [key: string]: unknown };
  updateComplete?: Promise<unknown>;
  requestUpdate?: () => void;
}

/**
 * Sets a menu's selectable-items flag from its own items. `updateFromChild`
 * becomes a no-op so nested items can't set it again.
 * @param {MenuHost} menu - Carbon menu
 * @param {Element[]} items - The menu's own items
 */
function setSelectable(menu: MenuHost, items: Element[]) {
  const has = items.some((item) =>
    item.matches('cds-menu-item-selectable, cds-menu-item-radio-group')
  );
  const { context } = menu;
  if (
    !context ||
    (context.hasSelectableItems === has && context.updateFromChild === ignore)
  ) {
    return;
  }
  menu.context = {
    ...context,
    hasSelectableItems: has,
    updateFromChild: ignore,
  };
  // `context` isn't a reactive property, so the class wouldn't change.
  menu.requestUpdate?.();
}

/** Ignores updates from nested items. */
function ignore() {}

/** The parts of Carbon's menu item this menu reads and closes. */
interface SubmenuItem extends HTMLElement {
  hasSubmenu?: boolean;
  submenuOpen?: boolean;
}

/**
 * A Carbon menu of actions: vertical, navigated with the Up and Down arrow
 * keys, opened and activated with Enter, closed with Escape. Renders into
 * light DOM so the host's styles reach it, and re-renders when the state of
 * any action it lists changes.
 *
 * - `button` and `danger` actions become menu items
 * - `toggle` actions become selectable items, checked while active
 * - `menu` and `select` actions open submenus
 * - `input` and `custom` actions call `onPin`, so the surface can show
 *   the control itself
 *
 * With `fold`, as in the More menu, the menu follows Carbon's limits (see
 * `buildMenu`): at most 12 entries and one submenu level, runs of plain
 * actions folding into labelled submenus.
 */
@customElement(`${clabsPrefix}-wysiwyg-menu`)
export class WysiwygMenu extends LitElement {
  /** Groups of actions, in order, separated by dividers. */
  @property({ attribute: false })
  groups: MenuGroup[] = [];

  /** Whether runs of plain actions may fold into labelled submenus. */
  @property({ type: Boolean })
  fold = false;

  @property({ attribute: false })
  store: StateStore | null = null;

  @property({ attribute: false })
  localize: Localize = defaultLocalize;

  @property({ type: String })
  size: ToolbarSize = 'md';

  /** Accessible name of the menu. */
  @property({ type: String })
  label = '';

  @property({ type: Boolean })
  open = false;

  /** What the menu opens below: an element, or a point for a context menu. */
  @property({ attribute: false })
  anchor?: Element | { getBoundingClientRect(): DOMRect } | null;

  /** Called after an action runs. */
  @property({ attribute: false })
  onRun?: (action: ActionDescriptor) => void;

  /** Called for `input` and `custom` actions, which can't render as items. */
  @property({ attribute: false })
  onPin?: (action: ActionDescriptor) => void;

  /** Called when the menu asks to close; restore focus when `true`. */
  @property({ attribute: false })
  onClose?: (restoreFocus: boolean) => void;

  private unsubscribers: Array<() => void> = [];

  /** Set while a pointer is pressed inside the menu. */
  private pressed = false;

  /** The last press was a touch or pen, not a mouse. */
  private touch = false;

  /** Focus left the menu for nowhere (`relatedTarget` null). */
  private lostFocus = false;

  /**
   * Notes a press inside the menu. iOS Safari doesn't focus a tapped menu
   * item: the focused item blurs with no `relatedTarget`, and Carbon would
   * close the whole menu before a submenu opens. A press outside an open
   * submenu, and outside the item that opened it, closes that submenu.
   * @param {PointerEvent} event - `pointerdown`
   */
  private readonly handlePointerDown = (event: PointerEvent) => {
    this.pressed = true;
    this.touch = event.pointerType !== 'mouse';
    const path = event.composedPath();
    this.querySelectorAll<SubmenuItem>('cds-menu-item').forEach((item) => {
      if (item.submenuOpen && !path.includes(item)) {
        item.submenuOpen = false;
      }
    });
  };

  /**
   * Stops Carbon's hover intent after a touch. iOS sends hover events before
   * the click and waits to see what they change: the submenu opened by hover
   * covers the menu, and the click lands on whatever option is now under the
   * finger. After a touch, submenus open on the click instead.
   * @param {MouseEvent} event - `mouseenter` or `mouseleave`
   */
  private readonly handleHover = (event: MouseEvent) => {
    if (this.touch) {
      event.stopPropagation();
    }
  };

  /**
   * After a touch, opening a submenu closes its siblings' submenus, which
   * hover would otherwise have closed.
   * @param {MouseEvent} event - `click`
   */
  private readonly handleClick = (event: MouseEvent) => {
    if (!this.touch) {
      return;
    }
    const item = event
      .composedPath()
      .find((node) => (node as Element).tagName === 'CDS-MENU-ITEM') as
      | SubmenuItem
      | undefined;
    if (!item?.hasSubmenu) {
      return;
    }
    Array.from(item.parentElement?.children ?? []).forEach((sibling) => {
      if (sibling !== item && (sibling as SubmenuItem).submenuOpen) {
        (sibling as SubmenuItem).submenuOpen = false;
      }
    });
  };

  /** Clears the press once its click has been handled. */
  private readonly handlePointerUp = () => {
    setTimeout(() => {
      this.pressed = false;
    });
  };

  /**
   * Remembers whether focus left for nowhere, before Carbon's own handler.
   * @param {FocusEvent} event - `focusout`
   */
  private readonly handleFocusOut = (event: FocusEvent) => {
    this.lostFocus = !event.relatedTarget;
  };

  /**
   * Closes on a press outside the menu and its anchor: once focus has left
   * for nowhere, `focusout` can no longer tell.
   * @param {Event} event - `pointerdown`
   */
  private readonly handleOutsidePress = (event: Event) => {
    const path = event.composedPath();
    if (
      this.open &&
      !path.includes(this) &&
      !(this.anchor && path.includes(this.anchor as EventTarget))
    ) {
      this.onClose?.(false);
    }
  };

  /** @returns {this} Renders into light DOM */
  createRenderRoot() {
    return this;
  }

  /** Stops listening for state changes. */
  disconnectedCallback() {
    super.disconnectedCallback();
    this.unsubscribe();
    document.removeEventListener('pointerdown', this.handleOutsidePress, true);
  }

  /** Subscribes again after being reattached. */
  connectedCallback() {
    super.connectedCallback();
    this.addEventListener('pointerdown', this.handlePointerDown, true);
    this.addEventListener('pointerup', this.handlePointerUp, true);
    this.addEventListener('pointercancel', this.handlePointerUp, true);
    this.addEventListener('focusout', this.handleFocusOut, true);
    this.addEventListener('mouseenter', this.handleHover, true);
    this.addEventListener('mouseleave', this.handleHover, true);
    this.addEventListener('click', this.handleClick, true);
    if (this.hasUpdated) {
      this.subscribe();
    }
  }

  /**
   * Subscribes to the listed actions when they change.
   * @param {PropertyValues} changed - Changed properties
   */
  willUpdate(changed: PropertyValues) {
    if (changed.has('groups') || changed.has('store')) {
      this.subscribe();
    }
  }

  /** Stops listening. */
  private unsubscribe() {
    this.unsubscribers.forEach((unsubscribe) => unsubscribe());
    this.unsubscribers = [];
  }

  /**
   * Fixes each menu's checkmark column once Carbon's items have rendered.
   * @param {PropertyValues} changed - Changed properties
   */
  updated(changed: PropertyValues) {
    super.updated(changed);
    this.syncSelectableColumns();
    if (changed.has('open')) {
      document[this.open ? 'addEventListener' : 'removeEventListener'](
        'pointerdown',
        this.handleOutsidePress,
        true
      );
    }
  }

  /**
   * Carbon reserves a checkmark column in a menu when any selectable item
   * reports itself through the shared menu context. Submenus copy the root
   * menu's `updateFromChild`, so a selectable item three levels down marks
   * the root menu too and every item there gets an empty column. This sets
   * the flag on each menu from its own items instead.
   */
  private async syncSelectableColumns() {
    const root = this.querySelector('cds-menu') as MenuHost | null;
    if (!root) {
      return;
    }
    const parents = Array.from(root.querySelectorAll('cds-menu-item')).filter(
      (item) => item.querySelector(':scope > [slot="submenu"]')
    );
    const items = Array.from(
      root.querySelectorAll(
        'cds-menu-item, cds-menu-item-selectable, cds-menu-item-radio-group'
      )
    ) as Array<Element & { updateComplete?: Promise<unknown> }>;
    await Promise.all(items.map((item) => item.updateComplete));
    const menus = parents
      .map((parent) => ({
        menu: parent.shadowRoot?.querySelector('cds-menu') as MenuHost | null,
        items: Array.from(parent.children).filter(
          (child) => child.getAttribute('slot') === 'submenu'
        ),
      }))
      .filter(({ menu }) => menu);
    await Promise.all(menus.map(({ menu }) => menu?.updateComplete));
    [{ menu: root, items: Array.from(root.children) }, ...menus].forEach(
      ({ menu, items: own }) => setSelectable(menu as MenuHost, own)
    );
  }

  /** Re-renders when any listed action changes. */
  private subscribe() {
    this.unsubscribe();
    const { store } = this;
    if (!store) {
      return;
    }
    this.unsubscribers = idsOf(
      ([] as ActionDescriptor[]).concat(
        ...this.groups.map((group) => group.actions)
      )
    ).map((id) => store.subscribe(id, () => this.requestUpdate()));
  }

  /**
   * Runs an action from an item.
   * @param {ActionDescriptor} action - Action
   * @param {unknown} [value] - Value for `select`
   */
  private activate(action: ActionDescriptor, value?: unknown) {
    if (this.store?.run(action.id, value)) {
      this.onRun?.(action);
    }
  }

  /**
   * Closes on the root menu's close request.
   * @param {CustomEvent} event - `cds-menu-closed`
   */
  private handleClosed(event: CustomEvent) {
    if (!this.open || event.target !== event.currentTarget) {
      return;
    }
    const type = event.detail?.triggerEventType;
    if (type === 'focusout' && this.lostFocus && this.pressed) {
      // A tap inside the menu that didn't take focus (iOS Safari).
      event.preventDefault();
      return;
    }
    this.onClose?.(event.detail?.triggerEventType !== 'focusout');
  }

  /**
   * Every item carries `size`: Carbon sizes a submenu from its parent
   * element's `size` and falls back to `lg`, so without it menus nested two
   * levels deep would ignore the configured size.
   * @param {ActionDescriptor} action - Action
   * @param {boolean} submenu - Whether the item sits in a submenu
   * @returns {TemplateResult} Menu item
   */
  private renderItem(
    action: ActionDescriptor,
    submenu: boolean
  ): TemplateResult {
    const state = this.store?.get(action.id);
    const enabled = !!state?.enabled;
    const label = this.localize(action.id, action.label);
    const icon = iconOf(action, state);
    const iconTemplate = icon
      ? iconLoader(icon as any, { slot: 'render-icon' })
      : nothing;
    const shortcut = action.shortcut
      ? formatShortcut(action.shortcut)
      : undefined;
    const slot = submenu ? 'submenu' : undefined;

    if (action.kind === 'toggle' && enabled) {
      return html`
        <cds-menu-item-selectable
          size=${this.size}
          slot=${slot ?? nothing}
          label=${label}
          shortcut=${shortcut ?? nothing}
          .selected=${!!state?.active}
          @click=${() => this.activate(action)}
          >${iconTemplate}</cds-menu-item-selectable
        >
      `;
    }
    if ((action.kind === 'menu' || action.kind === 'select') && enabled) {
      const children =
        action.kind === 'menu'
          ? sectionsOf(action.children ?? []).map(
              (section, index) => html`
                ${index
                  ? html`<cds-menu-item-divider
                      slot="submenu"></cds-menu-item-divider>`
                  : nothing}
                ${section.map((child) => this.renderItem(child, true))}
              `
            )
          : html`<cds-menu-item-radio-group
              size=${this.size}
              slot="submenu"
              label=${label}>
              ${(action.options ?? []).map(
                (option) => html`
                  <cds-menu-item
                    size=${this.size}
                    label=${this.localize(
                      `${action.id}.${option.value}`,
                      option.label
                    )}
                    .ariaChecked=${String(option.value === state?.value)}
                    @click=${() =>
                      this.activate(action, option.value)}></cds-menu-item>
                `
              )}
            </cds-menu-item-radio-group>`;
      return html`
        <cds-menu-item size=${this.size} slot=${slot ?? nothing} label=${label}
          >${iconTemplate}${children}</cds-menu-item
        >
      `;
    }
    const pin = action.kind === 'input' || action.kind === 'custom';
    return html`
      <cds-menu-item
        size=${this.size}
        slot=${slot ?? nothing}
        label=${label}
        shortcut=${shortcut ?? nothing}
        kind=${action.kind === 'danger' ? 'danger' : 'default'}
        ?disabled=${!enabled}
        @click=${() =>
          enabled && (pin ? this.onPin?.(action) : this.activate(action))}
        >${iconTemplate}</cds-menu-item
      >
    `;
  }

  /**
   * The menu's entries, built from its groups.
   * @returns {MenuEntry[]} Entries
   */
  get entries(): MenuEntry[] {
    return buildMenu(this.groups, this.localize, { fold: this.fold });
  }

  /** @returns {TemplateResult} Menu */
  render() {
    const rect = this.open ? this.anchor?.getBoundingClientRect() : undefined;
    return html`
      <cds-menu
        label=${this.label}
        size=${this.size}
        .open=${this.open}
        .x=${rect ? [rect.left, rect.right] : -1}
        .y=${rect ? [rect.top, rect.bottom] : -1}
        @cds-menu-closed=${this.handleClosed}>
        ${this.entries.map((entry) => {
          switch (entry.type) {
            case 'divider':
              return html`<cds-menu-item-divider></cds-menu-item-divider>`;
            case 'fold':
              return this.renderSubmenu(entry.actions, entry.label);
            default:
              return this.renderItem(entry.action, false);
          }
        })}
      </cds-menu>
    `;
  }

  /**
   * A run of actions folded into a submenu. The item shows the icon of the
   * run's first action that has one, so the menu's icon column isn't left
   * blank beside it.
   * @param {ActionDescriptor[]} section - Actions of the run
   * @param {string} label - Label of the run's group or category
   * @returns {TemplateResult} Item opening the run as a submenu
   */
  private renderSubmenu(
    section: ActionDescriptor[],
    label: string
  ): TemplateResult {
    const enabled = section.some(
      (action) => this.store?.get(action.id).enabled
    );
    const icon = section
      .map((action) => iconOf(action, this.store?.get(action.id)))
      .find(Boolean);
    return html`
      <cds-menu-item size=${this.size} label=${label} ?disabled=${!enabled}>
        ${icon ? iconLoader(icon as any, { slot: 'render-icon' }) : nothing}
        ${enabled
          ? sectionsOf(section).map(
              (part, index) => html`
                ${index
                  ? html`<cds-menu-item-divider
                      slot="submenu"></cds-menu-item-divider>`
                  : nothing}
                ${part.map((action) => this.renderItem(action, true))}
              `
            )
          : nothing}
      </cds-menu-item>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'clabs-wysiwyg-menu': WysiwygMenu;
  }
}
