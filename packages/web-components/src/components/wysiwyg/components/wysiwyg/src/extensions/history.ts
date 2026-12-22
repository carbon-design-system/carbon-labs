/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Extension } from '@tiptap/core';
import Undo from '@carbon/icons/es/undo/16.js';
import Redo from '@carbon/icons/es/redo/16.js';
import { fromCommand } from '../core/index.js';
import { history, undo, redo } from '@tiptap/pm/history';

export const History = Extension.create({
  name: 'history',

  /** Registers the ProseMirror history plugin */
  addProseMirrorPlugins() {
    return [history()];
  },

  /** Adds undo and redo commands */
  addCommands() {
    return {
      /** Undo command */
      undo:
        () =>
        ({ state, dispatch }) =>
          undo(state, dispatch),
      /** Redo command */
      redo:
        () =>
        ({ state, dispatch }) =>
          redo(state, dispatch),
    } as any;
  },

  /** Registers keyboard shortcuts for undo and redo */
  addKeyboardShortcuts() {
    return {
      /** Undo */
      'Mod-z': () => (this.editor.commands as any).undo(),
      /** Redo */
      'Mod-y': () => (this.editor.commands as any).redo(),
      /** Redo (macOS) */
      'Shift-Mod-z': () => (this.editor.commands as any).redo(),
    };
  },

  /** Declares undo and redo actions */
  addActions() {
    return [
      {
        id: 'core.undo',
        group: 'actions',
        category: 'history',
        order: 10,
        label: 'Undo',
        icon: Undo,
        shortcut: 'Mod-z',
        ...fromCommand('undo'),
      },
      {
        id: 'core.redo',
        group: 'actions',
        category: 'history',
        order: 20,
        label: 'Redo',
        icon: Redo,
        shortcut: 'Mod-Shift-z',
        ...fromCommand('redo'),
      },
    ];
  },
});
