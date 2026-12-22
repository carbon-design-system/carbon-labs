/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { html, fixture, expect, oneEvent, nextFrame } from '@open-wc/testing';
import '../components/wysiwyg/wysiwyg.ts';
import { TextFormatting } from '../components/wysiwyg/src/extensions/text-formatting.ts';
import { EditorController } from '../components/wysiwyg/src/core/index.ts';

/**
 * Returns the ProseMirror root inside an editor element.
 * @param {HTMLElement} el - clabs-wysiwyg element
 * @returns {HTMLElement} Editing region
 */
const prosemirror = (el) => el.shadowRoot.querySelector('.ProseMirror');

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
  return el;
};

describe('clabs-wysiwyg', () => {
  describe('rendering', () => {
    it('renders with no attributes and an accessible editing region', async () => {
      const el = await ready(html`<clabs-wysiwyg></clabs-wysiwyg>`);
      const pm = prosemirror(el);

      expect(pm).to.exist;
      expect(pm.getAttribute('role')).to.equal('textbox');
      expect(pm.getAttribute('aria-multiline')).to.equal('true');
      expect(pm.getAttribute('aria-label')).to.equal('Rich text editor');
      await expect(el).shadowDom.to.be.accessible();
    });

    it('renders initial value and exposes parts', async () => {
      const el = await ready(
        html`<clabs-wysiwyg value="<p>Hello</p>"></clabs-wysiwyg>`
      );

      expect(prosemirror(el).textContent).to.equal('Hello');
      expect(el.shadowRoot.querySelector('[part="container"]')).to.exist;
      expect(el.shadowRoot.querySelector('[part="editor"]')).to.exist;
    });

    it('omits the toolbar when no extension renders one', async () => {
      const el = await ready(html`<clabs-wysiwyg></clabs-wysiwyg>`);
      expect(el.shadowRoot.querySelector('[part="toolbar"]')).to.not.exist;
    });

    it('renders the toolbar for toolbar extensions', async () => {
      const el = await ready(
        html`<clabs-wysiwyg .extensions=${[TextFormatting]}></clabs-wysiwyg>`
      );
      expect(el.shadowRoot.querySelector('[part="toolbar"]')).to.exist;
    });
  });

  describe('reactive properties', () => {
    it('updates the document when value changes after creation', async () => {
      const el = await ready(
        html`<clabs-wysiwyg value="<p>One</p>"></clabs-wysiwyg>`
      );

      el.value = '<p>Two</p>';
      await el.updateComplete;

      expect(prosemirror(el).textContent).to.equal('Two');
      expect(el.json.content[0].content[0].text).to.equal('Two');
    });

    it('does not emit a change event for programmatic value changes', async () => {
      const el = await ready(html`<clabs-wysiwyg></clabs-wysiwyg>`);
      let fired = false;
      el.addEventListener('clabs-wysiwyg-change', () => (fired = true));

      el.value = '<p>Set by code</p>';
      await el.updateComplete;
      await nextFrame();

      expect(fired).to.be.false;
    });

    it('toggles editing with readonly and hides the toolbar', async () => {
      const el = await ready(
        html`<clabs-wysiwyg .extensions=${[TextFormatting]}></clabs-wysiwyg>`
      );

      el.readonly = true;
      await el.updateComplete;
      expect(el.editor.isEditable).to.be.false;
      expect(prosemirror(el).getAttribute('aria-readonly')).to.equal('true');
      expect(el.shadowRoot.querySelector('[part="toolbar"]')).to.not.exist;

      el.readonly = false;
      await el.updateComplete;
      expect(el.editor.isEditable).to.be.true;
      expect(el.shadowRoot.querySelector('[part="toolbar"]')).to.exist;
    });

    it('disables editing and makes the toolbar inert', async () => {
      const el = await ready(
        html`<clabs-wysiwyg
          disabled
          .extensions=${[TextFormatting]}></clabs-wysiwyg>`
      );

      expect(el.editor.isEditable).to.be.false;
      expect(
        el.shadowRoot.querySelector('[part="toolbar"]').hasAttribute('inert')
      ).to.be.true;
    });

    it('recreates the editor and keeps content when extensions change', async () => {
      const el = await ready(
        html`<clabs-wysiwyg value="<p>Keep me</p>"></clabs-wysiwyg>`
      );
      const first = el.editor;

      const recreated = oneEvent(el, 'clabs-wysiwyg-ready');
      el.extensions = [TextFormatting];
      await recreated;

      expect(el.editor).to.not.equal(first);
      expect(first.isDestroyed).to.be.true;
      expect(prosemirror(el).textContent).to.equal('Keep me');
    });

    it('shows the placeholder only while empty', async () => {
      const el = await ready(
        html`<clabs-wysiwyg placeholder="Write here"></clabs-wysiwyg>`
      );
      const pm = prosemirror(el);

      expect(pm.hasAttribute('data-empty')).to.be.true;
      expect(pm.getAttribute('data-placeholder')).to.equal('Write here');

      el.value = '<p>Text</p>';
      await el.updateComplete;
      expect(pm.hasAttribute('data-empty')).to.be.false;
    });
  });

  describe('events', () => {
    it('emits one change event per burst of edits with html and json', async () => {
      const el = await ready(html`<clabs-wysiwyg></clabs-wysiwyg>`);
      let count = 0;
      el.addEventListener('clabs-wysiwyg-change', () => count++);

      const changed = oneEvent(el, 'clabs-wysiwyg-change');
      el.editor.commands.insertContent('a');
      el.editor.commands.insertContent('b');
      const { detail } = await changed;
      await nextFrame();

      expect(count).to.equal(1);
      expect(detail.html).to.equal('<p>ab</p>');
      expect(detail.json.type).to.equal('doc');
      expect(el.value).to.equal('<p>ab</p>');
    });

    it('reports an empty document as an empty string', async () => {
      const el = await ready(
        html`<clabs-wysiwyg value="<p>x</p>"></clabs-wysiwyg>`
      );

      const changed = oneEvent(el, 'clabs-wysiwyg-change');
      el.editor.commands.clearContent(true);
      const { detail } = await changed;

      expect(detail.html).to.equal('');
      expect(el.value).to.equal('');
    });

    it('emits focus and blur', async () => {
      const el = await ready(html`<clabs-wysiwyg></clabs-wysiwyg>`);

      const focused = oneEvent(el, 'clabs-wysiwyg-focus');
      el.focus();
      await focused;

      const blurred = oneEvent(el, 'clabs-wysiwyg-blur');
      el.blur();
      await blurred;
    });
  });

  describe('forms', () => {
    it('submits the value under its name', async () => {
      const form = await fixture(html`
        <form>
          <clabs-wysiwyg name="body" value="<p>Hi</p>"></clabs-wysiwyg>
        </form>
      `);
      const el = form.querySelector('clabs-wysiwyg');
      if (!el.editor) {
        await oneEvent(el, 'clabs-wysiwyg-ready');
      }

      expect(new FormData(form).get('body')).to.equal('<p>Hi</p>');
      expect(el.form).to.equal(form);
    });

    it('is invalid while required and empty', async () => {
      const form = await fixture(html`
        <form><clabs-wysiwyg name="body" required></clabs-wysiwyg></form>
      `);
      const el = form.querySelector('clabs-wysiwyg');
      if (!el.editor) {
        await oneEvent(el, 'clabs-wysiwyg-ready');
      }

      expect(form.checkValidity()).to.be.false;

      el.value = '<p>Filled</p>';
      await el.updateComplete;
      expect(form.checkValidity()).to.be.true;
    });

    it('restores the initial value on form reset', async () => {
      const form = await fixture(html`
        <form>
          <clabs-wysiwyg name="body" value="<p>Initial</p>"></clabs-wysiwyg>
        </form>
      `);
      const el = form.querySelector('clabs-wysiwyg');
      if (!el.editor) {
        await oneEvent(el, 'clabs-wysiwyg-ready');
      }

      el.value = '<p>Edited</p>';
      await el.updateComplete;
      form.reset();
      await el.updateComplete;

      expect(el.value).to.equal('<p>Initial</p>');
      expect(prosemirror(el).textContent).to.equal('Initial');
    });

    it('is disabled by a disabled fieldset and not submitted', async () => {
      const form = await fixture(html`
        <form>
          <fieldset disabled>
            <clabs-wysiwyg name="body" value="<p>Hi</p>"></clabs-wysiwyg>
          </fieldset>
        </form>
      `);
      const el = form.querySelector('clabs-wysiwyg');
      if (!el.editor) {
        await oneEvent(el, 'clabs-wysiwyg-ready');
      }
      await el.updateComplete;

      expect(el.editor.isEditable).to.be.false;
      expect(new FormData(form).has('body')).to.be.false;
    });
  });

  describe('lifecycle', () => {
    it('destroys the editor on removal and recreates it on reattach', async () => {
      const el = await ready(
        html`<clabs-wysiwyg value="<p>Moved</p>"></clabs-wysiwyg>`
      );
      const parent = el.parentNode;
      const first = el.editor;

      el.remove();
      expect(first.isDestroyed).to.be.true;
      expect(el.editor).to.be.null;

      parent.appendChild(el);
      expect(el.editor).to.exist;
      expect(prosemirror(el).textContent).to.equal('Moved');
    });
  });
});

describe('EditorController', () => {
  it('works without Lit or Carbon', () => {
    const element = document.createElement('div');
    document.body.appendChild(element);
    const controller = new EditorController({
      element,
      content: '<p>Plain</p>',
    });

    controller.create();
    expect(controller.getHTML()).to.equal('<p>Plain</p>');

    controller.update({ editable: false });
    expect(controller.editor.isEditable).to.be.false;

    controller.destroy();
    expect(controller.editor).to.be.null;
    element.remove();
  });
});
