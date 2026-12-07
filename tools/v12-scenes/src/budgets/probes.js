/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The budget tier's interactions, each on one v12 story.
//
//   hover    the pointer moves to each of `targets` (up to 12 visible ones)
//            and back, six steps each: component-owned layout reads per
//            pointer move, and React renders when `textOnly` (a list with
//            no motion icons, which has nothing to render on hover)
//   typing   focus `focus`, then type `text` or press `keys`, one at a time:
//            component-owned forced layouts per key
//   overlay  open, close, open, close (`open` and `close` actions, each
//            followed by `waitMs`): forced layouts, component reads and
//            commits in an open; the live counts with it closed and after
//            each close; the first open's main-thread time; at 4x CPU, the
//            open's longest frame script and its animations' lateness.
//            `opened` is a selector for the overlay's own surface (its
//            dialog, menu, listbox, tooltip or toast); an open counts only
//            when more of it is visible after the wait than before the
//            action. It is the overlay's DOM rather than React commits
//            because a hover-opened tooltip or a CSS-driven popover may
//            commit nothing, while the surface is what a user sees. A probe
//            whose open did nothing fails `overlay.opened`.
//
// An action is `{ click: selector }`, `{ hover: selector }`,
// `{ key: name }` or `{ move: [x, y] }`. A selector's first visible match
// is used.

const esc = { key: 'Escape' };
const overlay = (id, story, trigger, opened, o = {}) => ({
  id: `overlay/${id}`,
  kind: 'overlay',
  story,
  open: { click: trigger },
  opened,
  close: o.close ?? esc,
  waitMs: o.waitMs ?? 900,
});

/** @type {object[]} */
export const PROBES = [
  {
    id: 'hover/tabs',
    kind: 'hover',
    story: 'v12-tabs--default',
    targets: '[role=tab]',
    textOnly: true,
  },
  {
    id: 'hover/content-switcher',
    kind: 'hover',
    story: 'v12-contentswitcher--default',
    targets: 'button.sel__item',
    textOnly: true,
  },
  {
    id: 'hover/select-list',
    kind: 'hover',
    story: 'v12-selectlist--default',
    targets: 'button.sel__item',
    textOnly: true,
  },
  {
    id: 'hover/side-nav',
    kind: 'hover',
    story: 'v12-sidenav--default',
    targets: 'button.sidenav__header',
  },
  {
    id: 'hover/tree-view',
    kind: 'hover',
    story: 'v12-treeview--default',
    targets: '.cds-tree__row',
  },
  {
    id: 'hover/button-sets',
    kind: 'hover',
    story: 'v12-button--sets',
    targets: 'button.cds-btn',
  },
  {
    id: 'typing/text-input',
    kind: 'typing',
    story: 'v12-textinput--default',
    focus: 'input',
    text: 'abcdefghij',
  },
  {
    id: 'typing/chat-input',
    kind: 'typing',
    story: 'v12-chatinput--default',
    focus: 'textarea, [contenteditable=true]',
    text: 'abcdefghij',
  },
  {
    id: 'typing/chat-shell',
    kind: 'typing',
    story: 'v12-chatshell--try-it',
    focus: 'textarea, [contenteditable=true]',
    text: 'abcdefghij',
  },
  {
    id: 'typing/side-nav-filter',
    kind: 'typing',
    story: 'v12-sidenav--filter',
    focus: 'input',
    text: 'reports',
  },
  {
    id: 'typing/contained-list-search',
    kind: 'typing',
    story: 'v12-containedlist--with-search',
    focus: 'input',
    text: 'alpha',
  },
  {
    id: 'typing/slider',
    kind: 'typing',
    story: 'v12-slider--default',
    focus: '[role=slider]',
    keys: Array(10).fill('ArrowRight'),
  },
  overlay(
    'modal',
    'v12-modal--default',
    'button:has-text("Open modal")',
    '[role=dialog].cds-modal__container'
  ),
  overlay(
    'about-modal',
    'v12-aboutmodal--default',
    'button:has-text("About this product")',
    '[role=dialog].cds-modal__container'
  ),
  overlay(
    'side-panel',
    'v12-sidepanel--default',
    'button:has-text("Open side panel")',
    '[role=dialog].cds-side-panel'
  ),
  overlay(
    'tearsheet',
    'v12-tearsheet--default',
    'button:has-text("Open tearsheet")',
    '[role=dialog].cds-tearsheet__container'
  ),
  overlay(
    'popover',
    'v12-popover--toggle',
    'button:has-text("Settings")',
    '.cds-popover-container--open .cds-popover__content',
    { close: { click: 'button:has-text("Settings")' } }
  ),
  overlay(
    'toggletip',
    'v12-toggletip--default',
    'button.cds-toggletip-button',
    '.cds-toggletip--open .cds-toggletip-content'
  ),
  {
    id: 'overlay/tooltip',
    kind: 'overlay',
    story: 'v12-tooltip--default',
    open: { hover: 'button:has-text("Copy link")' },
    opened: '[role=tooltip]',
    close: { move: [60, 800] },
    waitMs: 1200,
  },
  overlay(
    'menu',
    'v12-menu--default',
    'button:has-text("Edit")',
    '[role=menu]'
  ),
  overlay(
    'dropdown',
    'v12-dropdown--default',
    'button[role=combobox]',
    '[role=listbox]'
  ),
  overlay(
    'date-picker',
    'v12-datepickerv2--default',
    'input#dp2-default',
    '[role=dialog].cds-date-picker__calendar'
  ),
  overlay(
    'notifications-panel',
    'v12-notificationspanel--default',
    'button.cds-icon-btn',
    '[role=dialog].cds-npanel'
  ),
  overlay(
    'jobs-tray',
    'v12-jobstray--default',
    'button.cds-icon-btn',
    '[role=dialog].cds-jobs'
  ),
  overlay(
    'toast',
    'v12-notification--stack',
    'button:has-text("Show info")',
    '.fb-n--toast',
    { close: { click: '.fb-close--toast button, button.fb-close--toast' } }
  ),
];
