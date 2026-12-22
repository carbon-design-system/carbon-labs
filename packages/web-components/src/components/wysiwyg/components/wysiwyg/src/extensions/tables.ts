/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Extension } from '@tiptap/core';
import Table from '@carbon/icons/es/table/16.js';
import TableAdd from '@carbon/icons/es/table--add/16.js';
import TableSplit from '@carbon/icons/es/table--split/16.js';
import RowInsert from '@carbon/icons/es/row--insert/16.js';
import TrashCan from '@carbon/icons/es/trash-can/16.js';
import RowDelete from '@carbon/icons/es/row--delete/16.js';
import ColumnInsert from '@carbon/icons/es/column--insert/16.js';
import ColumnDelete from '@carbon/icons/es/column--delete/16.js';
import { Table as TiptapTable } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table-row';
import { TableCell } from '@tiptap/extension-table-cell';
import { TableHeader } from '@tiptap/extension-table-header';
import { fromCommand } from '../core/index.js';
import type { ActionContext, ActionDescriptor } from '../core/index.js';

/**
 * Operations offered while the selection is in a table, by category:
 * columns, rows, cells, then deleting the whole table.
 */
const TABLE_ACTIONS: Array<{
  id: string;
  category: string;
  icon: unknown;
  command: string;
  label: string;
  danger?: boolean;
}> = [
  {
    id: 'add-column-before',
    category: 'columns',
    icon: ColumnInsert,
    command: 'addColumnBefore',
    label: 'Add column before',
  },
  {
    id: 'add-column-after',
    category: 'columns',
    icon: ColumnInsert,
    command: 'addColumnAfter',
    label: 'Add column after',
  },
  {
    id: 'delete-column',
    category: 'columns',
    icon: ColumnDelete,
    command: 'deleteColumn',
    label: 'Delete column',
    danger: true,
  },
  {
    id: 'add-row-before',
    category: 'rows',
    icon: RowInsert,
    command: 'addRowBefore',
    label: 'Add row before',
  },
  {
    id: 'add-row-after',
    category: 'rows',
    icon: RowInsert,
    command: 'addRowAfter',
    label: 'Add row after',
  },
  {
    id: 'delete-row',
    category: 'rows',
    icon: RowDelete,
    command: 'deleteRow',
    label: 'Delete row',
    danger: true,
  },
  {
    id: 'merge-cells',
    category: 'cells',
    icon: TableSplit,
    command: 'mergeCells',
    label: 'Merge cells',
  },
  {
    id: 'split-cell',
    category: 'cells',
    icon: TableSplit,
    command: 'splitCell',
    label: 'Split cell',
  },
  {
    id: 'delete-table',
    category: 'delete',
    icon: TrashCan,
    command: 'deleteTable',
    label: 'Delete table',
    danger: true,
  },
];

export const Tables = Extension.create({
  name: 'tables',
  /** Adds the table extensions (table, row, cell, header) */
  addExtensions: () => [
    TiptapTable.configure({
      resizable: true,
      HTMLAttributes: {
        class: 'tiptap-table',
      },
    }),
    TableRow,
    TableHeader,
    TableCell,
  ],

  /** Declares insert table and the table menu */
  addActions() {
    return [
      {
        id: 'core.insert-table',
        // Sits with the other inserts (link, image, attachment).
        group: 'attachment',
        category: 'table',
        order: 40,
        label: 'Insert table',
        icon: TableAdd,
        /**
         * Inserts a 3×3 table with a header row, replacing any selection,
         * with a paragraph after it so the cursor can always leave it.
         * @param {ActionContext} ctx - Context
         * @returns {boolean} Whether it ran
         */
        run: ({ editor }: ActionContext) =>
          editor
            .chain()
            .focus()
            .deleteSelection()
            .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
            .command(({ tr, state }) => {
              const { $from } = tr.selection;
              for (let depth = $from.depth; depth > 0; depth--) {
                if ($from.node(depth).type.name === 'table') {
                  const after = $from.after(depth);
                  if (!tr.doc.nodeAt(after)?.isTextblock) {
                    // After the cursor, so it stays in the first cell.
                    tr.insert(after, state.schema.nodes.paragraph.create());
                  }
                  break;
                }
              }
              return true;
            })
            .run(),
        /**
         * @param {ActionContext} ctx - Context
         * @returns {boolean} Whether a table fits at the selection
         */
        isEnabled: ({ editor }: ActionContext) =>
          editor.can().insertTable({ rows: 3, cols: 3, withHeaderRow: true }),
      },
      {
        id: 'core.table',
        group: 'table',
        label: 'Table',
        icon: Table,
        kind: 'menu' as const,
        /**
         * @param {ActionContext} ctx - Context
         * @returns {boolean} Whether the selection is in a table
         */
        isEnabled: ({ editor }: ActionContext) => editor.isActive('table'),
        children: TABLE_ACTIONS.map(
          ({
            id,
            category,
            icon,
            command,
            label,
            danger,
          }): ActionDescriptor => ({
            id: `core.${id}`,
            category,
            label,
            icon,
            kind: danger ? 'danger' : 'button',
            // Also in the menu opened by a right-click in a table.
            surfaces: ['context:table'],
            ...fromCommand(command),
          })
        ),
      },
    ];
  },
});
