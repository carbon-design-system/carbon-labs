/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Extension } from '@tiptap/core';
import ListBulleted from '@carbon/icons/es/list--bulleted/16.js';
import ListNumbered from '@carbon/icons/es/list--numbered/16.js';
import ListChecked from '@carbon/icons/es/list--checked/16.js';
import IndentLess from '@carbon/icons/es/text--indent--less/16.js';
import IndentMore from '@carbon/icons/es/text--indent--more/16.js';
import BulletList from '@tiptap/extension-bullet-list';
import OrderedList from '@tiptap/extension-ordered-list';
import ListItem from '@tiptap/extension-list-item';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import { markToggle } from '../core/index.js';
import type {
  ActionContext,
  ActionDescriptor,
  ActionState,
} from '../core/index.js';

/** Node type, action id, label, icon, shortcut and toggle command of each list. */
const LIST_TYPES = [
  [
    'bulletList',
    'core.bullet-list',
    'Bulleted list',
    ListBulleted,
    'Mod-Shift-8',
    'toggleBulletList',
  ],
  [
    'taskList',
    'core.checked-list',
    'Checked list',
    ListChecked,
    'Mod-Shift-9',
    'toggleTaskList',
  ],
  [
    'orderedList',
    'core.ordered-list',
    'Numbered list',
    ListNumbered,
    'Mod-Shift-7',
    'toggleOrderedList',
  ],
] as const;

/**
 * Builds an indent action for whichever list item type is at the selection.
 * @param {'sinkListItem' | 'liftListItem'} command - Indent or outdent
 * @returns {Pick<ActionDescriptor, 'run' | 'isEnabled'>} Handlers
 */
const indent = (
  command: 'sinkListItem' | 'liftListItem'
): Pick<ActionDescriptor, 'run' | 'isEnabled'> => {
  /**
   * @param {ActionContext} ctx - Context
   * @returns {string} Item type at the selection
   */
  const item = ({ editor }: ActionContext) =>
    editor.isActive('taskItem') ? 'taskItem' : 'listItem';
  return {
    /**
     * Indents or outdents the list item.
     * @param {ActionContext} ctx - Context
     * @returns {boolean} Whether it ran
     */
    run: (ctx: ActionContext) =>
      ctx.editor.chain().focus()[command](item(ctx)).run(),
    /**
     * @param {ActionContext} ctx - Context
     * @returns {boolean} Whether the item can move
     */
    isEnabled: (ctx: ActionContext) => ctx.editor.can()[command](item(ctx)),
  };
};

export const Lists = Extension.create({
  name: 'lists',
  /** Adds the list extensions (bullet, ordered, task lists) */
  addExtensions: () => [
    BulletList,
    OrderedList,
    ListItem,
    TaskList,
    TaskItem.configure({
      nested: true,
    }),
  ],

  /** Declares the List menu: list types, then indentation */
  addActions() {
    return [
      {
        id: 'core.list',
        group: 'paragraph',
        order: 20,
        priority: 10,
        label: 'List',
        kind: 'menu' as const,
        /**
         * @param {ActionState} state - Menu state
         * @returns {unknown} Icon of the list at the selection
         */
        icon: (state: ActionState) =>
          (LIST_TYPES.find(([type]) => type === state.value) ??
            LIST_TYPES[0])[3],
        /**
         * @param {ActionContext} ctx - Context
         * @returns {boolean} Whether the selection can become or is a list
         */
        isEnabled: ({ editor }: ActionContext) =>
          editor.can().toggleBulletList() ||
          LIST_TYPES.some(([type]) => editor.isActive(type)),
        /**
         * @param {ActionContext} ctx - Context
         * @returns {boolean} Whether the selection is in a list
         */
        isActive: ({ editor }: ActionContext) =>
          LIST_TYPES.some(([type]) => editor.isActive(type)),
        /**
         * The innermost list type at the selection.
         * @param {ActionContext} ctx - Context
         * @returns {string} List node type, or `''` outside lists
         */
        value: ({ editor }: ActionContext) => {
          const { $from } = editor.state.selection;
          for (let depth = $from.depth; depth > 0; depth--) {
            const name = $from.node(depth).type.name;
            if (LIST_TYPES.some(([type]) => type === name)) {
              return name;
            }
          }
          return '';
        },
        children: [
          ...LIST_TYPES.map(([type, id, label, icon, shortcut, command]) => ({
            id,
            category: 'list',
            label,
            icon,
            shortcut,
            ...markToggle(type, command),
          })),
          {
            id: 'core.indent',
            category: 'indent',
            label: 'Indent more',
            icon: IndentMore,
            shortcut: 'Tab',
            ...indent('sinkListItem'),
          },
          {
            id: 'core.outdent',
            category: 'indent',
            label: 'Indent less',
            icon: IndentLess,
            shortcut: 'Shift-Tab',
            ...indent('liftListItem'),
          },
        ],
      },
    ];
  },
});
