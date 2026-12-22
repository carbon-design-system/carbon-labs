/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { html, fixture, expect, oneEvent, aTimeout } from '@open-wc/testing';
import '../components/wysiwyg/wysiwyg.ts';
import { History } from '../components/wysiwyg/src/extensions/history.ts';
import { Clipboard } from '../components/wysiwyg/src/extensions/clipboard.ts';
import { Typeface } from '../components/wysiwyg/src/extensions/typeface.ts';
import { TextFormatting } from '../components/wysiwyg/src/extensions/text-formatting.ts';
import { TextColor } from '../components/wysiwyg/src/extensions/text-color.ts';
import { Insert } from '../components/wysiwyg/src/extensions/insert.ts';
import { Blocks } from '../components/wysiwyg/src/extensions/blocks.ts';
import { Typography } from '../components/wysiwyg/src/extensions/typography.ts';
import { Lists } from '../components/wysiwyg/src/extensions/lists.ts';
import { Alignment } from '../components/wysiwyg/src/extensions/alignment.ts';
import { Tables } from '../components/wysiwyg/src/extensions/tables.ts';
import { Search } from '../components/wysiwyg/src/extensions/search.ts';
import { TypeSize } from '../components/wysiwyg/src/extensions/type-size.ts';
import { Attachment } from '../components/wysiwyg/src/extensions/attachment.ts';

/** The controls of the Carbon text toolbar pattern, in anatomy order. */
const TEXT_TOOLBAR = [
  History,
  Clipboard,
  Typeface,
  TypeSize,
  TextFormatting,
  TextColor,
  Alignment,
  Lists,
  Attachment,
  Insert,
  Search,
];

const ALL = [
  History,
  Clipboard,
  Typeface,
  TypeSize,
  TextFormatting.configure({
    marks: ['bold', 'italic', 'underline', 'strike', 'code'],
  }),
  TextColor.configure({ highlight: true }),
  Typography,
  Alignment,
  Lists,
  Blocks,
  Attachment,
  Insert.configure({ image: true }),
  Tables,
  Search,
];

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
 * @param {string} id - Action id
 * @returns {HTMLElement} Rendered action element
 */
const action = (el, id) =>
  [...el.shadowRoot.querySelectorAll('clabs-wysiwyg-action')].find(
    (a) => a.action.id === id
  );

/**
 * @param {HTMLElement} el - clabs-wysiwyg element
 * @returns {import('../components/wysiwyg/src/core/state-store.ts').StateStore} Store
 */
const store = (el) =>
  el.shadowRoot.querySelector('clabs-wysiwyg-toolbar').store;

/**
 * @param {HTMLElement} el - clabs-wysiwyg element
 * @returns {string} Live region text
 */
const announced = (el) =>
  el.shadowRoot.querySelector('[role="status"]').textContent;

/**
 * Opens an action's popover and waits for it to render.
 * @param {HTMLElement} actionEl - Action element
 * @returns {Promise<HTMLElement>} Open popover
 */
const open = async (actionEl) => {
  const popover = actionEl.querySelector('cds-popover');
  await popover.updateComplete;
  actionEl.querySelector('cds-icon-button').click();
  await popover.updateComplete;
  await aTimeout(20);
  return popover;
};

describe('built-in extensions', () => {
  it('declare all their controls as actions, without inline styles or back-references', async () => {
    const el = await ready(
      html`<clabs-wysiwyg .extensions=${ALL}></clabs-wysiwyg>`
    );
    const groups = store(el)
      ? [
          ...el.shadowRoot.querySelectorAll(
            'clabs-wysiwyg-toolbar [data-group]'
          ),
        ].map((g) => g.dataset.group)
      : [];
    expect(groups).to.deep.equal([
      'actions',
      'formatting',
      'typography',
      'paragraph',
      'blocks',
      'attachment',
      'table',
      'search',
    ]);
    expect(el.shadowRoot.querySelectorAll('style')).to.have.length(0);
    expect(el.editor.component).to.be.undefined;
    await expect(el).shadowDom.to.be.accessible();
  });

  it('reflects the current alignment in the menu icon', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        .extensions=${[Alignment]}
        value="<p>Hi</p>"></clabs-wysiwyg>`
    );
    const menu = action(el, 'core.align');
    /** @returns {string} Markup of the menu trigger's icon */
    const icon = () => menu.querySelector('cds-icon-button svg').innerHTML;
    const left = icon();

    store(el).run('core.align-center');
    await menu.updateComplete;

    expect(el.value).to.contain('text-align: center');
    expect(store(el).get('core.align').value).to.equal('center');
    expect(store(el).get('core.align-center').active).to.be.true;
    expect(icon()).to.not.equal(left);
  });

  it('colors text and shows the color in the menu icon', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        .extensions=${[TextFormatting, Typeface, TextColor]}
        value="<p>Hi</p>"></clabs-wysiwyg>`
    );
    el.editor.commands.selectAll();
    store(el).run('core.text-color-support-error');
    await action(el, 'core.text-color').updateComplete;

    expect(el.value).to.contain('color: var(--cds-support-error)');
    expect(
      action(el, 'core.text-color').querySelector('cds-icon-button svg')
        .innerHTML
    ).to.contain('fill: var(--cds-support-error)');
    expect(store(el).get('core.text-color-support-error').active).to.be.true;
  });

  it('picks text colors from a style picker', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        .extensions=${[TextFormatting, Typeface, TextColor]}
        value="<p>Hi</p>"></clabs-wysiwyg>`
    );
    el.editor.commands.selectAll();
    const color = action(el, 'core.text-color');
    const picker = color.querySelector('clabs-style-picker');
    picker.querySelector('[slot="trigger"]').click();
    await aTimeout(50);
    expect(picker.open).to.be.true;
    expect(color.querySelector('cds-menu')).to.not.exist;

    const options = [...picker.querySelectorAll('clabs-style-picker-option')];
    expect(options).to.have.length(9);
    expect(options[0].querySelector('clabs-style-picker-color')).to.exist;
    // Focus starts on an option; arrow keys move between them.
    /** @returns {number} Index of the focused option */
    const focused = () => options.findIndex((o) => o.matches(':focus'));
    expect(focused()).to.equal(0);
    options[0].dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowRight',
        bubbles: true,
        composed: true,
      })
    );
    expect(focused()).to.equal(1);

    options[6].click();
    await aTimeout(20);
    expect(el.value).to.contain('color: var(--cds-support-error)');
    expect(picker.open).to.be.false;

    // Reopened, the applied color is selected and focused.
    picker.querySelector('[slot="trigger"]').click();
    await aTimeout(50);
    expect(options[6].hasAttribute('selected')).to.be.true;
    expect(focused()).to.equal(6);

    options[6].dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        composed: true,
      })
    );
    await aTimeout(20);
    expect(picker.open).to.be.false;
  });

  it('picks alignments from a style picker of icons', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        .extensions=${[Alignment]}
        value="<p>Hi</p>"></clabs-wysiwyg>`
    );
    const align = action(el, 'core.align');
    const picker = align.querySelector('clabs-style-picker');
    // Safari would otherwise tab to the trigger's icon.
    expect(
      picker.querySelector('[slot="trigger"] svg').getAttribute('tabindex')
    ).to.equal('-1');
    picker.querySelector('[slot="trigger"]').click();
    await aTimeout(50);
    const options = picker.querySelectorAll('clabs-style-picker-option');
    expect(options).to.have.length(4);
    expect(options[1].querySelector('clabs-style-picker-icon svg')).to.exist;
    options[1].click();
    await aTimeout(20);
    expect(el.value).to.contain('text-align: center');
  });

  it('closes a picker when focus leaves it', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        .extensions=${[Alignment]}
        value="<p>Hi</p>"></clabs-wysiwyg>`
    );
    const picker = action(el, 'core.align').querySelector('clabs-style-picker');
    picker.querySelector('[slot="trigger"]').click();
    await aTimeout(50);
    expect(picker.open).to.be.true;
    // Where Tab goes from the last option.
    el.editor.view.dom.focus();
    await aTimeout(20);
    expect(picker.open).to.be.false;
  });

  it('links the selection through the input action and rejects invalid URLs', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        .extensions=${[Insert]}
        value="<p>Hello world</p>"></clabs-wysiwyg>`
    );
    const link = action(el, 'core.link');
    expect(store(el).get('core.link').enabled).to.be.false;

    el.editor.commands.setTextSelection({ from: 1, to: 6 });
    await link.updateComplete;
    expect(store(el).get('core.link').enabled).to.be.true;

    const popover = await open(link);
    expect(popover.open).to.be.true;
    const field = link.querySelector('cds-text-input');
    field.value = 'not a url';
    field.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    );
    await aTimeout(10);
    expect(popover.open).to.be.true;
    expect(announced(el)).to.equal('Enter a valid URL');

    field.value = 'example.com';
    field.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    );
    await aTimeout(10);
    expect(popover.open).to.be.false;
    expect(el.value).to.contain('href="https://example.com"');

    // Selecting link text again reveals the field, to edit or delete it.
    el.editor.commands.setTextSelection(8);
    await aTimeout(10);
    expect(popover.open).to.be.false;
    el.editor.commands.setTextSelection({ from: 2, to: 4 });
    await link.updateComplete;
    await aTimeout(10);
    expect(store(el).get('core.link').reveal).to.be.true;
    expect(popover.open).to.be.true;
    expect(field.value).to.equal('https://example.com');

    // Applying an empty field removes the link.
    expect(store(el).run('core.link', '')).to.be.true;
    await aTimeout(0);
    expect(el.value).to.not.contain('href');
  });

  it('searches through the custom search element and focuses it on Mod-f', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        .extensions=${[Search]}
        value="<p>foo bar foo</p>"></clabs-wysiwyg>`
    );
    const search = el.shadowRoot.querySelector('clabs-wysiwyg-search');
    const field = search.querySelector('cds-search');
    await field.updateComplete;

    field.value = 'foo';
    field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await search.updateComplete;
    await aTimeout(10);

    expect(
      el.shadowRoot.querySelectorAll('.ProseMirror .search-highlight')
    ).to.have.length(2);
    const count = search.querySelector('cds-dismissible-tag');
    expect(count.getAttribute('text')).to.equal('2');
    expect(announced(el)).to.equal('2 matches');

    // Mod-f searches for the selection and moves focus to the field.
    el.editor.commands.setTextSelection({ from: 5, to: 8 });
    const mac = /Mac|iP(hone|ad)/.test(navigator.platform);
    const event = new KeyboardEvent('keydown', {
      key: 'f',
      metaKey: mac,
      ctrlKey: !mac,
      bubbles: true,
      cancelable: true,
    });
    el.editor.view.dom.dispatchEvent(event);
    await search.updateComplete;
    await aTimeout(10);

    expect(event.defaultPrevented).to.be.true;
    expect(field.value).to.equal('bar');
    expect(search.matches(':focus-within')).to.be.true;
    expect(
      el.shadowRoot.querySelectorAll('.ProseMirror .search-highlight')
    ).to.have.length(1);
  });

  it('pins a search from the More menu and keeps it open while typing', async () => {
    // Search stays in the toolbar by default; let it collapse here.
    const CollapsingSearch = Search.extend({
      /** @returns {object[]} Search actions that may collapse */
      addActions() {
        return this.parent().map((action) => ({ ...action, collapse: true }));
      },
    });
    const el = await ready(
      html`<clabs-wysiwyg
        style="inline-size: 160px"
        toolbar-rows="1"
        .extensions=${[History, Clipboard, CollapsingSearch]}
        value="<p>foo</p>"></clabs-wysiwyg>`
    );
    await aTimeout(100);
    const more = el.shadowRoot.querySelector('.clabs-wysiwyg__toolbar-more');
    expect(more).to.exist;
    more.querySelector('cds-icon-button').click();
    await aTimeout(20);
    const item = [...more.querySelectorAll('cds-menu-item')].find(
      (i) => i.getAttribute('label') === 'Search'
    );
    expect(item).to.exist;
    item.click();
    await aTimeout(50);

    const pinned = more.querySelector('cds-popover');
    expect(pinned.open).to.be.true;
    const field = pinned.querySelector('clabs-wysiwyg-search cds-search');
    field.value = 'fo';
    field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await aTimeout(20);
    expect(pinned.open).to.be.true;
    expect(
      el.shadowRoot.querySelectorAll('.ProseMirror .search-highlight')
    ).to.have.length(1);
  });

  it('enables the table menu only inside a table', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        .extensions=${[Tables]}
        value="<p>Hi</p>"></clabs-wysiwyg>`
    );
    expect(store(el).get('core.table').enabled).to.be.false;
    expect(store(el).get('core.insert-table').enabled).to.be.true;

    store(el).run('core.insert-table');
    expect(el.editor.isActive('table')).to.be.true;
    expect(store(el).get('core.table').enabled).to.be.true;
    expect(store(el).get('core.add-row-after').enabled).to.be.true;
  });

  it('keeps a paragraph after an inserted table', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        .extensions=${[Tables]}
        value="<p>Hi</p>"></clabs-wysiwyg>`
    );
    el.editor.commands.focus('end');
    store(el).run('core.insert-table');
    const { doc } = el.editor.state;
    expect(doc.lastChild.type.name).to.equal('paragraph');
    expect(doc.child(doc.childCount - 2).type.name).to.equal('table');
    // The cursor stays in the first cell.
    expect(el.editor.isActive('tableHeader')).to.be.true;
  });

  it('opens the table actions in a context menu inside a table', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        .extensions=${[Tables]}
        value="<p>Hi</p>"></clabs-wysiwyg>`
    );
    el.editor.commands.focus('end');
    store(el).run('core.insert-table');
    await aTimeout(20);
    /**
     * @returns {HTMLElement | undefined} The open context menu
     */
    const contextMenu = () =>
      [...el.shadowRoot.children].find(
        (child) => child.localName === 'clabs-wysiwyg-menu'
      );
    /**
     * Right-clicks, or opens the menu from the keyboard, over an element.
     * @param {Element} target - Element
     * @param {number} button - 2 for the pointer, 0 for the keyboard
     * @returns {boolean} Whether the browser's menu was prevented
     */
    const open = (target, button) => {
      const box = target.getBoundingClientRect();
      const event = new MouseEvent('contextmenu', {
        bubbles: true,
        composed: true,
        cancelable: true,
        button,
        clientX: box.left + 5,
        clientY: box.top + box.height / 2,
      });
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };

    expect(open(el.shadowRoot.querySelector('td'), 2)).to.be.true;
    await aTimeout(50);
    const menu = contextMenu();
    expect(menu.open).to.be.true;
    expect(el.editor.isActive('tableCell')).to.be.true;
    const items = [
      ...menu.querySelectorAll(
        'cds-menu > cds-menu-item, cds-menu > cds-menu-item-divider'
      ),
    ].map((item) => item.label ?? '-');
    expect(items).to.deep.equal([
      'Add column before',
      'Add column after',
      'Delete column',
      '-',
      'Add row before',
      'Add row after',
      'Delete row',
      '-',
      'Merge cells',
      'Split cell',
      '-',
      'Delete table',
    ]);
    [...menu.querySelectorAll('cds-menu-item')]
      .find((item) => item.label === 'Add row after')
      .click();
    await aTimeout(20);
    expect(el.shadowRoot.querySelectorAll('tr')).to.have.length(4);
    expect(contextMenu()).to.not.exist;

    // From the keyboard (Shift+F10), at the cursor.
    expect(open(el.editor.view.dom, 0)).to.be.true;
    await aTimeout(50);
    expect(contextMenu().open).to.be.true;
    contextMenu().onClose(true);
    await aTimeout(20);
    expect(contextMenu()).to.not.exist;

    // Outside a table, or read-only, the browser's menu opens.
    expect(open(el.shadowRoot.querySelector('.ProseMirror > p'), 2)).to.be
      .false;
    el.readonly = true;
    await el.updateComplete;
    expect(open(el.shadowRoot.querySelector('td'), 2)).to.be.false;
    await aTimeout(20);
    expect(contextMenu()).to.not.exist;
  });

  it('nests list types and indentation in one List menu', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        .extensions=${[Lists]}
        value="<p>Hi</p>"></clabs-wysiwyg>`
    );
    const list = action(el, 'core.list');
    /** @returns {string} Markup of the menu trigger's icon */
    const icon = () => list.querySelector('cds-icon-button svg').innerHTML;
    const bulleted = icon();
    expect(store(el).get('core.list').active).to.be.false;

    list.querySelector('cds-icon-button').click();
    await aTimeout(20);
    const menu = list.querySelector('cds-menu');
    expect(menu.open).to.be.true;
    const labels = [
      ...menu.querySelectorAll(
        ':scope > cds-menu-item-selectable, :scope > cds-menu-item, :scope > cds-menu-item-divider'
      ),
    ].map((item) => item.getAttribute('label') ?? '---');
    expect(labels).to.deep.equal([
      'Bulleted list',
      'Checked list',
      'Numbered list',
      '---',
      'Indent more',
      'Indent less',
    ]);

    [...menu.querySelectorAll('cds-menu-item-selectable')]
      .find((item) => item.getAttribute('label') === 'Numbered list')
      .click();
    await list.updateComplete;
    expect(el.editor.getHTML()).to.contain('<ol>');
    expect(store(el).get('core.list').active).to.be.true;
    expect(store(el).get('core.list').value).to.equal('orderedList');
    expect(icon()).to.not.equal(bulleted);
  });

  it('indents task items as well as list items', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        .extensions=${[Lists]}
        value='<ul data-type="taskList"><li data-type="taskItem" data-checked="false"><p>One</p></li><li data-type="taskItem" data-checked="false"><p>Two</p></li></ul>'></clabs-wysiwyg>`
    );
    el.editor.commands.setTextSelection(el.editor.state.doc.content.size - 3);
    expect(store(el).get('core.indent').enabled).to.be.true;
    store(el).run('core.indent');
    expect(el.editor.getJSON().content[0].content).to.have.length(1);
  });

  it('enables undo, redo and the clipboard only when they can act', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        .extensions=${[History, Clipboard]}
        value="<p>Hello</p>"></clabs-wysiwyg>`
    );
    // The toolbar, and the store helper with it, goes away when read-only.
    const actions = store(el);
    el.editor.commands.setTextSelection(1);
    await aTimeout(0);
    expect(actions.get('core.undo').enabled).to.be.false;
    expect(actions.get('core.redo').enabled).to.be.false;
    expect(actions.get('core.cut').enabled).to.be.false;
    expect(actions.get('core.copy').enabled).to.be.false;
    expect(actions.get('core.paste').enabled).to.be.true;

    el.editor.commands.insertContent('x');
    el.editor.commands.setTextSelection({ from: 1, to: 3 });
    await aTimeout(0);
    expect(actions.get('core.undo').enabled).to.be.true;
    expect(actions.get('core.cut').enabled).to.be.true;
    expect(actions.get('core.copy').enabled).to.be.true;

    actions.run('core.undo');
    await aTimeout(0);
    expect(actions.get('core.redo').enabled).to.be.true;

    el.readonly = true;
    await el.updateComplete;
    await aTimeout(0);
    expect(actions.get('core.cut').enabled).to.be.false;
    expect(actions.get('core.paste').enabled).to.be.false;
  });

  it('toggles code blocks and blockquotes', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        .extensions=${[Blocks]}
        value="<p>Quote</p>"></clabs-wysiwyg>`
    );
    el.editor.commands.setTextSelection(2);
    store(el).run('core.blockquote');
    await aTimeout(0);
    expect(el.value).to.contain('<blockquote>');
    expect(store(el).get('core.blockquote').active).to.be.true;
    store(el).run('core.blockquote');
    store(el).run('core.code-block');
    await aTimeout(0);
    expect(el.value).to.contain('<pre>');
    expect(store(el).get('core.code-block').active).to.be.true;
  });

  it('inserts an image by URL and rejects invalid ones', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        .extensions=${[Insert.configure({ image: true })]}
        value="<p>Hi</p>"></clabs-wysiwyg>`
    );
    el.editor.commands.setTextSelection(3);
    expect(store(el).run('core.image', 'not a url')).to.be.false;
    expect(store(el).run('core.image', 'example.com/a.png')).to.be.true;
    await aTimeout(0);
    expect(el.value).to.contain('src="https://example.com/a.png"');
  });

  it('keeps arrow keys inside text fields of the toolbar', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        .extensions=${[Insert.configure({ image: true })]}></clabs-wysiwyg>`
    );
    await open(action(el, 'core.image'));
    const field = action(el, 'core.image').querySelector('cds-text-input');
    await field.updateComplete;
    const input = field.shadowRoot.querySelector('input');
    input.value = 'abc';
    input.setSelectionRange(1, 1);
    const event = new KeyboardEvent('keydown', {
      key: 'ArrowLeft',
      bubbles: true,
      composed: true,
      cancelable: true,
    });
    input.dispatchEvent(event);
    expect(event.defaultPrevented).to.be.false;
  });

  it('leaves the search field with arrow keys at the edges of its text', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        style="inline-size: 1200px"
        .extensions=${[Search, Alignment]}></clabs-wysiwyg>`
    );
    await aTimeout(50);
    const field = el.shadowRoot.querySelector(
      'clabs-wysiwyg-search cds-search'
    );
    await field.updateComplete;
    field.focus();
    const input = field.shadowRoot.querySelector('input');
    input.value = 'ab';
    /**
     * @param {string} key - Arrow key
     * @param {number} caret - Caret position
     * @returns {KeyboardEvent} Dispatched event
     */
    const press = (key, caret) => {
      input.setSelectionRange(caret, caret);
      const event = new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        composed: true,
        cancelable: true,
      });
      input.dispatchEvent(event);
      return event;
    };
    expect(press('ArrowRight', 1).defaultPrevented).to.be.false;
    expect(press('ArrowRight', 2).defaultPrevented).to.be.true;
    expect(
      el.shadowRoot.activeElement.closest('clabs-wysiwyg-action').action.id
    ).to.equal('core.align');
  });
});

describe('Carbon text toolbar pattern', () => {
  it('lays out the anatomy in order with sentence-case labels', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        style="inline-size: 2400px"
        .extensions=${TEXT_TOOLBAR}></clabs-wysiwyg>`
    );
    await aTimeout(50);
    const groups = [
      ...el.shadowRoot.querySelectorAll('clabs-wysiwyg-toolbar [data-group]'),
    ].map((g) => g.dataset.group);
    expect(groups).to.deep.equal([
      'actions',
      'formatting',
      'paragraph',
      'attachment',
      'search',
    ]);
    const labels = el.controller.actions
      .groups('toolbar')
      .reduce((all, g) => [...all, ...g.actions.map((a) => a.label)], []);
    expect(labels).to.deep.equal([
      'Undo',
      'Redo',
      'Cut',
      'Copy',
      'Paste',
      'Typeface',
      'Type size',
      'Bold',
      'Italic',
      'Underline',
      'Text color',
      'Alignment',
      'List',
      'Attachment',
      'Link',
      'Search',
    ]);
    expect(
      el.shadowRoot.querySelector('clabs-wysiwyg-toolbar').getAttribute('role')
    ).to.equal('toolbar');
  });

  it('separates dropdowns and categories with dividers', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        style="inline-size: 2400px"
        .extensions=${TEXT_TOOLBAR}></clabs-wysiwyg>`
    );
    await aTimeout(50);
    /**
     * @param {string} id - action id
     * @returns {boolean} Whether a divider precedes the action
     */
    const separated = (id) => action(el, id).hasAttribute('data-separated');
    expect(separated('core.typeface')).to.be.false;
    expect(separated('core.type-size')).to.be.true;
    expect(separated('core.bold')).to.be.true;
    expect(separated('core.italic')).to.be.false;
    expect(separated('core.text-color')).to.be.true;
  });

  it('grows dropdowns and search to fill their row', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        style="inline-size: 2400px"
        .extensions=${TEXT_TOOLBAR}></clabs-wysiwyg>`
    );
    await aTimeout(50);
    const toolbar = el.shadowRoot.querySelector('clabs-wysiwyg-toolbar');
    const groups = [...toolbar.querySelectorAll('[data-group]')];
    const last = groups[groups.length - 1].getBoundingClientRect();
    const typeface = action(el, 'core.typeface').firstElementChild;
    expect(typeface.getBoundingClientRect().width).to.be.above(160);
    expect(last.right).to.be.closeTo(toolbar.getBoundingClientRect().right, 2);
  });

  it('keeps the More menu open when a tap does not take focus', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        style="inline-size: 200px"
        .extensions=${ALL}></clabs-wysiwyg>`
    );
    await aTimeout(100);
    const more = el.shadowRoot.querySelector('.clabs-wysiwyg__toolbar-more');
    more.querySelector('cds-icon-button').click();
    await aTimeout(50);
    const menu = more.querySelector('clabs-wysiwyg-menu');
    const item = [...menu.querySelectorAll('cds-menu > cds-menu-item')].find(
      (i) => i.hasSubmenu
    );
    item.focus();
    // iOS Safari: the tap presses, blurs the focused item, then clicks.
    item.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, composed: true })
    );
    item.blur();
    item.click();
    item.dispatchEvent(
      new PointerEvent('pointerup', { bubbles: true, composed: true })
    );
    await aTimeout(50);
    expect(menu.open).to.be.true;
    expect(item.submenuOpen).to.be.true;

    document.body.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, composed: true })
    );
    await aTimeout(50);
    expect(menu.open).to.be.false;
  });

  it('opens submenus on the tap, not on hover, after a touch', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        style="inline-size: 200px"
        .extensions=${ALL}></clabs-wysiwyg>`
    );
    await aTimeout(100);
    const more = el.shadowRoot.querySelector('.clabs-wysiwyg__toolbar-more');
    more.querySelector('cds-icon-button').click();
    await aTimeout(50);
    const menu = more.querySelector('clabs-wysiwyg-menu');
    const [first, second] = [
      ...menu.querySelectorAll('cds-menu > cds-menu-item'),
    ].filter((i) => i.hasSubmenu);
    /**
     * Taps an item the way iOS does: touch, hover, then click.
     * @param {HTMLElement} item - Menu item
     */
    const tap = (item) => {
      item.dispatchEvent(
        new PointerEvent('pointerdown', {
          pointerType: 'touch',
          bubbles: true,
          composed: true,
        })
      );
      item.dispatchEvent(new MouseEvent('mouseenter', { composed: true }));
    };
    tap(first);
    await aTimeout(300);
    expect(first.submenuOpen).to.be.false;
    first.click();
    await aTimeout(50);
    expect(first.submenuOpen).to.be.true;

    tap(second);
    second.click();
    await aTimeout(50);
    expect(second.submenuOpen).to.be.true;
    expect(first.submenuOpen).to.be.false;
    expect(menu.open).to.be.true;

    menu.querySelector('cds-menu').dispatchEvent(
      new PointerEvent('pointerdown', {
        pointerType: 'touch',
        bubbles: true,
        composed: true,
      })
    );
    await aTimeout(50);
    expect(second.submenuOpen).to.be.false;
    expect(menu.open).to.be.true;
  });

  it('lets pickers reach past the edge of the toolbar', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        style="inline-size: 600px"
        .extensions=${ALL}></clabs-wysiwyg>`
    );
    await aTimeout(100);
    const toolbar = el.shadowRoot.querySelector('clabs-wysiwyg-toolbar');
    expect(getComputedStyle(toolbar).overflowX).to.equal('visible');
    // Groups overlap the container's border by 1px (`margin-inline-end`).
    expect(toolbar.scrollWidth).to.be.at.most(toolbar.clientWidth + 1);
  });

  it('follows Carbon menu limits in the More menu', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        style="inline-size: 200px"
        .extensions=${ALL}></clabs-wysiwyg>`
    );
    await aTimeout(100);
    const more = el.shadowRoot.querySelector('.clabs-wysiwyg__toolbar-more');
    more.querySelector('cds-icon-button').click();
    await aTimeout(50);
    const menu = more.querySelector('cds-menu');
    const entries = [...menu.children].filter(
      (child) => child.tagName !== 'CDS-MENU-ITEM-DIVIDER'
    );
    // At most 12 entries, and one submenu level: no submenu item opens a
    // submenu of its own.
    expect(entries.length).to.be.at.most(12);
    const labels = entries.map((item) => item.getAttribute('label'));
    expect(labels).to.include.members([
      'Edit',
      'Style',
      'Text color',
      'Alignment',
      'List',
      'Insert',
    ]);
    for (const entry of entries) {
      for (const child of entry.querySelectorAll(':scope > [slot="submenu"]')) {
        expect(
          child.querySelector(':scope > [slot="submenu"]'),
          `${entry.getAttribute('label')} > ${child.getAttribute('label')}`
        ).to.not.exist;
      }
    }
    const style = entries.find(
      (item) => item.getAttribute('label') === 'Style'
    );
    expect(
      [...style.querySelectorAll(':scope > [slot="submenu"]')].map((item) =>
        item.getAttribute('label')
      )
    ).to.deep.equal(['Bold', 'Italic', 'Underline', 'Strikethrough', 'Code']);
  });

  it('wraps onto two rows before moving actions into the More menu', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        style="inline-size: 480px"
        .extensions=${ALL}></clabs-wysiwyg>`
    );
    await aTimeout(100);
    const toolbarEl = el.shadowRoot.querySelector('clabs-wysiwyg-toolbar');
    const groups = [
      ...toolbarEl.querySelectorAll(':scope > clabs-roving-tabindex > div'),
    ];
    const rows = new Set(groups.map((g) => g.getBoundingClientRect().top));
    expect(rows.size).to.equal(2);
    // As in Carbon's small text toolbar: the dropdowns, color, alignment,
    // link and search stay; undo, formatting buttons and lists move.
    const shown = [
      ...toolbarEl.querySelectorAll(
        '[data-group] > clabs-wysiwyg-action[data-action]'
      ),
    ].map((a) => a.dataset.action);
    expect(shown).to.include.members([
      'core.typeface',
      'core.type-size',
      'core.text-color',
      'core.align',
      'core.link',
      'core.search',
    ]);
    expect(shown).to.not.include.members(['core.undo', 'core.bold']);
  });

  it('keeps one row with toolbar-rows="1"', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        style="inline-size: 640px"
        toolbar-rows="1"
        .extensions=${ALL}></clabs-wysiwyg>`
    );
    await aTimeout(100);
    const groups = [
      ...el.shadowRoot.querySelectorAll(
        'clabs-wysiwyg-toolbar > clabs-roving-tabindex > div'
      ),
    ];
    const rows = new Set(groups.map((g) => g.getBoundingClientRect().top));
    expect(rows.size).to.equal(1);
  });

  it('keeps search in the toolbar when space runs out', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        style="inline-size: 400px"
        .extensions=${ALL}></clabs-wysiwyg>`
    );
    await aTimeout(100);
    const toolbarEl = el.shadowRoot.querySelector('clabs-wysiwyg-toolbar');
    const visible = [
      ...toolbarEl.querySelectorAll(
        ':scope > clabs-roving-tabindex > [data-group]'
      ),
    ].map((g) => g.dataset.group);
    expect(visible).to.include('search');
    expect(toolbarEl.querySelector('.clabs-wysiwyg__toolbar-more')).to.exist;
    const hidden = toolbarEl
      .querySelector('clabs-wysiwyg-menu')
      .groups.map((group) => group.id);
    expect(hidden).to.not.include('search');
  });

  it('sizes menus at every nesting level with the configured size', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        style="inline-size: 200px"
        toolbar-size="sm"
        .extensions=${ALL}></clabs-wysiwyg>`
    );
    await aTimeout(100);
    const more = el.shadowRoot.querySelector('.clabs-wysiwyg__toolbar-more');
    more.querySelector('cds-icon-button').click();
    await aTimeout(50);
    const menu = more.querySelector('cds-menu');
    expect(menu.getAttribute('size')).to.equal('sm');
    // Carbon sizes each submenu from its parent element's size, defaulting
    // to lg, so every item down the tree must carry it.
    const items = menu.querySelectorAll(
      'cds-menu-item, cds-menu-item-selectable, cds-menu-item-radio-group'
    );
    expect(items.length).to.be.greaterThan(20);
    for (const item of items) {
      expect(item.getAttribute('size'), item.getAttribute('label')).to.equal(
        'sm'
      );
    }
  });

  it('reserves checkmark and icon columns only where a menu needs them', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        style="inline-size: 200px"
        .extensions=${ALL}></clabs-wysiwyg>`
    );
    await aTimeout(100);
    const more = el.shadowRoot.querySelector('.clabs-wysiwyg__toolbar-more');
    more.querySelector('cds-icon-button').click();
    await aTimeout(100);
    const menu = more.querySelector('cds-menu');
    /**
     * @param {Element} m - Carbon menu
     * @returns {boolean} Whether it reserves a checkmark column
     */
    const selectable = (m) =>
      m.shadowRoot
        .querySelector('.cds--menu')
        .classList.contains('cds--menu--with-selectable-items');
    // Selectable items nested in submenus must not mark the root menu.
    expect(selectable(menu)).to.be.false;
    const style = menu.querySelector(':scope > cds-menu-item[label="Style"]');
    expect(selectable(style.shadowRoot.querySelector('cds-menu'))).to.be.true;
    // Every item that can show an icon has one; radio options can't.
    const items = Array.from(
      menu.querySelectorAll('cds-menu-item, cds-menu-item-selectable')
    ).filter((item) => !item.closest('cds-menu-item-radio-group'));
    for (const item of items) {
      expect(
        item.querySelector(':scope > [slot="render-icon"]'),
        item.getAttribute('label')
      ).to.exist;
    }
  });

  it('shows search as a field and never clips dropdown lists', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        style="inline-size: 1100px"
        .extensions=${TEXT_TOOLBAR}></clabs-wysiwyg>`
    );
    await aTimeout(50);
    const toolbarEl = el.shadowRoot.querySelector('clabs-wysiwyg-toolbar');
    const field = toolbarEl.querySelector('clabs-wysiwyg-search cds-search');
    expect(field).to.exist;
    expect(field.hasAttribute('expandable')).to.be.false;
    expect(field.offsetWidth).to.be.at.least(160);

    // Typing in the search must not move it into the More menu.
    field.value = 'a';
    field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await aTimeout(50);
    expect(toolbarEl.querySelector('clabs-wysiwyg-search cds-search')).to.equal(
      field
    );

    // A scrolling or hidden toolbar would clip open dropdown lists.
    const style = getComputedStyle(toolbarEl);
    expect(style.overflowY).to.equal('visible');
    expect(style.overflowX).to.equal('visible');
  });

  it('sets the type size and clears it with Default', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        .extensions=${[Typeface, TypeSize]}
        value="<p>Hi</p>"></clabs-wysiwyg>`
    );
    el.editor.commands.selectAll();
    expect(store(el).run('core.type-size', '20px')).to.be.true;
    expect(el.editor.getHTML()).to.contain('font-size: 20px');
    expect(store(el).get('core.type-size').value).to.equal('20px');
    store(el).run('core.type-size', '');
    expect(el.editor.getHTML()).to.not.contain('font-size');
  });

  it('lists attached files below the text and removes them', async () => {
    const el = await ready(
      html`<clabs-wysiwyg .extensions=${[Attachment]}></clabs-wysiwyg>`
    );
    const file = new File(['x'], 'notes.txt', { type: 'text/plain' });
    // Capture the picker instead of opening it.
    let input;
    const { click } = HTMLInputElement.prototype;
    HTMLInputElement.prototype.click = function () {
      input = this;
    };
    try {
      store(el).run('core.attach');
    } finally {
      HTMLInputElement.prototype.click = click;
    }
    expect(input.type).to.equal('file');
    const data = new DataTransfer();
    data.items.add(file);
    input.files = data.files;
    setTimeout(() => input.dispatchEvent(new Event('change')));
    const { detail } = await oneEvent(el, 'clabs-wysiwyg-attachments-change');
    expect(detail.files).to.deep.equal([file]);

    const footer = el.shadowRoot.querySelector('[part="footer"]');
    await aTimeout(10);
    const item = footer.querySelector('cds-file-uploader-item');
    expect(item).to.exist;
    expect(item.textContent).to.contain('notes.txt');

    item.dispatchEvent(
      new CustomEvent('cds-file-uploader-item-beingdeleted', {
        bubbles: true,
        cancelable: true,
        composed: true,
      })
    );
    await aTimeout(10);
    expect(el.editor.storage.attachment.files).to.have.length(0);
    expect(footer.querySelector('cds-file-uploader-item')).to.not.exist;
  });

  it('attaches files dropped on the document that meet the options', async () => {
    const el = await ready(
      html`<clabs-wysiwyg
        .extensions=${[
          Attachment.configure({ accept: '.txt,image/*', maxSize: 4 }),
        ]}
        value="<p>Hi</p>"></clabs-wysiwyg>`
    );
    /**
     * Drops files on the document.
     * @param {File[]} files - Files
     * @returns {boolean} Whether the browser's handling was prevented
     */
    const drop = (files) => {
      const data = new DataTransfer();
      files.forEach((file) => data.items.add(file));
      const box = el.editor.view.dom.getBoundingClientRect();
      const event = new DragEvent('drop', {
        bubbles: true,
        cancelable: true,
        dataTransfer: data,
        clientX: box.left + 5,
        clientY: box.top + 5,
      });
      el.editor.view.dom.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const notes = new File(['x'], 'notes.txt', { type: 'text/plain' });
    const photo = new File(['x'], 'photo.png', { type: 'image/png' });
    const big = new File(['too big'], 'big.txt', { type: 'text/plain' });
    const sheet = new File(['x'], 'sheet.csv', { type: 'text/csv' });

    expect(drop([notes, photo, big, sheet])).to.be.true;
    expect(el.editor.storage.attachment.files).to.deep.equal([notes, photo]);
    // Files are attachments, not part of the document.
    expect(el.value).to.equal('<p>Hi</p>');

    el.readonly = true;
    await el.updateComplete;
    drop([notes]);
    expect(el.editor.storage.attachment.files).to.have.length(2);
  });
});
