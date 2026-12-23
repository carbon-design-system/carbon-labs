/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/**
 * The `weight` attribute: every icon draws its lines at the weight asked
 * for, from the first paint or set after it, hover icons and toggles alike;
 * and the pictogram sizes draw at their size. Server output draws at the
 * weight too, still or not.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

type IconEl = HTMLElement & { updateComplete: Promise<unknown> };

beforeAll(async () => {
  await import('../src/define-all');
});

const made: Element[] = [];
afterEach(() => made.splice(0).forEach((e) => e.remove()));

async function mount(html: string): Promise<IconEl> {
  const root = document.createElement('div');
  root.innerHTML = html;
  document.body.append(root);
  made.push(root);
  const el = root.firstElementChild as IconEl;
  await el.updateComplete;
  return el;
}
/** The drawing: each shape's attributes, in a fixed order (a live change may patch them in another). */
const ink = (el: Element) =>
  [...el.shadowRoot!.querySelector('g[data-mc-ink]')!.querySelectorAll('*')]
    .map((n) =>
      [...n.attributes]
        .map((a) => `${a.name}=${a.value}`)
        .sort()
        .join(' ')
    )
    .join('|');

describe('weight', () => {
  for (const tag of [
    'clabs-motion-icon-folder',
    'clabs-motion-icon-settings',
    'clabs-motion-icon-cloud-upload',
    'clabs-motion-icon-rocket',
    'clabs-motion-icon-analytics',
    'clabs-motion-icon-copy',
    'clabs-motion-icon-microphone-toggle',
  ]) {
    it(`${tag}: draws thinner at the pictogram weight, set first or after`, async () => {
      const icon = ink(await mount(`<${tag}></${tag}>`));
      const art = ink(await mount(`<${tag} weight="pictogram"></${tag}>`));
      expect(art).not.toBe(icon);
      expect(ink(await mount(`<${tag} weight="0.72"></${tag}>`))).toBe(art);
      const el = await mount(`<${tag}></${tag}>`);
      el.setAttribute('weight', 'pictogram');
      await el.updateComplete;
      expect(ink(el)).toBe(art);
      el.removeAttribute('weight');
      await el.updateComplete;
      expect(ink(el)).toBe(icon);
    });
  }

  it('draws at the pictogram sizes', async () => {
    for (const size of [48, 64, 80]) {
      const tag = 'clabs-motion-icon-folder';
      const el = await mount(
        `<${tag} size="${size}" weight="pictogram"></${tag}>`
      );
      expect(el.shadowRoot!.querySelector('svg')!.getAttribute('width')).toBe(
        String(size)
      );
    }
  });

  it('renders on the server at the weight, still or not', async () => {
    const { renderIconHTML, restShapes } = await import('../src/ssr');
    const { shapesMarkup } =
      await import('@carbon-labs/motion-icons-core/engine');
    const { ClabsMotionIconFolder, ClabsMotionIconMicrophoneToggle } =
      await import('../src/index');
    for (const Ctor of [
      ClabsMotionIconFolder,
      ClabsMotionIconMicrophoneToggle,
    ]) {
      const icon = restShapes(Ctor, {});
      const art = restShapes(Ctor, { weight: 'pictogram' });
      expect(art).not.toEqual(icon);
      expect(restShapes(Ctor, { weight: 0.72 })).toEqual(art);
      // No Carbon art at another weight: the still is the rest frame at that weight.
      const html = renderIconHTML(Ctor, {
        weight: 'pictogram',
        animated: 'false',
        size: 64,
      });
      expect(html).toContain(shapesMarkup(art));
      expect(html).toContain('width="64"');
    }
  });
});
