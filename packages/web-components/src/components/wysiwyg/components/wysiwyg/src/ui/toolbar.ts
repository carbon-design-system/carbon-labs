/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { LitElement, html, nothing } from 'lit';
import type { PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import { settings } from '@carbon-labs/utilities';
import OverflowMenuHorizontal from '@carbon/icons/es/overflow-menu--horizontal/16.js';
import '@carbon/web-components/es/components/popover/index.js';
import { BASE_CLASS } from '../constants.js';
import type { ToolbarSize } from '../types.js';
import { defaultLocalize } from '../core/index.js';
import type {
  ActionDescriptor,
  ActionGroup,
  StateStore,
} from '../core/index.js';
import { iconButton, viewportBoundary } from './button-helper.js';
import type { Localize } from './action.js';
import './action.js';
import './menu.js';
import '../roving-tabindex.js';

const { stablePrefix: clabsPrefix } = settings;

/** How the toolbar handles groups that don't fit in one row. */
export type ToolbarOverflow = 'menu' | 'wrap';

/** Icon button sizes in px, matching Carbon's sm, md and lg. */
const BUTTON_PX: Record<ToolbarSize, number> = { sm: 32, md: 40, lg: 48 };

/**
 * Lays groups out in rows the way a wrapping flex row does.
 * @param {number[]} widths - Widths of the items, in order
 * @param {number} available - Row width
 * @returns {number} Rows needed, or `Infinity` when an item is wider than a
 *   row and would be clipped
 */
export const rowsNeeded = (widths: number[], available: number): number => {
  let rows = 1;
  let used = 0;
  for (const width of widths) {
    if (width > available) {
      return Infinity;
    }
    if (used > 0 && used + width > available) {
      rows += 1;
      used = 0;
    }
    used += width;
  }
  return rows;
};

/**
 * Whether a toolbar control starts a new section within its group, after a
 * divider: where the category changes, and around dropdowns, as in Carbon's
 * text toolbar (`Typeface ⌄ │ Size ⌄ │ B I U │ A`).
 * @param {ActionDescriptor[]} actions - Shown actions of the group
 * @param {number} index - Index of the action
 * @returns {boolean} Whether a divider precedes it
 */
export const separated = (
  actions: ActionDescriptor[],
  index: number
): boolean => {
  if (!index) {
    return false;
  }
  const previous = actions[index - 1];
  const action = actions[index];
  return (
    (action.category ?? action.group) !==
      (previous.category ?? previous.group) ||
    action.kind === 'select' ||
    previous.kind === 'select'
  );
};

/**
 * Order in which actions move into the More menu: lowest `priority` first,
 * and among equal priorities the last first. Actions with
 * `collapse: false` never move.
 * @param {ActionDescriptor[]} actions - Actions, in toolbar order
 * @returns {ActionDescriptor[]} Collapsible actions, first to move first
 */
export const collapseOrder = (
  actions: ActionDescriptor[]
): ActionDescriptor[] =>
  actions
    .map((action, index) => ({ action, index }))
    .filter(({ action }) => action.collapse !== false)
    .sort(
      (a, b) =>
        (a.action.priority ?? 0) - (b.action.priority ?? 0) || b.index - a.index
    )
    .map(({ action }) => action);

/**
 * Toolbar surface. Renders action groups from the registry.
 *
 * With `overflow="menu"`, groups wrap onto at most `rows` rows, as in
 * Carbon's responsive text toolbar. Actions that still don't fit move into
 * the More menu one at a time, lowest `priority` first (see
 * `collapseOrder`); a group shows while any of its actions does. Actions
 * that can't be menu items (`input`, `custom`) open their control in a
 * popover below the More button. With `overflow="wrap"`, groups wrap onto as
 * many rows as they need.
 *
 * Groups with a CSS `min-inline-size` are flexible: they are measured at that
 * width and grow into the free space. Children that change their own size
 * dispatch `clabs-wysiwyg-relayout` to have the toolbar measure again.
 */
@customElement(`${clabsPrefix}-wysiwyg-toolbar`)
export class WysiwygToolbar extends LitElement {
  /** Action groups, in order. */
  @property({ attribute: false })
  groups: ActionGroup[] = [];

  @property({ attribute: false })
  store: StateStore | null = null;

  @property({ attribute: false })
  localize: Localize = defaultLocalize;

  @property({ type: String, reflect: true })
  size: ToolbarSize = 'md';

  @property({ type: String, reflect: true })
  overflow: ToolbarOverflow = 'menu';

  /** Most rows before actions move into the More menu. */
  @property({ type: Number, reflect: true })
  rows = 2;

  /**
   * Ids of the actions moved into the More menu, space-separated: a string,
   * so measuring the same result again doesn't request another update.
   */
  @state()
  private hiddenIds = '';

  /** Rendered width of each action, by id. */
  private readonly widths = new Map<string, number>();
  /** Width of each group beyond its actions (borders), or its minimum. */
  private readonly groupWidths = new Map<
    string,
    { extra: number; min: number }
  >();
  private resizeObserver?: ResizeObserver;
  /** Width at the last measure, to ignore changes of height only. */
  private measuredWidth = -1;
  /** Zero-height strip spanning the toolbar, observed for width changes. */
  private readonly sizer = Object.assign(document.createElement('div'), {
    className: `${BASE_CLASS}__toolbar-sizer`,
    ariaHidden: 'true',
  });
  /** Whether a measure waits for newly shown actions to render. */
  private awaitingRender = false;
  /** Action elements already waited for, so each is waited for once. */
  private readonly waited = new WeakSet<HTMLElement>();

  /** Whether the overflow menu is open. */
  @state()
  private moreOpen = false;

  /** Hidden action whose control is shown below the overflow button. */
  @state()
  private pinned: ActionDescriptor | null = null;

  private moreTrigger?: HTMLElement | null;

  /** Measures again after a child changed its own size. */
  private relayout = () => {
    this.widths.clear();
    this.groupWidths.clear();
    this.hiddenIds = '';
    this.requestUpdate();
  };

  /** @returns {this} Renders into light DOM so host styles apply */
  createRenderRoot() {
    return this;
  }

  /** Observes size changes to recompute overflow. */
  connectedCallback() {
    super.connectedCallback();
    this.setAttribute('role', 'toolbar');
    // Measures in the observer callback, which runs after layout but before
    // paint, so the new layout shows in the same frame as the resize and the
    // toolbar never paints wrapped onto an extra row first. Lit renders the
    // result in a microtask, also before paint. The observer watches a strip
    // as wide as the toolbar but with no height, so the toolbar growing or
    // shrinking by a row doesn't notify it again within the frame.
    this.resizeObserver = new ResizeObserver(() => {
      if (this.clientWidth !== this.measuredWidth) {
        this.measure();
      }
    });
    if (!this.sizer.isConnected) {
      this.prepend(this.sizer);
    }
    this.resizeObserver.observe(this.sizer);
    this.addEventListener(`${BASE_CLASS}-relayout`, this.relayout);
  }

  /** Stops observing. */
  disconnectedCallback() {
    super.disconnectedCallback();
    this.resizeObserver?.disconnect();
    this.removeEventListener(`${BASE_CLASS}-relayout`, this.relayout);
  }

  /** @returns {boolean} Whether groups collapse into a More menu */
  private get collapsing(): boolean {
    return this.overflow === 'menu';
  }

  /**
   * Forgets measurements when sizes or items change.
   * @param {PropertyValues} changed - Changed properties
   */
  willUpdate(changed: PropertyValues) {
    this.setAttribute(
      'aria-label',
      this.localize('core.toolbar', 'Editor toolbar')
    );
    this.toggleAttribute('data-collapsing', this.collapsing);
    if (changed.has('size') || changed.has('groups')) {
      this.widths.clear();
      this.groupWidths.clear();
      this.hiddenIds = '';
    }
    if (changed.has('overflow') && !this.collapsing) {
      this.hiddenIds = '';
    }
  }

  /** Measures after every render. */
  updated() {
    if (this.collapsing) {
      this.measure();
    }
  }

  /**
   * Records the widths of rendered actions and groups, then moves actions
   * into the More menu until the rest fit in `rows` rows. Actions are
   * measured while visible; unmeasured ones force a render with everything
   * shown first.
   */
  private measure() {
    // Not laid out (e.g. hidden): nothing to measure.
    if (!this.collapsing || !this.clientWidth) {
      return;
    }
    this.measuredWidth = this.clientWidth;
    for (const el of this.querySelectorAll<HTMLElement>(
      ':scope > clabs-roving-tabindex > [data-group]'
    )) {
      let renderedSum = 0;
      let rendered = true;
      for (const action of el.querySelectorAll<HTMLElement>(
        ':scope > clabs-wysiwyg-action'
      )) {
        // Actions render with `display: contents`; measure what they render.
        // Controls that grow into free space (dropdowns) count at their
        // minimum, so growing never makes the toolbar think it needs more.
        let actual = 0;
        const width = Array.from(action.children).reduce((total, child) => {
          const rect = child.getBoundingClientRect().width;
          actual += rect;
          const style = getComputedStyle(child);
          const min = parseFloat(style.minInlineSize) || 0;
          return (
            total +
            (rect && parseFloat(style.flexGrow) > 0 && min > 0 ? min : rect)
          );
        }, 0);
        renderedSum += actual;
        if (!width && !this.waited.has(action)) {
          // Just shown again and not rendered yet: keep its last width, and
          // measure once it has rendered.
          rendered = false;
          this.measureWhenRendered(action);
          renderedSum += this.widths.get(action.dataset.action as string) ?? 0;
          continue;
        }
        this.widths.set(action.dataset.action as string, width);
      }
      // A group with a minimum width (e.g. search) is flexible: it fits at
      // that width and grows into free space, so measure the minimum.
      const min = parseFloat(getComputedStyle(el).minInlineSize) || 0;
      if (rendered || !this.groupWidths.has(el.dataset.group as string)) {
        this.groupWidths.set(el.dataset.group as string, {
          extra: Math.max(0, el.getBoundingClientRect().width - renderedSum),
          min,
        });
      }
    }

    const actions = this.groups.reduce<ActionDescriptor[]>(
      (all, group) => [...all, ...group.actions],
      []
    );
    if (
      actions.some((action) => !this.widths.has(action.id)) ||
      this.groups.some((group) => !this.groupWidths.has(group.id))
    ) {
      this.hiddenIds = '';
      return;
    }

    const hidden = new Set<string>();
    const order = collapseOrder(actions);
    while (!this.fits(hidden) && order.length) {
      hidden.add((order.shift() as ActionDescriptor).id);
    }
    this.hiddenIds = [...hidden].join(' ');
  }

  /**
   * Measures again once an action and the Carbon elements it renders have
   * rendered.
   * @param {HTMLElement} action - Action element
   */
  private measureWhenRendered(action: HTMLElement) {
    if (this.awaitingRender) {
      return;
    }
    this.awaitingRender = true;
    this.waited.add(action);
    /**
     * @param {Element} el - Element
     * @returns {Promise<unknown>[]} Pending updates of it and its descendants
     */
    const pending = (el: Element): Promise<unknown>[] =>
      [el, ...Array.from(el.querySelectorAll('*'))]
        .map((node) => (node as Partial<LitElement>).updateComplete)
        .filter(Boolean) as Promise<unknown>[];
    Promise.all(pending(action))
      .then(() => Promise.all(pending(action)))
      .then(() => {
        this.awaitingRender = false;
        this.measure();
      });
  }

  /**
   * @param {Set<string>} hidden - Ids of actions in the More menu
   * @returns {boolean} Whether the other actions fit in `rows` rows
   */
  private fits(hidden: Set<string>): boolean {
    const widths = this.groups
      .map((group) => {
        const shown = group.actions.filter((action) => !hidden.has(action.id));
        if (!shown.length) {
          return 0;
        }
        const { extra, min } = this.groupWidths.get(group.id) ?? {
          extra: 0,
          min: 0,
        };
        return min > 0
          ? min
          : shown.reduce(
              (sum, action) => sum + (this.widths.get(action.id) ?? 0),
              extra
            );
      })
      .filter(Boolean);
    if (hidden.size) {
      widths.push(BUTTON_PX[this.size] + 2);
    }
    // Subpixel widths can add up to a little more than the row.
    return rowsNeeded(widths, this.clientWidth + 0.5) <= this.rows;
  }

  /**
   * @param {ActionGroup} group - Group to render, with its shown actions
   * @returns {TemplateResult} Group markup
   */
  private renderGroup(group: ActionGroup) {
    return html`
      <div class="${BASE_CLASS}__toolbar-group" data-group=${group.id}>
        ${repeat(
          group.actions,
          (action) => action.id,
          (action, index) => html`
            <clabs-wysiwyg-action
              ?data-separated=${separated(group.actions, index)}
              data-action=${action.id}
              .action=${action}
              .store=${this.store}
              .localize=${this.localize}
              size=${this.size}></clabs-wysiwyg-action>
          `
        )}
      </div>
    `;
  }

  /**
   * Opens or closes the overflow menu.
   * @param {boolean} open - Whether to open
   * @param {boolean} [restoreFocus] - Return focus to the overflow button
   */
  private setMoreOpen(open: boolean, restoreFocus = false) {
    this.moreTrigger = this.querySelector<HTMLElement>(
      `.${BASE_CLASS}__toolbar-more > cds-popover > cds-icon-button`
    );
    this.moreOpen = open;
    if (open) {
      this.pinned = null;
    } else if (restoreFocus && !this.pinned) {
      this.moreTrigger?.focus();
    }
  }

  /** Hides the pinned control and returns focus to the overflow button. */
  private unpin = () => {
    this.pinned = null;
    this.moreTrigger?.focus();
  };

  /**
   * @param {ActionGroup[]} hidden - Groups with only their actions in the
   *   More menu
   * @returns {TemplateResult} Overflow button, menu and pinned control
   */
  private renderMore(hidden: ActionGroup[]) {
    const label = this.localize('core.more', 'More');
    return html`
      <div class="${BASE_CLASS}__toolbar-group ${BASE_CLASS}__toolbar-more">
        <cds-popover
          align="bottom-end"
          autoalign
          .dropShadow=${false}
          autoalign-boundary=${viewportBoundary()}
          .open=${!!this.pinned}
          @cds-popover-closed=${() => (this.pinned = null)}>
          ${iconButton(
            OverflowMenuHorizontal,
            () => this.setMoreOpen(!this.moreOpen, true),
            this.size,
            {
              tooltip: label,
              /**
               * Keeps focus while the menu is open, so a click toggles it closed.
               * @param {MouseEvent} e - Mouse down
               * @returns {unknown} Nothing useful
               */
              onMouseDown: (e: MouseEvent) =>
                this.moreOpen && e.preventDefault(),
            }
          )}
          <cds-popover-content
            class="${BASE_CLASS}__popover ${BASE_CLASS}__popover--pinned"
            slot="content">
            ${this.pinned
              ? html`<clabs-wysiwyg-action
                  inline
                  .action=${this.pinned}
                  .store=${this.store}
                  .localize=${this.localize}
                  .onDone=${this.unpin}
                  size=${this.size}></clabs-wysiwyg-action>`
              : nothing}
          </cds-popover-content>
        </cds-popover>
        <clabs-wysiwyg-menu
          fold
          .groups=${hidden}
          .store=${this.store}
          .localize=${this.localize}
          .size=${this.size}
          .label=${label}
          .open=${this.moreOpen}
          .anchor=${this.moreTrigger}
          .onPin=${(action: ActionDescriptor) => (this.pinned = action)}
          .onClose=${(restoreFocus: boolean) =>
            this.setMoreOpen(false, restoreFocus)}></clabs-wysiwyg-menu>
      </div>
    `;
  }

  /** @returns {TemplateResult} Toolbar markup */
  render() {
    const hiddenIds = new Set(
      this.collapsing ? this.hiddenIds.split(' ').filter(Boolean) : []
    );
    /**
     * @param {boolean} inMore - Whether to keep the actions in the More menu
     * @returns {ActionGroup[]} Groups with only those actions, if any
     */
    const split = (inMore: boolean) =>
      this.groups
        .map((group) => ({
          ...group,
          actions: group.actions.filter(
            (action) => hiddenIds.has(action.id) === inMore
          ),
        }))
        .filter((group) => group.actions.length);
    const hidden = split(true);

    return html`
      <clabs-roving-tabindex>
        ${repeat(
          split(false),
          (group) => group.id,
          (group) => this.renderGroup(group)
        )}
        ${hidden.length ? this.renderMore(hidden) : nothing}
      </clabs-roving-tabindex>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'clabs-wysiwyg-toolbar': WysiwygToolbar;
  }
}
