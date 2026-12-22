/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { html, fixture, expect, oneEvent, aTimeout } from '@open-wc/testing';
import { Extension } from '@tiptap/core';
import Add from '@carbon/icons/es/add/16.js';
import '../components/wysiwyg/wysiwyg.ts';
import { History } from '../components/wysiwyg/src/extensions/history.ts';
import { TextFormatting } from '../components/wysiwyg/src/extensions/text-formatting.ts';
import { Typography } from '../components/wysiwyg/src/extensions/typography.ts';
import {
  EditorController,
  ActionRegistry,
  StateStore,
} from '../components/wysiwyg/src/core/index.ts';
import {
  WysiwygAction,
  formatShortcut,
} from '../components/wysiwyg/src/ui/action.ts';
import {
  buildMenu,
  MAX_MENU_ITEMS,
} from '../components/wysiwyg/src/ui/menu-tree.ts';
import {
  collapseOrder,
  rowsNeeded,
} from '../components/wysiwyg/src/ui/toolbar.ts';

/**
 * Creates an editor element and waits until its editor exists.
 * @param {import('lit').TemplateResult} template - Fixture template
 * @returns {Promise<HTMLElement>} Ready element
 */
const ready = async (template) => {
  const el = await fixture(template);
  if (!el.editor) {
    await oneEvent(el, 'clabs-wysiwyg-ready');
  }
  await el.updateComplete;
  return el;
};

/**
 * @param {HTMLElement} el - clabs-wysiwyg element
 * @returns {HTMLElement | null} Toolbar surface
 */
const toolbar = (el) => el.shadowRoot.querySelector('clabs-wysiwyg-toolbar');

/**
 * @param {HTMLElement} el - clabs-wysiwyg element
 * @param {string} id - Action id
 * @returns {HTMLElement} Rendered action element
 */
const action = (el, id) =>
  [...el.shadowRoot.querySelectorAll('clabs-wysiwyg-action')].find(
    (a) => a.action.id === id
  );

/**
 * @param {HTMLElement} el - clabs-wysiwyg element
 * @returns {string[]} Visible group ids, in order
 */
const visibleGroups = (el) =>
  [
    ...toolbar(el).querySelectorAll(
      ':scope > clabs-roving-tabindex > [data-group]'
    ),
  ].map((g) => g.dataset.group);

/** Extension declaring a menu with two children, for menu tests. */
const Counter = Extension.create({
  name: 'counter',
  /** @returns {object} Storage */
  addStorage: () => ({ count: 0 }),
  /** @returns {object[]} Actions */
  addActions() {
    const { storage } = this;
    return [
      {
        id: 'test.menu',
        group: 'counter',
        label: 'Counter',
        icon: Add,
        kind: 'menu',
        children: [
          {
            id: 'test.increment',
            group: 'counter',
            label: 'Increment',
            icon: Add,
            /**
             * Increments and announces the count.
             * @param {object} ctx - Action context
             * @param {object} ctx.host - Host context
             * @returns {boolean} Ran
             */
            run: ({ host }) => {
              storage.count++;
              host.announce(`Count is ${storage.count}`);
              return true;
            },
          },
          {
            id: 'test.never',
            group: 'counter',
            label: 'Never enabled',
            icon: Add,
            /** @returns {boolean} Disabled */
            isEnabled: () => false,
            /** @returns {boolean} Ran */
            run: () => true,
          },
        ],
      },
    ];
  },
});

/**
 * @param {string} id - Action id
 * @param {object} [fields] - Other descriptor fields
 * @returns {object} Action descriptor
 */
const act = (id, fields = {}) => ({ id, label: id, group: 'g', ...fields });

/**
 * @param {Array} entries - Menu entries
 * @returns {string[]} `id`, `|` for dividers and `label▸` for folds
 */
const shape = (entries) =>
  entries.map((entry) =>
    entry.type === 'divider'
      ? '|'
      : entry.type === 'fold'
        ? `${entry.label}▸`
        : entry.action.id
  );

/**
 * @param {string} _key - Label key
 * @param {string} fallback - Default label
 * @returns {string} The default
 */
const labelOf = (_key, fallback) => fallback;

describe('buildMenu', () => {
  it('lists groups flat, with dividers between groups and categories', () => {
    const entries = buildMenu(
      [
        {
          id: 'actions',
          actions: [
            act('undo', { category: 'history' }),
            act('cut', { category: 'clipboard' }),
          ],
        },
        { id: 'paragraph', actions: [act('align', { kind: 'menu' })] },
      ],
      labelOf
    );
    expect(shape(entries)).to.deep.equal(['undo', '|', 'cut', '|', 'align']);
  });

  it('folds runs with toggles when they share the menu', () => {
    const entries = buildMenu(
      [
        {
          id: 'formatting',
          actions: [
            act('typeface', { kind: 'select', category: 'font' }),
            act('bold', { kind: 'toggle', category: 'style' }),
            act('italic', { kind: 'toggle', category: 'style' }),
            act('color', { kind: 'menu', category: 'color' }),
          ],
        },
      ],
      labelOf
    );
    expect(shape(entries)).to.deep.equal(['typeface', 'Style▸', 'color']);
  });

  it('keeps a menu of only toggles flat', () => {
    const entries = buildMenu(
      [{ id: 'blocks', actions: [act('a', { kind: 'toggle' })] }],
      labelOf
    );
    expect(shape(entries)).to.deep.equal(['a']);
  });

  it('folds the largest plain runs until at most 12 entries remain', () => {
    /**
     * @param {string} prefix - Id prefix
     * @param {number} count - How many
     * @returns {object[]} Plain actions
     */
    const many = (prefix, count) =>
      Array.from({ length: count }, (_, i) => act(`${prefix}${i}`));
    const entries = buildMenu(
      [
        { id: 'a', actions: many('a', 6) },
        { id: 'b', actions: many('b', 5) },
        { id: 'c', actions: many('c', 3) },
      ],
      labelOf
    );
    const items = entries.filter((entry) => entry.type !== 'divider');
    expect(items.length).to.be.at.most(MAX_MENU_ITEMS);
    expect(shape(entries)).to.deep.equal([
      'A▸',
      '|',
      ...many('b', 5).map((a) => a.id),
      '|',
      ...many('c', 3).map((a) => a.id),
    ]);
  });

  it('never folds actions that open submenus of their own', () => {
    const entries = buildMenu(
      [
        {
          id: 'g',
          actions: Array.from({ length: 14 }, (_, i) =>
            act(`m${i}`, { kind: 'menu' })
          ),
        },
      ],
      labelOf
    );
    expect(entries.every((entry) => entry.type === 'action')).to.be.true;
  });

  it('names folds by group or category, overridable by labels', () => {
    const entries = buildMenu(
      [
        {
          id: 'formatting',
          actions: [
            act('size', { kind: 'select' }),
            act('bold', { kind: 'toggle', category: 'style' }),
          ],
        },
        { id: 'actions', actions: [act('undo', { kind: 'toggle' })] },
      ],
      (key, fallback) => (key === 'category.style' ? 'Stil' : fallback)
    );
    expect(shape(entries)).to.deep.equal(['size', 'Stil▸', '|', 'Edit▸']);
  });

  it('separates categories without folding when not asked to', () => {
    const entries = buildMenu(
      [
        {
          id: 'table',
          actions: [
            act('col', { category: 'columns' }),
            act('row', { category: 'rows' }),
          ],
        },
      ],
      labelOf,
      { fold: false }
    );
    expect(shape(entries)).to.deep.equal(['col', '|', 'row']);
  });
});

describe('toolbar layout', () => {
  it('counts rows the way a wrapping flex row does', () => {
    expect(rowsNeeded([100, 100, 100], 300)).to.equal(1);
    expect(rowsNeeded([100, 100, 101], 300)).to.equal(2);
    // Wider than a row: it would be clipped, so it never fits.
    expect(rowsNeeded([400], 300)).to.equal(Infinity);
    expect(rowsNeeded([200, 200, 200], 300)).to.equal(3);
  });

  it('moves the lowest priority first, the last among equals first', () => {
    const order = collapseOrder([
      act('undo'),
      act('typeface', { priority: 30 }),
      act('bold', { priority: 10 }),
      act('search', { collapse: false }),
      act('table'),
    ]);
    expect(order.map((a) => a.id)).to.deep.equal([
      'table',
      'undo',
      'bold',
      'typeface',
    ]);
  });
});

describe('formatShortcut', () => {
  it('uses Mac symbols run together for shortcuts with Mod', () => {
    expect(formatShortcut('Mod-Shift-8', true)).to.equal('⌘⇧8');
    expect(formatShortcut('Mod-Alt-z', true)).to.equal('⌘⌥Z');
    expect(formatShortcut('Mod-b', true)).to.equal('⌘B');
  });

  it('joins key names with + otherwise', () => {
    expect(formatShortcut('Shift-Tab', true)).to.equal('Shift+Tab');
    expect(formatShortcut('Tab', true)).to.equal('Tab');
    expect(formatShortcut('Mod-Shift-8', false)).to.equal('Ctrl+Shift+8');
    expect(formatShortcut('Shift-Tab', false)).to.equal('Shift+Tab');
  });
});

describe('ActionRegistry', () => {
  /**
   * Creates a headless editor with the given extensions.
   * @param {object[]} extensions - Extensions
   * @returns {EditorController} Created controller
   */
  const headless = (extensions) => {
    const controller = new EditorController({
      element: document.createElement('div'),
      extensions,
      content: '<p>Hi</p>',
    });
    controller.create();
    return controller;
  };

  it('collects groups in extension order with declared actions', () => {
    const controller = headless([History, TextFormatting, Typography]);
    const groups = controller.actions.groups('toolbar');

    expect(groups.map((g) => g.id)).to.deep.equal([
      'actions',
      'formatting',
      'typography',
    ]);
    expect(groups[1].actions.map((a) => a.id)).to.deep.equal([
      'core.bold',
      'core.italic',
      'core.underline',
    ]);
    controller.destroy();
  });

  it('registers menu children and rejects duplicate ids', () => {
    const controller = headless([Counter]);
    expect(controller.actions.get('test.increment')).to.exist;

    const Duplicate = Extension.create({
      name: 'duplicate',
      /** @returns {object[]} Actions reusing an id */
      addActions: () => [{ id: 'core.bold', group: 'x', label: 'x' }],
    });
    expect(
      () => new ActionRegistry(controller.editor, [TextFormatting, Duplicate])
    ).to.throw(/Duplicate wysiwyg action id "core.bold"/);
    controller.destroy();
  });
});

describe('ActionRegistry groups', () => {
  it('defaults groups to the parent group, then to the extension name', () => {
    const Grouped = Extension.create({
      name: 'grouped',
      /** @returns {object[]} Actions without groups */
      addActions: () => [
        { id: 'test.plain', label: 'Plain' },
        {
          id: 'test.menu',
          group: 'tools',
          label: 'Menu',
          kind: 'menu',
          children: [
            { id: 'test.child', label: 'Child' },
            { id: 'test.other', group: 'elsewhere', label: 'Other' },
          ],
        },
      ],
    });
    const controller = new EditorController({
      element: document.createElement('div'),
      extensions: [Grouped],
    });
    controller.create();
    const { actions } = controller;
    expect(actions.get('test.plain').group).to.equal('grouped');
    expect(actions.get('test.child').group).to.equal('tools');
    expect(actions.get('test.other').group).to.equal('elsewhere');
    // Surfaces render the filled-in children too.
    const menu = actions
      .groups()
      .find((group) => group.id === 'tools')
      .actions.find((action) => action.id === 'test.menu');
    expect(menu.children.map((child) => child.group)).to.deep.equal([
      'tools',
      'elsewhere',
    ]);
    controller.destroy();
  });
});

describe('EditorController registry errors', () => {
  it('skips toolbar-only objects and survives duplicate ids', () => {
    const ToolbarOnly = {
      name: 'toolbar-only',
      /** @returns {null} No markup */
      toolbarRender: () => null,
    };
    const Duplicate = Extension.create({
      name: 'duplicate',
      /** @returns {object[]} Actions reusing an id */
      addActions: () => [{ id: 'core.bold', group: 'x', label: 'x' }],
    });
    const errors = [];
    const original = console.error;
    /**
     * Records console errors.
     * @param {...unknown} args - Logged values
     * @returns {number} New error count
     */
    console.error = (...args) => errors.push(args);

    try {
      const ok = new EditorController({
        element: document.createElement('div'),
        extensions: [ToolbarOnly, TextFormatting],
      });
      ok.create();
      expect(ok.actions.get('core.bold')).to.exist;
      ok.destroy();

      const broken = new EditorController({
        element: document.createElement('div'),
        extensions: [TextFormatting, Duplicate],
      });
      broken.create();
      expect(broken.editor).to.exist;
      expect(broken.actions.all).to.have.length(0);
      expect(errors).to.have.length(1);
      broken.destroy();
    } finally {
      console.error = original;
    }
  });
});

describe('StateStore', () => {
  it('notifies only actions whose state changed', () => {
    const controller = new EditorController({
      element: document.createElement('div'),
      extensions: [TextFormatting],
      content: '<p><strong>bold</strong> plain</p>',
    });
    const editor = controller.create();
    const notified = [];
    for (const { id } of controller.actions.all) {
      controller.store.subscribe(id, () => notified.push(id));
    }

    editor.commands.setTextSelection(2);
    notified.length = 0;
    editor.commands.setTextSelection(8);

    expect(notified).to.deep.equal(['core.bold']);
    expect(controller.store.get('core.bold').active).to.be.false;
    controller.destroy();
  });

  it('computes actions without listeners when read', () => {
    const controller = new EditorController({
      element: document.createElement('div'),
      extensions: [TextFormatting],
      content: '<p><strong>bold</strong> plain</p>',
    });
    const editor = controller.create();
    const isActive = controller.actions.get('core.italic').isActive;
    let calls = 0;
    /**
     * Counts calls to the original check.
     * @param {object} ctx - Context
     * @returns {boolean} Whether italic is active
     */
    controller.actions.get('core.italic').isActive = (ctx) => {
      calls++;
      return isActive(ctx);
    };

    editor.commands.setTextSelection(2);
    editor.commands.setTextSelection(8);
    expect(calls).to.equal(0);
    expect(controller.store.get('core.bold').active).to.be.false;
    editor.commands.setTextSelection(2);
    expect(controller.store.get('core.bold').active).to.be.true;
    controller.destroy();
    expect(controller.store?.get('core.bold').active ?? false).to.be.false;
  });

  it('does not run disabled actions', () => {
    const controller = new EditorController({
      element: document.createElement('div'),
      extensions: [Counter],
    });
    controller.create();

    expect(controller.run('test.never')).to.be.false;
    expect(controller.run('test.increment')).to.be.true;
    expect(controller.store).to.be.instanceOf(StateStore);
    controller.destroy();
  });
});

describe('clabs-wysiwyg toolbar', () => {
  it('renders an accessible toolbar from actions', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        .extensions=${[History, TextFormatting, Typography]}></clabs-wysiwyg>`
    );

    expect(toolbar(el).getAttribute('role')).to.equal('toolbar');
    expect(toolbar(el).getAttribute('aria-label')).to.equal('Editor toolbar');
    expect(visibleGroups(el)).to.deep.equal([
      'actions',
      'formatting',
      'typography',
    ]);
    await expect(el).shadowDom.to.be.accessible();
  });

  it('re-renders only the actions whose state changes on selection', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        value="<p><strong>bold</strong> plain</p>"
        .extensions=${[History, TextFormatting, Typography]}></clabs-wysiwyg>`
    );
    el.editor.commands.setTextSelection(2);
    await aTimeout(0);

    const renders = new Map();
    const original = WysiwygAction.prototype.render;
    WysiwygAction.prototype.render = function () {
      renders.set(this.action.id, (renders.get(this.action.id) ?? 0) + 1);
      return original.call(this);
    };
    let hostRenders = 0;
    const hostRender = el.render;
    el.render = function () {
      hostRenders++;
      return hostRender.call(this);
    };

    try {
      el.editor.commands.setTextSelection(8);
      await aTimeout(0);
    } finally {
      WysiwygAction.prototype.render = original;
      el.render = hostRender;
    }

    expect([...renders.keys()]).to.deep.equal(['core.bold']);
    expect(hostRenders).to.equal(0);
  });

  it('runs toggles and reflects their state', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        value="<p>text</p>"
        .extensions=${[TextFormatting]}></clabs-wysiwyg>`
    );
    el.editor.commands.selectAll();
    await aTimeout(0);

    action(el, 'core.bold').querySelector('cds-icon-button').click();
    await aTimeout(0);

    expect(el.editor.isActive('bold')).to.be.true;
    expect(
      action(el, 'core.bold')
        .querySelector('cds-icon-button')
        .hasAttribute('isselected')
    ).to.be.true;
  });

  it('runs select actions with the chosen value', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        value="<p>title</p>"
        .extensions=${[Typography]}></clabs-wysiwyg>`
    );

    action(el, 'core.text-style')
      .querySelector('cds-dropdown')
      .dispatchEvent(
        new CustomEvent('cds-dropdown-selected', {
          detail: { item: { value: 'h2' } },
        })
      );
    await aTimeout(0);

    expect(el.editor.isActive('heading', { level: 2 })).to.be.true;
    expect(el.controller.store.get('core.text-style').value).to.equal('h2');
  });

  it('moves focus between enabled controls with arrow keys', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        value="<p>text</p>"
        .extensions=${[History, TextFormatting]}></clabs-wysiwyg>`
    );
    await aTimeout(0);
    const buttons = [
      ...toolbar(el).querySelectorAll('clabs-wysiwyg-action cds-icon-button'),
    ];
    const [undo, , bold, italic] = buttons;

    // Undo and redo are disabled with no history, so bold is the tab stop.
    expect(undo.hasAttribute('disabled')).to.be.true;
    expect(bold.tabIndex).to.equal(0);
    expect(italic.tabIndex).to.equal(-1);

    bold.focus();
    bold.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowRight',
        bubbles: true,
        composed: true,
      })
    );

    expect(el.shadowRoot.activeElement).to.equal(italic);
    expect(italic.tabIndex).to.equal(0);
    expect(bold.tabIndex).to.equal(-1);
  });

  it('measures again when a custom control asks with relayout', async () => {
    if (!customElements.get('test-wide-control')) {
      customElements.define('test-wide-control', class extends HTMLElement {});
    }
    const Wide = Extension.create({
      name: 'wide',
      /** @returns {object[]} Actions */
      addActions: () => [
        {
          id: 'test.wide',
          group: 'wide',
          label: 'Wide',
          kind: 'custom',
          element: 'test-wide-control',
          priority: 100,
        },
      ],
    });
    const el = await ready(
      html`<clabs-wysiwyg
        style="inline-size: 1000px"
        toolbar-rows="1"
        .extensions=${[History, TextFormatting, Wide]}></clabs-wysiwyg>`
    );
    await aTimeout(50);
    /** @returns {Element | null} The More menu's group */
    const more = () =>
      toolbar(el).querySelector('.clabs-wysiwyg__toolbar-more');
    expect(more()).to.not.exist;

    const control = toolbar(el).querySelector('test-wide-control');
    control.style.display = 'block';
    control.style.inlineSize = '900px';
    // The toolbar's width is unchanged, so only the event measures again.
    control.dispatchEvent(
      new CustomEvent('clabs-wysiwyg-relayout', { bubbles: true })
    );
    await aTimeout(50);
    expect(more()).to.exist;
  });

  it('moves actions that do not fit into a More menu', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        style="inline-size: 1000px"
        toolbar-rows="1"
        .extensions=${[
          History,
          TextFormatting,
          Typography,
          Counter,
        ]}></clabs-wysiwyg>`
    );
    await aTimeout(50);
    expect(visibleGroups(el)).to.have.length(4);
    expect(toolbar(el).querySelector('.clabs-wysiwyg__toolbar-more')).to.not
      .exist;

    el.style.inlineSize = '300px';
    await aTimeout(100);

    const more = toolbar(el).querySelector('.clabs-wysiwyg__toolbar-more');
    expect(more).to.exist;
    const shown = [
      ...toolbar(el).querySelectorAll(
        '[data-group] > clabs-wysiwyg-action[data-action]'
      ),
    ].map((a) => a.dataset.action);
    // Text style has the highest priority; undo and redo the lowest.
    expect(shown).to.include('core.text-style');
    expect(shown).to.not.include('core.undo');

    // Every action is either shown or in the More menu, once.
    const menu = more.querySelector('clabs-wysiwyg-menu');
    const hidden = menu.groups.reduce(
      (ids, group) => [...ids, ...group.actions.map((a) => a.id)],
      []
    );
    expect([...shown, ...hidden].sort()).to.deep.equal(
      [
        'core.undo',
        'core.redo',
        'core.bold',
        'core.italic',
        'core.underline',
        'core.text-style',
        'test.menu',
      ].sort()
    );
    more.querySelector('cds-icon-button').click();
    await aTimeout(20);
    expect(menu.querySelector('cds-menu').open).to.be.true;
    expect(toolbar(el).offsetHeight).to.be.below(60);

    el.style.inlineSize = '1000px';
    await aTimeout(100);
    expect(visibleGroups(el)).to.have.length(4);
  });

  it('applies label overrides by action id', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        .labels=${{ 'core.bold': 'Fett', 'core.toolbar': 'Werkzeugleiste' }}
        .extensions=${[TextFormatting]}></clabs-wysiwyg>`
    );

    const tooltip = action(el, 'core.bold').querySelector(
      '[slot="tooltip-content"]'
    );
    expect(tooltip.textContent).to.contain('Fett');
    expect(toolbar(el).getAttribute('aria-label')).to.equal('Werkzeugleiste');

    el.labels = { 'core.bold': 'Gras' };
    await el.updateComplete;
    await action(el, 'core.bold').updateComplete;
    expect(tooltip.textContent).to.contain('Gras');
  });

  it('shows only the groups listed in toolbar, in that order', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        .toolbar=${['formatting', 'actions']}
        .extensions=${[History, TextFormatting, Typography]}></clabs-wysiwyg>`
    );
    expect(visibleGroups(el)).to.deep.equal(['formatting', 'actions']);

    el.toolbar = [];
    await el.updateComplete;
    expect(toolbar(el)).to.not.exist;
  });

  it('renders menu children with their own state and announces results', async () => {
    const el = await ready(
      html`<clabs-wysiwyg .extensions=${[Counter]}></clabs-wysiwyg>`
    );
    const menu = action(el, 'test.menu');
    menu.querySelector('cds-icon-button').click();
    await menu.updateComplete;
    const cdsMenu = menu.querySelector('cds-menu');
    await cdsMenu.updateComplete;
    expect(cdsMenu.open).to.be.true;
    const [increment, never] = cdsMenu.querySelectorAll('cds-menu-item');

    expect(never.hasAttribute('disabled')).to.be.true;
    increment.click();
    await aTimeout(10);

    expect(el.shadowRoot.querySelector('[role="status"]').textContent).to.equal(
      'Count is 1'
    );
  });
});
