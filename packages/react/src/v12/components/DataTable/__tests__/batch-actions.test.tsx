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
 * them. `clears`: the action clears the selection. `bare`: no search. `v11`:
 * Carbon's select-all. `loose`: no TableContainer round the toolbar and table.
 */
function Selectable({
  clears = false,
  bare = false,
  v11 = false,
  loose = false,
  noAll = false,
}) {
  const SelectAll = (
    v11 ? DataTable.TableSelectAll : TableSelectAll
  ) as typeof TableSelectAll;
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
      }: DataTableRenderProps<(typeof ROWS)[number], unknown[]>) => {
        const parts = (
          <>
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
                  {noAll ? null : <SelectAll {...getSelectionProps()} />}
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
          </>
        );
        return loose ? (
          parts
        ) : (
          <TableContainer title="Things" {...getTableContainerProps()}>
            {parts}
          </TableContainer>
        );
      }}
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
  type Words = (selected: number, total: number) => string;
  const count = (selected: number, total: number, words: Words) => {
    render(
      <TableBatchActions
        shouldShowBatchActions
        totalSelected={selected}
        totalCount={total}
        onCancel={() => {}}
        translateWithId={(id, args) =>
          id.endsWith('.selected')
            ? words(args!.totalSelected!, args!.totalCount!)
            : id
        }>
        <TableBatchAction>Delete</TableBatchAction>
      </TableBatchActions>
    );
    return document.querySelector('.cds-contextual-bar__count')?.textContent;
  };
  const inDigits = (locale: string) => (n: number) => n.toLocaleString(locale);
  const indian = inDigits('en-IN');
  const arabic = inDigits('ar-EG');
  const devanagari = inDigits('hi-IN-u-nu-deva');
  const thai = inDigits('th-TH-u-nu-thai');

  it.each<[string, number, Words]>([
    ['2件選択済み', 2, (n) => `${n}件選択済み`],
    ['已选择 2 项', 2, (n) => `已选择 ${n} 项`],
    ['Selected: 2 items', 2, (n) => `Selected: ${n} items`],
    ['تم تحديد ٢ عناصر', 2, (n) => `تم تحديد ${arabic(n)} عناصر`],
    ['चुने गए: २', 2, (n) => `चुने गए: ${devanagari(n)}`],
    ['เลือกแล้ว ๒ รายการ', 2, (n) => `เลือกแล้ว ${thai(n)} รายการ`],
    [
      '1,234 items selected',
      1234,
      (n) => `${inDigits('en-US')(n)} items selected`,
    ],
    ['1,00,000 items selected', 100000, (n) => `${indian(n)} items selected`],
    // A singular string with its number written in it.
    ['Selected: 1 item', 1, () => 'Selected: 1 item'],
    ['१ आइटम चुना गया', 1, () => '१ आइटम चुना गया'],
  ])('shows “%s” as written', (words, selected, translate) => {
    expect(count(selected, 200000, translate)).toBe(words);
  });

  it('shows a written-in 1 once in a one-row table', () => {
    expect(count(1, 1, () => 'Selected: 1 item')).toBe('Selected: 1 item');
  });

  it.each<[string, number, number, Words]>([
    ['2 items selected', 2, 20, () => '2 items selected'],
    ['2 éléments sélectionnés', 2, 20, () => 'éléments sélectionnés'],
    ['2 items selected of 20', 2, 20, (_, of) => `items selected of ${of}`],
    ['20 items selected of 20', 20, 20, (_, of) => `items selected of ${of}`],
    [
      '1 item selected of 5',
      1,
      5,
      (n, of) => `${n === 1 ? 'item' : 'items'} selected of ${of}`,
    ],
    ['1 item selected of 1', 1, 1, (_, of) => `item selected of ${of}`],
    // A grouped total's leading 1 is not a count written in.
    [
      '1 item selected of 1,234',
      1,
      1234,
      (_, of) => `item selected of ${inDigits('en-US')(of)}`,
    ],
  ])('shows “%s”, the number first', (shown, selected, total, translate) => {
    expect(count(selected, total, translate)).toBe(shown);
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

  it('goes to Carbon’s own select-all too', async () => {
    render(<Selectable bare v11 />);
    await select();
    await press('Cancel');
    expect(document.activeElement).toBe(
      document.querySelector('thead input[type="checkbox"]')
    );
  });

  it('goes to the select-all after its toolbar, not a table before', async () => {
    render(
      <div>
        <Table aria-label="Others">
          <TableHead>
            <TableRow>
              <TableSelectAll
                id="others"
                name="others"
                aria-label="Select the others"
                checked={false}
                onSelect={() => {}}
              />
            </TableRow>
          </TableHead>
        </Table>
        <Selectable bare loose />
      </div>
    );
    await select();
    await press('Cancel');
    expect(document.activeElement).toBe(
      screen.getAllByRole('table')[1]!.querySelector('thead input')
    );
  });

  it('takes no select-all from a table after its own', async () => {
    render(
      <div>
        <Selectable bare loose noAll />
        <Table aria-label="Others">
          <TableHead>
            <TableRow>
              <TableSelectAll
                id="others"
                name="others"
                aria-label="Select the others"
                checked={false}
                onSelect={() => {}}
              />
            </TableRow>
          </TableHead>
        </Table>
      </div>
    );
    await select();
    await press('Cancel');
    expect(document.activeElement).toBe(document.body);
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
