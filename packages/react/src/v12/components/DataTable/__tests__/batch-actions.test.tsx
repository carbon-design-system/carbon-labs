/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import '../../../vitest.setup';
import { setReducedMotion } from '../../../vitest.dom';
import {
  DataTable,
  Table,
  TableBatchAction,
  TableBatchActions,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  TableSelectAll,
  TableSelectRow,
  TableToolbar,
  TableToolbarContent,
  TableToolbarSearch,
} from '../index';
import type { DataTableRenderProps } from '../index';

setReducedMotion(true);

// jsdom has no canvas: the bar reads its colors through one, and goes without.
HTMLCanvasElement.prototype.getContext = (() =>
  null) as unknown as HTMLCanvasElement['getContext'];

const ROWS = [
  { id: 'a', name: 'Alpha' },
  { id: 'b', name: 'Beta' },
  { id: 'c', name: 'Gamma' },
];
const HEADERS = [{ key: 'name', header: 'Name' }];

/**
 * v11's selectable table: the batch actions in the toolbar, its search beside
 * them. `clears`: the action clears the selection. `bare`: no search.
 */
function Selectable({ clears = false, bare = false }) {
  return (
    <DataTable rows={ROWS} headers={HEADERS}>
      {({
        rows,
        headers,
        getHeaderProps,
        getRowProps,
        getSelectionProps,
        getToolbarProps,
        getBatchActionProps,
        getTableProps,
        getTableContainerProps,
        selectRow,
        selectedRows,
      }: DataTableRenderProps<(typeof ROWS)[number], unknown[]>) => (
        <TableContainer title="Things" {...getTableContainerProps()}>
          <TableToolbar {...getToolbarProps()} aria-label="Thing tools">
            <TableBatchActions {...getBatchActionProps()}>
              <TableBatchAction
                onClick={() => {
                  if (clears) selectedRows.forEach((r) => selectRow(r.id));
                }}>
                Delete
              </TableBatchAction>
            </TableBatchActions>
            {bare ? null : (
              <TableToolbarContent>
                <TableToolbarSearch persistent onChange={() => {}} />
              </TableToolbarContent>
            )}
          </TableToolbar>
          <Table {...getTableProps()} aria-label="Things">
            <TableHead>
              <TableRow>
                <TableSelectAll {...getSelectionProps()} />
                {headers.map((header) => {
                  const { key, ...props } = getHeaderProps({ header });
                  return (
                    <TableHeader key={key} {...props}>
                      {header.header}
                    </TableHeader>
                  );
                })}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r) => {
                const { key, ...props } = getRowProps({ row: r });
                return (
                  <TableRow key={key} {...props}>
                    <TableSelectRow {...getSelectionProps({ row: r })} />
                    {r.cells.map((cell) => (
                      <TableCell key={cell.id}>{cell.value}</TableCell>
                    ))}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </DataTable>
  );
}

const toolbar = () =>
  document.querySelector('.cds--table-toolbar') as HTMLElement;
/** The bar's dock, a child of the toolbar row: ContextualBar's `toolbar` placement. */
const dock = () =>
  toolbar().querySelector(':scope > .cds-contextual-bar--toolbar');
const rowBox = (name: string) =>
  screen
    .getByText(name)
    .closest('tr')
    ?.querySelector('input[type="checkbox"]') as HTMLInputElement;

describe('DataTable: the batch actions', () => {
  it('are a ContextualBar in the toolbar row while rows are selected', async () => {
    render(<Selectable />);
    expect(dock()).toBeNull();
    expect(document.querySelector('.cds--batch-actions')).toBeNull();

    await act(async () => fireEvent.click(rowBox('Alpha')));
    const bar = dock();
    expect(bar).not.toBeNull();
    expect(bar).toHaveClass('cds-contextual-bar--toolbar');
    // The row is marked, so its search hides under the bar.
    expect(toolbar()).toHaveAttribute('data-cds-contextual-bar-toolbar');
    expect(
      screen.getByRole('region', { name: 'Batch actions' })
    ).toBeInTheDocument();
    // No v11 bar beside it.
    expect(document.querySelector('.cds--batch-actions')).toBeNull();
  });

  it('roll their count with the selection', async () => {
    render(<Selectable />);
    await act(async () => fireEvent.click(rowBox('Alpha')));
    const count = () =>
      dock()?.querySelector('.cds-contextual-bar__count')?.textContent;
    expect(count()).toContain('item selected');
    await act(async () => fireEvent.click(rowBox('Beta')));
    expect(count()).toContain('items selected');
  });

  it('go when Cancel clears the selection', async () => {
    render(<Selectable />);
    await act(async () => fireEvent.click(rowBox('Alpha')));
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    );
    // Reduced motion: the bar's exit lands within a frame or two.
    await act(() => new Promise((r) => setTimeout(r, 300)));
    expect(dock()).toBeNull();
    expect(rowBox('Alpha').checked).toBe(false);
    expect(toolbar()).not.toHaveAttribute('data-cds-contextual-bar-toolbar');
  });
});

describe('DataTable: the selection count from translateWithId', () => {
  const count = (total: number, words: string) => {
    render(
      <TableBatchActions
        shouldShowBatchActions
        totalSelected={total}
        onCancel={() => {}}
        translateWithId={(id) =>
          id === 'carbon.table.batch.items.selected' ? words : id
        }>
        <TableBatchAction>Delete</TableBatchAction>
      </TableBatchActions>
    );
    return document.querySelector('.cds-contextual-bar__count')?.textContent;
  };

  it.each([
    [2, '2件選択済み'],
    [2, '已选择 2 项'],
    [2, 'Selected: 2 items'],
    [2, 'تم تحديد ٢ عناصر'],
    [1234, '1,234 items selected'],
    [1234, '1\u202f234 éléments sélectionnés'],
  ])('says %i once in “%s”', (total, words) => {
    expect(count(total, words)).toBe(words);
  });

  it.each([
    [2, '2 items selected', '2 items selected'],
    [2, 'éléments sélectionnés', '2 éléments sélectionnés'],
    [2, 'items selected of 20', '2 items selected of 20'],
  ])('rolls %i beside the words of “%s”', (total, words, shown) => {
    expect(count(total, words)).toBe(shown);
    expect(
      document.querySelector('.cds-contextual-bar__count-label')
    ).not.toBeNull();
  });
});

describe('DataTable: focus when the batch actions go', () => {
  // Reduced motion: the bar's exit lands within a frame or two.
  const gone = () => act(() => new Promise((r) => setTimeout(r, 300)));
  const press = async (name: string) => {
    const button = screen.getByRole('button', { name });
    act(() => button.focus());
    await act(async () => fireEvent.click(button));
    await gone();
  };
  const select = () => act(async () => fireEvent.click(rowBox('Alpha')));

  it('goes to the toolbar’s first control after Cancel', async () => {
    render(<Selectable />);
    await select();
    await press('Cancel');
    expect(dock()).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('searchbox'));
  });

  it('goes there after an action that clears the selection', async () => {
    render(<Selectable clears />);
    await select();
    await press('Delete');
    expect(document.activeElement).toBe(screen.getByRole('searchbox'));
  });

  it('goes to select-all in a toolbar with no control', async () => {
    render(<Selectable bare />);
    await select();
    await press('Cancel');
    expect(document.activeElement).toBe(
      document.querySelector('thead input[type="checkbox"]')
    );
  });

  it('stays where it is when it was not in the bar', async () => {
    render(<Selectable />);
    await select();
    act(() => rowBox('Beta').focus());
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    );
    await gone();
    expect(document.activeElement).toBe(rowBox('Beta'));
  });

  it('is not moved for a pointer’s press', async () => {
    render(<Selectable />);
    await select();
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    const matches = cancel.matches.bind(cancel);
    // A pointer's focus is not a visible one.
    cancel.matches = ((selector: string) =>
      selector !== ':focus-visible' && matches(selector)) as Element['matches'];
    await press('Cancel');
    expect(document.activeElement).toBe(document.body);
  });
});

describe('DataTable: its batch action statics', () => {
  it('are this package’s batch actions', () => {
    expect(DataTable.TableBatchActions).toBe(TableBatchActions);
    expect(DataTable.TableBatchAction).toBe(TableBatchAction);
  });
});
