/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Extension } from '@tiptap/core';
import type { Editor } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import AttachmentIcon from '@carbon/icons/es/attachment/16.js';
import { hostOf } from '../core/index.js';
import type { ActionContext, HostContext } from '../core/index.js';
import '../ui/attachments.js';

export interface AttachmentOptions {
  /** File types the picker offers, as for `<input accept>`. */
  accept: string;
  /** Whether several files can be picked at once. */
  multiple: boolean;
  /** Largest accepted file in bytes; 0 for no limit. */
  maxSize: number;
}

export interface AttachmentStorage {
  files: File[];
}

/**
 * @param {Editor} editor - Editor
 * @returns {AttachmentStorage} This editor's attachments
 */
const storageOf = (editor: Editor): AttachmentStorage =>
  (editor.storage as unknown as Record<string, AttachmentStorage>).attachment;

/**
 * Replaces the attached files and tells the host.
 * @param {Editor} editor - Editor
 * @param {HostContext} host - Host
 * @param {File[]} files - New list
 */
const setFiles = (editor: Editor, host: HostContext, files: File[]) => {
  storageOf(editor).files = files;
  host.invalidate(['core.attachments']);
  host.emit('attachments-change', { files });
};

/**
 * Whether a file matches an `accept` list, as the file picker would filter it.
 * @param {File} file - File
 * @param {string} accept - `.pdf, image/*, text/plain`; empty for any
 * @returns {boolean} Whether it matches
 */
const accepts = (file: File, accept: string): boolean => {
  const patterns = accept
    .split(',')
    .map((pattern) => pattern.trim().toLowerCase())
    .filter(Boolean);
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return (
    !patterns.length ||
    patterns.some((pattern) =>
      pattern.startsWith('.')
        ? name.endsWith(pattern)
        : pattern.endsWith('/*')
          ? type.startsWith(pattern.slice(0, -1))
          : type === pattern
    )
  );
};

/**
 * Attaches the files that meet the options and announces the result.
 * @param {Editor} editor - Editor
 * @param {HostContext} host - Host
 * @param {File[]} picked - Picked or dropped files
 * @param {AttachmentOptions} options - Options
 */
const addFiles = (
  editor: Editor,
  host: HostContext,
  picked: File[],
  { accept, maxSize }: AttachmentOptions
) => {
  const fits = picked.filter((file) => accepts(file, accept));
  const accepted = fits.filter((file) => !maxSize || file.size <= maxSize);
  if (accepted.length) {
    setFiles(editor, host, [...storageOf(editor).files, ...accepted]);
  }
  const unsupported = picked.length - fits.length;
  const tooLarge = fits.length - accepted.length;
  /**
   * @param {string} key - Label key
   * @param {string} fallback - English label with `{count}`
   * @param {number} count - Count
   * @returns {string} Message
   */
  const message = (key: string, fallback: string, count: number) =>
    host.localize(key, fallback).replace('{count}', String(count));
  host.announce(
    [
      accepted.length &&
        message(
          'core.attachment-added',
          '{count} files attached',
          accepted.length
        ),
      unsupported &&
        message(
          'core.attachment-unsupported',
          '{count} files are not a supported type',
          unsupported
        ),
      tooLarge &&
        message(
          'core.attachment-too-large',
          '{count} files are too large',
          tooLarge
        ),
    ]
      .filter(Boolean)
      .join('. ')
  );
};

/**
 * Attaches files to the message. Attached files are listed below the
 * editing region with a button to remove each; the host fires
 * `clabs-wysiwyg-attachments-change` with `detail.files` whenever the list
 * changes. Files are not part of the editor's value; products upload them.
 */
export const Attachment = Extension.create<
  AttachmentOptions,
  AttachmentStorage
>({
  name: 'attachment',

  /** @returns {AttachmentOptions} Defaults */
  addOptions: () => ({ accept: '', multiple: true, maxSize: 0 }),

  /** @returns {AttachmentStorage} No files */
  addStorage: () => ({ files: [] }),

  /** Attaches files dropped on the document instead of inserting them */
  addProseMirrorPlugins() {
    const { editor, options } = this;
    return [
      new Plugin({
        key: new PluginKey('attachmentDrop'),
        props: {
          /**
           * @param {unknown} _view - Editor view
           * @param {DragEvent} event - Drop
           * @returns {boolean} Whether the drop was handled
           */
          handleDrop: (_view, event) => {
            const files = [...(event.dataTransfer?.files ?? [])];
            if (!files.length || !editor.isEditable) {
              return false;
            }
            event.preventDefault();
            addFiles(editor, hostOf(editor), files, options);
            return true;
          },
        },
      }),
    ];
  },

  /** Declares the attach button and the list of attached files */
  addActions() {
    const { accept, multiple } = this.options;
    return [
      {
        id: 'core.attach',
        group: 'attachment',
        order: 10,
        priority: 10,
        label: 'Attachment',
        icon: AttachmentIcon,
        /**
         * @param {ActionContext} ctx - Context
         * @returns {boolean} Whether the editor accepts input
         */
        isEnabled: ({ editor }: ActionContext) => editor.isEditable,
        /**
         * Opens the file picker and attaches the chosen files.
         * @param {ActionContext} ctx - Context
         * @returns {boolean} Whether the picker opened
         */
        run: ({ editor, host }: ActionContext) => {
          const input = document.createElement('input');
          input.type = 'file';
          input.accept = accept;
          input.multiple = multiple;
          input.addEventListener('change', () => {
            addFiles(editor, host, [...(input.files ?? [])], this.options);
          });
          input.click();
          return true;
        },
      },
      {
        id: 'core.attachments',
        group: 'attachments',
        label: 'Attached files',
        kind: 'custom' as const,
        element: 'clabs-wysiwyg-attachments',
        surfaces: ['footer'],
        /**
         * @param {ActionContext} ctx - Context
         * @returns {boolean} Whether files can be removed
         */
        isEnabled: ({ editor }: ActionContext) => editor.isEditable,
        /**
         * @param {ActionContext} ctx - Context
         * @returns {File[]} Attached files; a new array on change
         */
        value: ({ editor }: ActionContext) => storageOf(editor).files,
        /**
         * Removes a file.
         * @param {ActionContext} ctx - Context
         * @param {unknown} value - `{ remove: File }`
         * @returns {boolean} Whether it ran
         */
        run: ({ editor, host }: ActionContext, value: unknown) => {
          const file = (value as { remove?: File })?.remove;
          const { files } = storageOf(editor);
          if (!file || !files.includes(file)) {
            return false;
          }
          setFiles(
            editor,
            host,
            files.filter((f) => f !== file)
          );
          host.announce(
            host
              .localize('core.attachment-removed', '{name} removed')
              .replace('{name}', file.name)
          );
          return true;
        },
      },
    ];
  },
});
