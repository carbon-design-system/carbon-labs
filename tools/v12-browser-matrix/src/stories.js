/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The stories each project samples, as data. A story's own
// `parameters.v12.matrix` can add to its entry here (`edges`, `skip`) or leave
// the story out (`false`); nothing in a component or a story file has to change
// for a story to be sampled.

/**
 * @typedef {object} A11yStory
 * @property {string} id The story id.
 * @property {import('./story.js').Step[]} [steps] What to do before measuring (open a modal, a menu).
 * @property {{ trigger: string, panel: string }} [anchored] An overlay the steps open, and what opens it: the panel must open next to the trigger.
 * @property {string[]} [edges] Selectors that must have a visible border or outline in forced colors.
 * @property {('forced-colors' | 'motion-level' | 'overflow' | 'covered' | 'rtl')[]} [skip] Probes this story is left out of, with the reason in a comment.
 */

/** The chromium-a11y sample: 24 stories across the layout shells, fields, controls and overlays. */
export const A11Y_STORIES = [
  { id: 'v12-appshell--default' },
  { id: 'v12-appshell--workspace' },
  { id: 'v12-appshell--reference-layout' },
  { id: 'v12-appshell--overlay-nav' },
  { id: 'v12-textarea--default' },
  { id: 'v12-textarea--states' },
  { id: 'v12-datatable--default' },
  { id: 'v12-datatable--selectable' },
  {
    id: 'v12-menu--default',
    steps: [{ role: 'button', name: 'Edit' }],
    anchored: { trigger: 'button.cds-btn', panel: '.cds-menu' },
    // The open panel's own placement is the anchored probe's; the mirror
    // sample would repeat that failure once per row.
    skip: ['rtl'],
  },
  { id: 'v12-button--default' },
  { id: 'v12-tabs--default' },
  { id: 'v12-sidenav--default' },
  { id: 'v12-slider--default' },
  { id: 'v12-toggle--default' },
  { id: 'v12-contentswitcher--default' },
  { id: 'v12-card--default' },
  { id: 'v12-containedlist--default' },
  { id: 'v12-textinput--default' },
  { id: 'v12-select--default' },
  { id: 'v12-numberinput--default' },
  { id: 'v12-jumpto--default' },
  { id: 'v12-notification--default' },
  {
    id: 'v12-modal--default',
    steps: [{ role: 'button', name: 'Open modal' }],
    // A modal's scrim covers the page by design.
    skip: ['covered'],
  },
  {
    id: 'v12-tearsheet--default',
    steps: [{ role: 'button', name: 'Open tearsheet' }],
    skip: ['covered'],
  },
];

/**
 * @typedef {object} EngineStory
 * @property {string} id The story id.
 * @property {string} [name] What this row checks, when the story has more than one row.
 * @property {import('./story.js').Step[]} [steps] What to do before measuring.
 * @property {Array<{ selector: string }>} [bounds] Elements that must be on the page, shown, inside the viewport.
 * @property {Array<{ selector: string, pseudo?: string, prop: string, equals?: string, notIn?: string[] }>} [fallbacks]
 *   Computed values a fallback sets: the value must equal `equals`, or not be one of `notIn`.
 * @property {{ trigger: string, panel: string }} [anchored] The panel must open next to the trigger.
 * @property {boolean} [geometry] Whether the page's overflow is checked (default true; false where a step rewrites the layout).
 */

/** What an unset or invalid fallback leaves behind, for a length or transform. */
const UNSET = ['', 'auto', 'none', 'normal'];

/**
 * The webkit and firefox sample: 12 stories for the layout, SVG and fallback
 * gaps between engines, 13 rows (AppShell has two).
 */
export const ENGINE_STORIES = [
  {
    // The foot's soft edge: `@container scroll-state()` where there is one, the
    // `data-stuck` attribute SideNav sets elsewhere. A short viewport makes the
    // column overflow, so the foot is stuck and the edge must show.
    id: 'v12-sidenav--default',
    name: 'foot fade and round() marker',
    steps: [{ viewport: { width: 1440, height: 420 } }, { wait: 400 }],
    bounds: [{ selector: '.sidenav__foot' }],
    fallbacks: [
      { selector: '.sidenav__foot-edge', prop: 'display', equals: 'block' },
      // `round()` where known, a plain calc() before it elsewhere.
      { selector: '.sidenav__marker', prop: 'inset-block-start', notIn: UNSET },
      {
        selector: '.sidenav__marker',
        prop: 'inset-inline-start',
        notIn: UNSET,
      },
    ],
  },
  {
    // The pill's centering: `left: round(down, 50%, 1px)` with a plain `left: 50%` before it.
    id: 'v12-jumpto--default',
    fallbacks: [
      { selector: '.cds-jump-to', prop: 'left', notIn: UNSET },
      { selector: '.cds-jump-to', prop: 'translate', notIn: UNSET },
    ],
  },
  {
    // The resize grip: two round-capped strokes in an inline SVG.
    id: 'v12-textarea--default',
    bounds: [{ selector: '.cds-text-area__grip' }],
    fallbacks: [
      {
        selector: '.cds-text-area__grip-stroke',
        prop: 'stroke-linecap',
        equals: 'round',
      },
      {
        selector: '.cds-text-area__grip-stroke',
        prop: 'stroke-width',
        notIn: ['0px', ''],
      },
    ],
  },
  {
    // The line variant's 2px line, floored at the line step off its ground.
    id: 'v12-slider--default',
    bounds: [{ selector: '.cds-slider__line' }],
    fallbacks: [
      { selector: '.cds-slider__line', prop: 'block-size', equals: '2px' },
      {
        selector: '.cds-slider__line',
        prop: 'background-color',
        notIn: ['rgba(0, 0, 0, 0)', 'transparent'],
      },
    ],
  },
  {
    id: 'v12-appshell--workspace',
    name: 'workspace frame',
    bounds: [
      { selector: '.cds-app-shell__workspace' },
      { selector: '.cds-app-shell__main-col' },
    ],
  },
  {
    // The inset frame's mat over the workspace's gutters belongs to the page
    // shell (`.cds-app-shell--page`); every story is a container shell, so this
    // row switches its root's class and reads the mat's clip, box-shadow and
    // content. The layout is not measured after that.
    id: 'v12-appshell--workspace',
    name: 'mat clip (the root switched to the page shell)',
    steps: [
      {
        setClass: {
          selector: '.cds-app-shell',
          remove: 'cds-app-shell--container',
          add: 'cds-app-shell--page',
        },
      },
    ],
    geometry: false,
    fallbacks: [
      {
        selector: '.cds-app-shell__main-col',
        pseudo: '::before',
        prop: 'clip-path',
        notIn: UNSET,
      },
      {
        selector: '.cds-app-shell__main-col',
        pseudo: '::before',
        prop: 'box-shadow',
        notIn: UNSET,
      },
      {
        selector: '.cds-app-shell__main-col',
        pseudo: '::before',
        prop: 'content',
        notIn: UNSET,
      },
    ],
  },
  { id: 'v12-tabs--default', bounds: [{ selector: '[role=tablist]' }] },
  {
    id: 'v12-popover--default',
    steps: [{ role: 'button', name: 'Filters' }],
    bounds: [{ selector: '.cds-popover__content' }],
    anchored: { trigger: 'button.cds-btn', panel: '.cds-popover__content' },
  },
  {
    id: 'v12-menu--default',
    steps: [{ role: 'button', name: 'Edit' }],
    bounds: [{ selector: '.cds-menu' }],
    anchored: { trigger: 'button.cds-btn', panel: '.cds-menu' },
  },
  {
    id: 'v12-modal--default',
    steps: [{ role: 'button', name: 'Open modal' }],
    bounds: [{ selector: '.cds-modal__container' }],
  },
  {
    id: 'v12-tearsheet--default',
    steps: [{ role: 'button', name: 'Open tearsheet' }],
    bounds: [{ selector: '.cds-tearsheet__container' }],
  },
  { id: 'v12-notification--default', bounds: [{ selector: '.fb-n' }] },
  {
    id: 'v12-tooltip--default',
    steps: [{ hover: 'button.cds-btn' }],
    bounds: [{ selector: '.sel__tip[role=tooltip]' }],
    anchored: { trigger: 'button.cds-btn', panel: '.sel__tip[role=tooltip]' },
  },
];

/**
 * The chrome-158 sample: the 12 stories whose fills step off a ground or mix an
 * ink. Each is read as it is (`native`) and on each of the six grounds.
 *
 * @type {Array<{ id: string, steps?: import('./story.js').Step[] }>}
 */
export const HUE_STORIES = [
  { id: 'v12-textinput--default' }, // Field
  { id: 'v12-button--default' },
  { id: 'v12-slider--default' },
  { id: 'v12-toggle--default' },
  { id: 'v12-contentswitcher--default' },
  { id: 'v12-shimmertext--default' },
  { id: 'v12-appshell--workspace' },
  { id: 'v12-datatable--default' },
  { id: 'v12-card--default' },
  { id: 'v12-modal--default', steps: [{ role: 'button', name: 'Open modal' }] },
  {
    id: 'v12-tearsheet--with-influencer',
    steps: [{ role: 'button', name: 'Influencer at the start, narrow' }],
  },
  { id: 'v12-containedlist--with-search' },
];
