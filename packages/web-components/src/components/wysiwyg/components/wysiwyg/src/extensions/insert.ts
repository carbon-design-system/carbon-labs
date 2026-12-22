/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Extension } from '@tiptap/core';
import LinkIcon from '@carbon/icons/es/link/16.js';
import ImageIcon from '@carbon/icons/es/image/16.js';
import { Link } from '@tiptap/extension-link';
import { Image } from '@tiptap/extension-image';
import type { ActionContext, ActionDescriptor } from '../core/index.js';

/**
 * Normalizes and validates a user-entered URL.
 * Prepends https:// when no protocol is present, and requires a host such
 * as `example.com` or `localhost`.
 * @param {string | undefined} value - Raw input value
 * @returns {string | null} The normalized URL, or null if empty/invalid
 */
const normalizeUrl = (value?: string): string | null => {
  const trimmed = value?.trim();
  // Some browsers accept spaces in hosts, so reject them up front.
  if (!trimmed || /\s/.test(trimmed)) {
    return null;
  }
  const url = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const { hostname } = new URL(url);
    return hostname === 'localhost' || hostname.includes('.') ? url : null;
  } catch {
    return null;
  }
};

/**
 * Applies a URL, or announces that it is invalid.
 * @param {ActionContext} ctx - Context
 * @param {unknown} value - Text the user entered
 * @param {(url: string) => boolean} apply - Applies a valid URL
 * @returns {boolean} Whether it ran
 */
const withUrl = (
  { host }: ActionContext,
  value: unknown,
  apply: (url: string) => boolean
): boolean => {
  const url = normalizeUrl(String(value ?? ''));
  if (!url) {
    host.announce(host.localize('core.invalid-url', 'Enter a valid URL'));
    return false;
  }
  return apply(url);
};

export interface InsertOptions {
  /**
   * Also offer an Image action that inserts an image by URL. The text
   * toolbar pattern attaches files instead; images in content are always
   * supported.
   */
  image: boolean;
}

export const Insert = Extension.create<InsertOptions>({
  name: 'insert',

  /** @returns {InsertOptions} Defaults */
  addOptions: () => ({ image: false }),
  /** Adds the Link and Image extensions */
  addExtensions: () => [
    Link.configure({
      openOnClick: false,
      autolink: false,
      defaultProtocol: 'https',
    }),
    Image.configure({
      inline: true,
      allowBase64: true,
      HTMLAttributes: { class: 'editor-image' },
      resize: {
        enabled: true,
        directions: [
          'top',
          'bottom',
          'left',
          'right',
          'top-left',
          'top-right',
          'bottom-left',
          'bottom-right',
        ],
        minWidth: 50,
        minHeight: 50,
        alwaysPreserveAspectRatio: true,
      },
    } as any),
  ],

  /** Declares the link action and, if configured, the image action */
  addActions() {
    const link: ActionDescriptor = {
      id: 'core.link',
      group: 'attachment',
      order: 20,
      priority: 20,
      label: 'Link',
      icon: LinkIcon,
      kind: 'input',
      placeholder: 'Paste link',
      /**
       * Links the selection or updates the link at the cursor. An empty
       * field removes the link.
       * @param {ActionContext} ctx - Context
       * @param {unknown} value - URL, or empty to remove the link
       * @returns {boolean} Whether it ran
       */
      run: (ctx: ActionContext, value: unknown) => {
        const { editor } = ctx;
        if (!String(value ?? '').trim()) {
          return (
            editor.isActive('link') &&
            editor.chain().focus().extendMarkRange('link').unsetLink().run()
          );
        }
        return withUrl(ctx, value, (href) =>
          editor.chain().focus().extendMarkRange('link').setLink({ href }).run()
        );
      },
      /**
       * @param {ActionContext} ctx - Context
       * @returns {boolean} Whether text is selected or a link is at the cursor
       */
      isEnabled: ({ editor }: ActionContext) =>
        editor.can().setLink({ href: '' }) &&
        (!editor.state.selection.empty || editor.isActive('link')),
      /**
       * @param {ActionContext} ctx - Context
       * @returns {boolean} Whether a link is at the cursor
       */
      isActive: ({ editor }: ActionContext) => editor.isActive('link'),
      /**
       * Reopens the field when the user selects the text of a link, so it
       * can be edited or deleted.
       * @param {ActionContext} ctx - Context
       * @returns {boolean} Whether link text is selected
       */
      reveal: ({ editor }: ActionContext) =>
        !editor.state.selection.empty && editor.isActive('link'),
      /**
       * @param {ActionContext} ctx - Context
       * @returns {string} URL of the link at the cursor
       */
      value: ({ editor }: ActionContext) =>
        editor.getAttributes('link').href ?? '',
    };
    if (!this.options.image) {
      return [link];
    }
    return [
      link,
      {
        id: 'core.image',
        group: 'attachment',
        order: 30,
        priority: 10,
        label: 'Image',
        icon: ImageIcon,
        kind: 'input',
        placeholder: 'Paste image URL',
        /**
         * Inserts an image at the cursor.
         * @param {ActionContext} ctx - Context
         * @param {unknown} value - Image URL
         * @returns {boolean} Whether it ran
         */
        run: (ctx: ActionContext, value: unknown) =>
          withUrl(ctx, value, (src) =>
            ctx.editor.chain().focus().setImage({ src }).run()
          ),
        /**
         * @param {ActionContext} ctx - Context
         * @returns {boolean} Whether an image fits at the cursor
         */
        isEnabled: ({ editor }: ActionContext) =>
          editor.can().setImage({ src: 'https://example.com' }),
      },
    ];
  },
});
