/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

// TableBatchActions and TableBatchAction take what v11's take: their
// attributes and handlers reach the element, beside the component's own.

import { TableBatchAction as CarbonTableBatchAction } from '@carbon/react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import {
  createRef,
  type AnchorHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  useState,
} from 'react';
import { describe, expect, it, vi } from 'vitest';
import '../../../vitest.setup';
import { setReducedMotion } from '../../../vitest.dom';
import {
  TableBatchAction,
  TableBatchActions,
  type TableBatchActionsProps,
} from '../index';

setReducedMotion(true);

// jsdom has no canvas: the bar reads its colors through one, and goes without.
HTMLCanvasElement.prototype.getContext = (() =>
  null) as unknown as HTMLCanvasElement['getContext'];

const Icon = () => <svg aria-hidden="true" />;

function Bar({
  children,
  barRef,
  ...props
}: Partial<TableBatchActionsProps> & {
  children?: ReactNode;
  barRef?: Ref<HTMLDivElement>;
}) {
  return (
    <div>
      <TableBatchActions
        ref={barRef}
        shouldShowBatchActions
        totalSelected={1}
        onCancel={() => {}}
        {...props}>
        {children}
      </TableBatchActions>
    </div>
  );
}

const root = () =>
  document.querySelector('.cds-contextual-bar') as HTMLDivElement;
const button = (name: string) => screen.getByRole('button', { name });

describe('TableBatchActions: attributes', () => {
  it('reach the bar, with its handlers and its ref', () => {
    const ref = createRef<HTMLDivElement>();
    const onClick = vi.fn();
    const onKeyDown = vi.fn();
    render(
      <Bar
        barRef={ref}
        id="batch"
        data-testid="batch"
        aria-describedby="help"
        title="Selection"
        tabIndex={-1}
        className="mine"
        // eslint-disable-next-line react/forbid-component-props
        style={{ zIndex: 3 }}
        onClick={onClick}
        onKeyDown={onKeyDown}
      />
    );
    const bar = root();
    expect(ref.current).toBe(bar);
    expect(bar).toHaveAttribute('id', 'batch');
    expect(bar).toHaveAttribute('data-testid', 'batch');
    expect(bar).toHaveAttribute('aria-describedby', 'help');
    expect(bar).toHaveAttribute('title', 'Selection');
    expect(bar).toHaveAttribute('tabindex', '-1');
    expect(bar).toHaveClass('cds-data-table__batch', 'mine');
    expect(bar.style.zIndex).toBe('3');
    fireEvent.click(button('Cancel'));
    fireEvent.keyDown(button('Cancel'), { key: 'a' });
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onKeyDown).toHaveBeenCalledTimes(1);
  });

  it('give the ref the bar only while it is there', async () => {
    const ref = vi.fn();
    const { rerender } = render(
      <Bar barRef={ref} shouldShowBatchActions={false} />
    );
    expect(root()).toBeNull();
    rerender(<Bar barRef={ref} />);
    expect(ref).toHaveBeenLastCalledWith(root());
    rerender(<Bar barRef={ref} shouldShowBatchActions={false} />);
    await act(() => new Promise((r) => setTimeout(r, 300)));
    expect(ref).toHaveBeenLastCalledWith(null);
  });

  it('pass the click to onCancel and onSelectAll', () => {
    const onCancel = vi.fn();
    const onSelectAll = vi.fn();
    render(
      <Bar onCancel={onCancel} onSelectAll={onSelectAll} totalCount={3} />
    );
    fireEvent.click(button('Select all (3)'));
    fireEvent.click(button('Cancel'));
    expect(onSelectAll.mock.calls[0]?.[0]).toHaveProperty('type', 'click');
    expect(onCancel.mock.calls[0]?.[0]).toHaveProperty('type', 'click');
  });
});

describe('TableBatchAction: attributes', () => {
  it('reach the button, with its ref', () => {
    const ref = createRef<HTMLButtonElement>();
    render(
      <Bar>
        <TableBatchAction
          ref={ref}
          id="del"
          data-testid="del"
          aria-describedby="help"
          aria-pressed="true"
          aria-haspopup="dialog"
          name="op"
          value="delete"
          type="submit"
          form="things"
          title="Delete them">
          Delete
        </TableBatchAction>
      </Bar>
    );
    const el = button('Delete');
    expect(ref.current).toBe(el);
    for (const [name, value] of Object.entries({
      id: 'del',
      'data-testid': 'del',
      'aria-describedby': 'help',
      'aria-pressed': 'true',
      'aria-haspopup': 'dialog',
      name: 'op',
      value: 'delete',
      type: 'submit',
      form: 'things',
      title: 'Delete them',
    })) {
      expect(el).toHaveAttribute(name, value);
    }
  });

  it('call its handlers beside the toolbar and tooltip ones', () => {
    const handlers = {
      onClick: vi.fn(),
      onFocus: vi.fn(),
      onBlur: vi.fn(),
      onKeyDown: vi.fn((e: KeyboardEvent) => e.key),
      onKeyUp: vi.fn(),
      onMouseEnter: vi.fn(),
      onMouseLeave: vi.fn(),
      onMouseDown: vi.fn(),
      onPointerEnter: vi.fn(),
      onPointerLeave: vi.fn(),
      onPointerDown: vi.fn(),
    };
    render(
      <Bar>
        <TableBatchAction>First</TableBatchAction>
        <TableBatchAction
          hasIconOnly
          renderIcon={Icon}
          iconDescription="Delete"
          {...handlers}
        />
      </Bar>
    );
    // The second action, so the stop is not its to start with.
    const el = button('Delete');
    expect(el.tabIndex).toBe(-1);
    act(() => el.focus());
    // The toolbar's own: the focused control takes its one tab stop.
    expect(el.tabIndex).toBe(0);
    fireEvent.pointerEnter(el);
    fireEvent.mouseEnter(el);
    fireEvent.pointerDown(el);
    fireEvent.mouseDown(el);
    fireEvent.click(el);
    fireEvent.keyDown(el, { key: 'ArrowRight' });
    // The arrows still move along the toolbar.
    expect(button('Cancel')).toHaveFocus();
    fireEvent.keyUp(el, { key: 'ArrowRight' });
    fireEvent.pointerLeave(el);
    fireEvent.mouseLeave(el);
    for (const [name, fn] of Object.entries(handlers)) {
      expect(fn, name).toHaveBeenCalled();
    }
  });

  it('are a link with an href, and a button again when disabled', () => {
    const ref = createRef<HTMLButtonElement>();
    const { rerender } = render(
      <Bar>
        <TableBatchAction
          ref={ref}
          href="/export"
          rel="noreferrer"
          target="_blank">
          Export
        </TableBatchAction>
      </Bar>
    );
    const link = screen.getByRole('link', { name: 'Export' });
    expect(ref.current).toBe(link);
    expect(link).toHaveAttribute('href', '/export');
    expect(link).toHaveAttribute('rel', 'noreferrer');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).not.toHaveAttribute('type');
    expect(link).toHaveClass('cds-toolbar__ctl');
    rerender(
      <Bar>
        <TableBatchAction href="/export" disabled>
          Export
        </TableBatchAction>
      </Bar>
    );
    expect(button('Export')).toBeDisabled();
    expect(button('Export')).not.toHaveAttribute('href');
  });

  it('draw as the `as` component', () => {
    const Link = ({
      children,
      ...props
    }: AnchorHTMLAttributes<HTMLAnchorElement>) => (
      <a data-own="" {...props}>
        {children}
      </a>
    );
    render(
      <Bar>
        <TableBatchAction as={Link} href="/go">
          Go
        </TableBatchAction>
      </Bar>
    );
    const link = screen.getByRole('link', { name: 'Go' });
    expect(link).toHaveAttribute('data-own');
    expect(link).toHaveAttribute('href', '/go');
  });

  it('render children that are not plain text', () => {
    const Message = () => <>Translated</>;
    render(
      <Bar>
        <TableBatchAction renderIcon={Icon}>
          <Message />
        </TableBatchAction>
      </Bar>
    );
    expect(button('Translated')).toHaveTextContent('Translated');
  });

  it("name an icon-only action by its iconDescription, as v11's does", () => {
    render(
      <Bar>
        <TableBatchAction
          hasIconOnly
          renderIcon={Icon}
          iconDescription="Delete rows">
          Delete
        </TableBatchAction>
      </Bar>
    );
    expect(button('Delete rows')).toBeInTheDocument();
  });

  it('keeps an element with words of its own as words, not as the icon', () => {
    render(
      <Bar>
        <TableBatchAction hasIconOnly iconDescription="Remove rows">
          <span>Delete rows</span>
        </TableBatchAction>
      </Bar>
    );
    expect(
      button('Delete rows').querySelector('.cds-toolbar__label')
    ).toHaveTextContent('Delete rows');
  });

  it('draws an icon given as the child, named by iconDescription', () => {
    render(
      <Bar>
        <TableBatchAction hasIconOnly iconDescription="Download">
          <svg data-testid="glyph" aria-hidden="true" />
        </TableBatchAction>
        <TableBatchAction hasIconOnly iconDescription="Delete rows">
          Delete
        </TableBatchAction>
      </Bar>
    );
    const icon = button('Download');
    expect(icon).toContainElement(screen.getByTestId('glyph'));
    // An icon alone, its name the tooltip.
    expect(icon.querySelector('.cds-toolbar__label')).toBeNull();
    expect(icon).toHaveAttribute('aria-labelledby');
    // Text with no icon stays as text.
    expect(
      button('Delete').querySelector('.cds-toolbar__label')
    ).toHaveTextContent('Delete');
  });

  // v11's own action and this one, given the same props, read the same.
  const said = 'Cannot be undone';
  it.each([
    [
      'a text action',
      { kind: 'danger', dangerDescription: said },
      `${said} Delete`,
      said,
    ],
    [
      'an icon-only action',
      {
        kind: 'danger--ghost',
        dangerDescription: said,
        hasIconOnly: true,
        renderIcon: Icon,
        iconDescription: 'Remove',
      },
      'Remove',
      said,
    ],
    [
      'a link',
      { kind: 'danger', dangerDescription: said, href: '/x' },
      `${said} Delete`,
      '',
    ],
    [
      'an action described otherwise',
      {
        kind: 'danger--tertiary',
        dangerDescription: said,
        'aria-describedby': 'own',
      },
      `${said} Delete`,
      said,
    ],
    ['no dangerDescription', { kind: 'danger' }, 'Delete', ''],
    ['another kind', { kind: 'ghost', dangerDescription: said }, 'Delete', ''],
  ])('read %s as v11 does', (_, props, name, description) => {
    const read = () => {
      const el = document.querySelector('[data-testid="act"]');
      expect(el).toHaveAccessibleName(name);
      expect(el).toHaveAccessibleDescription(description);
    };
    const v11 = render(
      <CarbonTableBatchAction data-testid="act" {...props}>
        Delete
      </CarbonTableBatchAction>
    );
    read();
    v11.unmount();
    render(
      <Bar>
        <TableBatchAction data-testid="act" {...props}>
          Delete
        </TableBatchAction>
      </Bar>
    );
    read();
  });

  it('hide the danger description from sight', () => {
    render(
      <Bar>
        <TableBatchAction
          {...{ kind: 'danger', dangerDescription: 'Cannot be undone' }}>
          Delete
        </TableBatchAction>
      </Bar>
    );
    expect(screen.getByText('Cannot be undone')).toHaveClass(
      'cds-data-table__assistive'
    );
  });

  // A consumer's own wrapper, changing its action from state of its own: the
  // toolbar does not render for it.
  function Wrapped() {
    const [step, setStep] = useState(0);
    return (
      <>
        <TableBatchAction
          href={step === 1 ? '/file' : undefined}
          disabled={step === 2}>
          Export
        </TableBatchAction>
        {step < 4 ? null : <TableBatchAction>Late</TableBatchAction>}
        <button type="button" onClick={() => setStep((n) => n + 1)}>
          Next step
        </button>
      </>
    );
  }
  const stops = () =>
    Array.from(document.querySelectorAll('[data-toolbar-stop]')).filter(
      (el) => (el as HTMLElement).tabIndex === 0 && !el.matches(':disabled')
    );

  it('keep one tab stop as an action changes by itself', async () => {
    render(
      <Bar>
        <Wrapped />
      </Bar>
    );
    const next = () =>
      act(async () => fireEvent.click(screen.getByText('Next step')));
    expect(stops()).toEqual([button('Export')]);
    await next();
    // An href arrived: another element, which takes the stop.
    expect(stops()).toEqual([screen.getByRole('link', { name: 'Export' })]);
    await next();
    // Disabled: the stop moves on.
    expect(stops()).toEqual([button('Cancel')]);
    await next();
    expect(stops()).toHaveLength(1);
  });

  it('give a ghost icon-only action its selection as state, as v11 does', () => {
    for (const isSelected of [true, false]) {
      const props = {
        kind: 'ghost',
        isSelected,
        hasIconOnly: true,
        renderIcon: Icon,
        iconDescription: 'Pin',
      };
      const v11 = render(<CarbonTableBatchAction {...props} />);
      expect(button('Pin')).toHaveAttribute('aria-pressed', `${isSelected}`);
      v11.unmount();
      const ours = render(
        <Bar>
          <TableBatchAction {...props} />
        </Bar>
      );
      expect(button('Pin')).toHaveAttribute('aria-pressed', `${isSelected}`);
      expect(button('Pin')).not.toHaveClass('cds-toolbar__ctl--toggle');
      ours.unmount();
    }
  });

  it.each([
    ['an href', { href: '/x' }],
    ['an `as` component', { as: 'a', href: '/x' }],
  ])('are a disabled button with %s and `disabled`', async (_, props) => {
    const onClick = vi.fn();
    const own = vi.fn();
    const Link = (p: AnchorHTMLAttributes<HTMLAnchorElement>) => (
      // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
      <a {...p} onClick={own}>
        {p.children}
      </a>
    );
    render(
      <Bar>
        <TableBatchAction
          {...props}
          {...('as' in props ? { as: Link } : null)}
          disabled
          onClick={onClick}>
          Export
        </TableBatchAction>
      </Bar>
    );
    expect(screen.queryByRole('link')).toBeNull();
    const el = button('Export');
    expect(el).toBeDisabled();
    expect(el).not.toHaveAttribute('href');
    expect(el).toHaveClass('cds-icon-btn--disabled');
    expect(el.tabIndex).toBe(-1);
    expect(stops()).toEqual([button('Cancel')]);
    fireEvent.click(el);
    expect(onClick).not.toHaveBeenCalled();
    expect(own).not.toHaveBeenCalled();
  });

  it('are tabbable outside the bar, with their own tabIndex', () => {
    render(
      <>
        <TableBatchAction>Alone</TableBatchAction>
        <TableBatchAction href="/x">Linked</TableBatchAction>
        <TableBatchAction tabIndex={-1}>Skipped</TableBatchAction>
      </>
    );
    expect(button('Alone').tabIndex).toBe(0);
    expect(screen.getByRole('link', { name: 'Linked' }).tabIndex).toBe(0);
    expect(button('Skipped').tabIndex).toBe(-1);
  });

  it('name an icon-only action by what its children render', () => {
    const Message = () => <span>Archive rows</span>;
    render(
      <Bar>
        <TableBatchAction hasIconOnly renderIcon={Icon}>
          <Message />
        </TableBatchAction>
      </Bar>
    );
    expect(button('Archive rows')).toBeInTheDocument();
    expect(
      button('Archive rows').querySelector('.cds-toolbar__label')
    ).toBeNull();
  });

  it('keep v11 styling props off the element', () => {
    const error = vi.spyOn(console, 'error');
    const styling = {
      kind: 'danger',
      size: 'lg',
      isExpressive: true,
      tooltipPosition: 'bottom',
      autoAlign: true,
    };
    render(
      <Bar>
        <TableBatchAction {...styling}>Delete</TableBatchAction>
      </Bar>
    );
    expect(button('Delete')).not.toHaveAttribute('kind');
    expect(button('Delete')).not.toHaveAttribute('size');
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });
});
