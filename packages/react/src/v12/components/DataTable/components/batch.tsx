/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import {
  Children,
  forwardRef,
  isValidElement,
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ElementType,
  type FocusEvent,
  type HTMLAttributes,
  type MouseEvent,
  type MouseEventHandler,
  type ReactNode,
} from 'react';
import { ContextualBar } from '@carbon-labs/react-contextual-bar';
import { Close } from '@carbon-labs/react-motion-icons';
import { attachScrollSoftEdge } from '@carbon-labs/react-scroller';
import {
  Toolbar,
  ToolbarButton,
  ToolbarDivider,
} from '@carbon-labs/react-toolbar';
import '@carbon-labs/react-scroller/scss/scroller.scss';

/* ============================================================================
 * The batch actions: v11's TableBatchActions and TableBatchAction, props and
 * strings, as the kit's ContextualBar in the toolbar row's place
 * (`placement="toolbar"`): over the TableToolbar's line while rows are
 * selected, taking no room, the row's search and tools hidden under it. It
 * grows from its base on the side of the press and folds back into it; its
 * count rolls (`ContextualBar.Count`) and its actions are a toolbar of ghost
 * buttons, then Cancel. The motion, its reduced path and its dock are the
 * bar's own. In a condensed (24px) toolbar the actions before Cancel scroll
 * in a window of their own, so the count and Cancel stay in view
 * (data-table.scss).
 * ========================================================================== */

/** v11's message ids. */
export type TableBatchActionsMessageId =
  | 'carbon.table.batch.cancel'
  | 'carbon.table.batch.items.selected'
  | 'carbon.table.batch.item.selected'
  | 'carbon.table.batch.selectAll';

/** v11's strings, the count's after its number. */
const STRINGS: Record<TableBatchActionsMessageId, string> = {
  'carbon.table.batch.cancel': 'Cancel',
  'carbon.table.batch.items.selected': 'items selected',
  'carbon.table.batch.item.selected': 'item selected',
  'carbon.table.batch.selectAll': 'Select all',
};

/** v11's props: the bar's own, and any div attribute or handler for its root element. */
export interface TableBatchActionsProps extends HTMLAttributes<HTMLDivElement> {
  children?: ReactNode;
  className?: string;
  /** v11's: shown while true (and rows are selected). */
  shouldShowBatchActions?: boolean;
  /** v11's: the rows selected, the count the bar rolls. */
  totalSelected: number;
  /** v11's: the rows in the table, for Select all. */
  totalCount?: number;
  /** v11's: Cancel, which clears the selection. */
  onCancel: MouseEventHandler<HTMLButtonElement>;
  /** v11's: shows Select all. */
  onSelectAll?: MouseEventHandler<HTMLButtonElement>;
  /** v11's strings. A count string that says the number is shown once; one without it follows the number. */
  translateWithId?(
    id: TableBatchActionsMessageId,
    args?: { totalSelected?: number; totalCount?: number }
  ): string;
  /** The bar's name. Default "Batch actions". */
  'aria-label'?: string;
  /** A lab's slow motion for the bar, its count and its swap. Default 1. */
  timeScale?: number;
}

/** The runs of digits in `text`, any script's. */
const digitRuns = (text: string): string[] => text.match(/\p{Nd}+/gu) ?? [];

/** A digit one alone, in any script: each script's digits run ten from its zero. */
function isOne(run: string) {
  const code = run.codePointAt(0)!;
  let before = 0;
  while (/\p{Nd}/u.test(String.fromCodePoint(code - before - 1))) {
    before++;
  }
  return run === String.fromCodePoint(code) && before % 10 === 1;
}

/**
 * Whether the count's string says the count. It does where its digits differ
 * between `text` and `next`, the same string asked for one more. A singular
 * string may have its number written in: asked for over a total with no 1 in
 * it (`apart`), a 1 still there is the count.
 */
function saysCount(text: string, next: string, apart?: string) {
  return (
    digitRuns(text).join() !== digitRuns(next).join() ||
    (apart !== undefined && digitRuns(apart).some(isOne))
  );
}

/**
 * Scrolls `box` sideways, and nothing else, until `item` starts where the
 * faded edge ends, its focus ring whole. One nearly as wide as the box sits
 * in its middle, so it doesn't run past the end; a longer one does. One near
 * the last stops where the box's scroll does. A browser's own `focus()`
 * leaves a partly hidden element where it is.
 */
function reveal(box: HTMLElement, item: Element) {
  if (box.scrollWidth <= box.clientWidth) {
    return;
  }
  const style = getComputedStyle(box);
  const edge =
    parseFloat(style.getPropertyValue('--cds-motion-soft-edge')) || 0;
  const view = box.getBoundingClientRect();
  const at = item.getBoundingClientRect();
  const spare = view.right - view.left - (at.right - at.left);
  const lead = spare < 0 ? edge : Math.min(edge, spare / 2);
  box.scrollLeft +=
    style.direction === 'rtl'
      ? Math.ceil(at.right - view.right + lead)
      : Math.floor(at.left - view.left - lead);
}

/**
 * Focuses the first control of the toolbar row that takes it, else the table's
 * select-all checkbox: this package's or Carbon's, the first after the row.
 */
function focusAfterBar(row: HTMLElement) {
  const scope = row.closest('.cds--data-table-container') ?? row.parentElement;
  // This toolbar's table: the first after its row.
  const table = Array.from(scope?.querySelectorAll('table') ?? []).find(
    (el) => row.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING
  );
  const targets = [
    ...Array.from(
      row.querySelectorAll<HTMLElement>(
        'button, input, select, textarea, a[href], [tabindex]'
      )
    ).filter((el) => el.tabIndex >= 0 && !el.closest('.cds-contextual-bar')),
    ...Array.from(
      table?.querySelectorAll<HTMLElement>(
        ':scope > thead :is(.cds-data-table__select, .cds--table-column-checkbox) input'
      ) ?? []
    ),
  ];
  // A disabled or hidden one takes no focus: on to the next.
  targets.some((el) => {
    el.focus();
    return el.ownerDocument.activeElement === el;
  });
}

/**
 * A bar closed from the keyboard (its Cancel, or an action that clears the
 * selection) goes from under the focus: once it has gone, and the toolbar's
 * row shows again, the focus moves there.
 */
function useFocusReturn(dock: HTMLElement | null, open: boolean) {
  const returnTo = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (open) {
      returnTo.current = null;
      return;
    }
    const focused = document.activeElement;
    if (dock) {
      // Closing. A pointer's press leaves the focus where the browser does.
      if (dock.contains(focused) && focused?.matches(':focus-visible')) {
        returnTo.current = dock.parentElement;
      }
      return;
    }
    const row = returnTo.current;
    returnTo.current = null;
    // Unless the focus has moved on by itself.
    if (row && (!focused || focused === document.body)) {
      focusAfterBar(row);
    }
  }, [dock, open]);
}

/**
 * The actions before Cancel: where they scroll in a condensed bar, their
 * edges fading while there are more. In any other it has no box of its own.
 * Each child keeps a toolbar unit of its own, as a child of the toolbar has.
 */
function BatchActionsScroll({ children }: { children: ReactNode }) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  useLayoutEffect(
    () => (box ? attachScrollSoftEdge(box, { x: true, y: false }) : undefined),
    [box]
  );
  // The keyboard's focus only: moving a button under a pointer's press would
  // lose its click.
  const onFocus = (e: FocusEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget && e.target.matches(':focus-visible')) {
      reveal(e.currentTarget, e.target);
    }
  };
  // A press on no control in the window must not focus it: the next key
  // would draw a ring round it.
  const onMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    const box = e.currentTarget;
    const taker = (e.target as Element).closest(
      'button, input, select, textarea, a[href], [tabindex]'
    );
    if (box.clientWidth && taker === box) {
      e.preventDefault();
    }
  };
  return (
    // The window takes no action of its own: its handlers serve the buttons in it.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      ref={setBox}
      className="cds-data-table__batch-scroll cds-scroll-edge"
      // The toolbar has one tab stop. A browser makes a scrolling box one of
      // its own while that stop is Cancel, outside it.
      tabIndex={-1}
      onFocus={onFocus}
      onMouseDown={onMouseDown}>
      {Children.toArray(children).map((child, i) => (
        <div
          key={isValidElement(child) ? (child.key ?? i) : i}
          className="cds-toolbar__unit">
          {child}
        </div>
      ))}
    </div>
  );
}

/**
 * Marks each of the bar's dividers whose neighbors sit on different lines, which
 * data-table.scss hides.
 */
function markDividers(dock: HTMLElement) {
  const tools = dock.querySelector(
    '.cds-data-table__batch-actions [role="toolbar"]'
  );
  // Every action, a link too.
  const controls = Array.from(
    tools?.querySelectorAll('.cds-toolbar__ctl') ?? []
  );
  tools?.querySelectorAll('.cds-toolbar__divider').forEach((divider) => {
    const at = (side: number) => (control: Element) =>
      !!(divider.compareDocumentPosition(control) & side);
    const before = controls
      .filter(at(Node.DOCUMENT_POSITION_PRECEDING))
      .pop()
      ?.getBoundingClientRect();
    const after = controls
      .find(at(Node.DOCUMENT_POSITION_FOLLOWING))
      ?.getBoundingClientRect();
    divider.toggleAttribute(
      'data-cds-data-table-batch-dangling',
      !!before &&
        !!after &&
        Math.abs(before.top - after.top) > before.height / 2
    );
  });
}

/**
 * A bar that has wrapped is taller than the toolbar row it lies over and would
 * cover the column header, so the row takes the bar's height and the table
 * moves down (data-table.scss). The row's height follows the bar's surface
 * frame by frame as it unfolds and folds away, on the snap's own clock and
 * curve; a surface that doesn't move (reduced motion) takes or leaves the room
 * at once. A bar on one line is left as it is: it takes no room.
 */
function useWrappedBarRoom(dock: HTMLElement | null, open: boolean) {
  // How much of the room is in, 0 to 1: kept across a turn.
  const shown = useRef(0);
  const write = useRef<() => void>(() => {});
  useLayoutEffect(() => {
    const row = dock?.parentElement;
    const bar = dock?.querySelector<HTMLElement>('.cds-contextual-bar__bar');
    const content = bar?.querySelector('.cds-contextual-bar__content');
    if (!dock || !row || !bar || !content) {
      return;
    }
    const clear = () => {
      row.removeAttribute('data-cds-data-table-batch-room');
      row.style.removeProperty('--cds-data-table-batch-room');
      row.style.removeProperty('--cds-data-table-batch-top');
    };
    // The row's own height, and the bar's where it has wrapped (else 0).
    let line = 0;
    let tall = 0;
    write.current = () => {
      if (!tall) {
        clear();
        return;
      }
      const room = line + Math.max(0, tall - line) * shown.current;
      row.setAttribute('data-cds-data-table-batch-room', '');
      row.style.setProperty('--cds-data-table-batch-room', `${room}px`);
      // The bar's base on the row's bottom edge while the room opens and
      // closes; in a row already taller than the bar, the bar at its top.
      row.style.setProperty(
        '--cds-data-table-batch-top',
        `${Math.min(0, room - tall)}px`
      );
    };
    const read = () => {
      clear();
      line = row.offsetHeight;
      const control = bar.querySelector<HTMLElement>('.cds-toolbar__ctl');
      const pad = getComputedStyle(content);
      const one =
        (control?.offsetHeight ?? 0) +
        (parseFloat(pad.paddingTop) || 0) +
        (parseFloat(pad.paddingBottom) || 0);
      tall = control && bar.offsetHeight > one + 1 ? bar.offsetHeight : 0;
      write.current();
      markDividers(dock);
    };
    read();
    // A width change wraps or unwraps it.
    const sizes =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read);
    sizes?.observe(bar);
    return () => {
      sizes?.disconnect();
      write.current = () => {};
      shown.current = 0;
      clear();
    };
  }, [dock]);

  useLayoutEffect(() => {
    const bar = dock?.querySelector<HTMLElement>('.cds-contextual-bar__bar');
    const surface = bar?.querySelector<HTMLElement>(
      '.cds-contextual-bar__frame'
    );
    if (!bar || !surface) {
      return;
    }
    let raf = 0;
    // The fold starts a render after `open` turns false: wait for it.
    let still = 0;
    const step = () => {
      const moving = !!surface
        .getAnimations?.()
        .some((a) => a.playState === 'running' || a.pending);
      if (moving) {
        still = 0;
        // Both as drawn, so a scaled ancestor cancels out.
        shown.current = Math.min(
          1,
          surface.getBoundingClientRect().height /
            (bar.getBoundingClientRect().height || 1)
        );
      } else {
        still += 1;
        // At rest open, all of it; closing, it holds until the bar is gone.
        if (open) {
          shown.current = 1;
        }
      }
      write.current();
      if (moving || still < 4) {
        raf = requestAnimationFrame(step);
      }
    };
    step();
    return () => cancelAnimationFrame(raf);
  }, [dock, open]);
}

export const TableBatchActions = forwardRef<
  HTMLDivElement,
  TableBatchActionsProps
>(function TableBatchActions(
  {
    children,
    className,
    shouldShowBatchActions = false,
    totalSelected,
    totalCount = 0,
    onCancel,
    onSelectAll,
    translateWithId,
    'aria-label': label = 'Batch actions',
    timeScale,
    ...rest
  },
  ref
) {
  const t = (
    id: TableBatchActionsMessageId,
    args: { totalSelected?: number; totalCount?: number } = {}
  ) => translateWithId?.(id, args) ?? STRINGS[id];
  // v11's string for the count. One that starts with the number gives the words
  // beside it, the number rolling on its own; one that says it anywhere else
  // ("Selected: 2 items") rolls whole; one without it follows the number.
  const countId =
    totalSelected === 1
      ? 'carbon.table.batch.item.selected'
      : 'carbon.table.batch.items.selected';
  const countString = (n: number, of = totalCount) =>
    t(countId, { totalSelected: n, totalCount: of });
  const counted = countString(totalSelected);
  const lead = `${totalSelected} `;
  const led = counted.startsWith(lead);
  const whole =
    !led &&
    saysCount(
      counted,
      countString(totalSelected + 1),
      totalSelected === 1 ? countString(1, 222) : undefined
    );
  const words = led ? counted.slice(lead.length) : counted;
  const selectAll = translateWithId
    ? t('carbon.table.batch.selectAll', { totalCount })
    : `${STRINGS['carbon.table.batch.selectAll']} (${totalCount})`;
  const open = shouldShowBatchActions && totalSelected > 0;
  const [dock, setDock] = useState<HTMLDivElement | null>(null);
  const rootRef = useCallback(
    (node: HTMLDivElement | null) => {
      setDock(node);
      if (typeof ref === 'function') {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    },
    [ref]
  );
  useWrappedBarRoom(dock, open);
  useFocusReturn(dock, open);
  // New actions can wrap the lines another way without changing the bar's size.
  useLayoutEffect(() => {
    if (dock) {
      markDividers(dock);
    }
  });
  return (
    <ContextualBar
      label={label}
      placement="toolbar"
      open={open}
      timeScale={timeScale}
      rootProps={rest}
      rootRef={rootRef}
      className={['cds-data-table__batch', className]
        .filter(Boolean)
        .join(' ')}>
      <ContextualBar.Count
        value={totalSelected}
        format={whole ? () => counted : undefined}
        label={whole ? undefined : words}
      />
      <span className="cds-data-table__batch-actions">
        <Toolbar aria-label={label} size="sm" overflow="none">
          <BatchActionsScroll>
            {onSelectAll ? (
              <>
                <ToolbarButton
                  label={selectAll}
                  onClick={(e) =>
                    onSelectAll(e as MouseEvent<HTMLButtonElement>)
                  }
                />
                <ToolbarDivider />
              </>
            ) : null}
            {children}
          </BatchActionsScroll>
          <ToolbarDivider />
          <ToolbarButton
            label={t('carbon.table.batch.cancel')}
            renderIcon={Close}
            onClick={(e) => onCancel(e as MouseEvent<HTMLButtonElement>)}
          />
        </Toolbar>
      </span>
    </ContextualBar>
  );
});
TableBatchActions.displayName = 'TableBatchActions';

/**
 * v11's props: its own, and any button attribute or handler for the element.
 * A danger `kind` keeps its red. `size`, the other `kind`s, Button's tooltip
 * props (`autoAlign`, `closeOnActivation`, `defaultOpen`, `enterDelayMs`,
 * `leaveDelayMs`, `tooltipAlignment`, `tooltipDropShadow`,
 * `tooltipHighContrast`, `tooltipPosition`), and `badgeCount`, `isExpressive`
 * and `wrapperClasses` are accepted and have no effect: the bar's toolbar sets
 * each button's size and tooltip, and draws it without a badge or a wrapper.
 */
export interface TableBatchActionProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** The action's text: its label beside the icon (v11's), and its name. */
  children?: ReactNode;
  /** v11's: a motion icon. */
  renderIcon?: ElementType;
  /** v11's: the name of an icon-only action. */
  iconDescription?: string;
  /** v11's: the icon alone (`renderIcon`'s, or an element child), its name the tooltip. */
  hasIconOnly?: boolean;
  disabled?: boolean;
  /** v11's: the element or component the action is drawn as. */
  as?: ElementType;
  /** v11's: makes an enabled action a link. */
  href?: string;
  rel?: string;
  target?: string;
  /**
   * Not applied inside the bar, which has one tab stop.
   * The arrow keys move it. Outside the bar this is the element's.
   */
  tabIndex?: number;
}

/** The `kind`s v11's Button reads a `dangerDescription` out for. */
const DANGER_KINDS = ['danger', 'danger--tertiary', 'danger--ghost'];

/** The class that keeps a danger `kind` red on the bar (data-table.scss). */
const DANGER_CLASSES: Record<string, string> = {
  danger: 'cds-data-table__batch-action--danger',
  'danger--primary': 'cds-data-table__batch-action--danger',
  'danger--tertiary': 'cds-data-table__batch-action--danger-ink',
  'danger--ghost': 'cds-data-table__batch-action--danger-ink',
};

/**
 * v11's Button props for its look and its tooltip. The bar's toolbar sets both,
 * so they are kept off the element.
 */
const UNUSED_BUTTON_PROPS = [
  'autoAlign',
  'badgeCount',
  'closeOnActivation',
  'dangerDescription',
  'defaultOpen',
  'enterDelayMs',
  'isExpressive',
  'isSelected',
  'kind',
  'leaveDelayMs',
  'size',
  'tooltipAlignment',
  'tooltipDropShadow',
  'tooltipHighContrast',
  'tooltipPosition',
  'wrapperClasses',
];

/** The text of a node: its strings and numbers, in order. */
function textOf(node: ReactNode): string {
  return Children.toArray(node)
    .map((n) =>
      typeof n === 'string' || typeof n === 'number'
        ? String(n)
        : isValidElement<{ children?: ReactNode }>(n)
          ? textOf(n.props.children)
          : ''
    )
    .join('');
}

/** v11's TableBatchAction as one of the bar's toolbar buttons: a ghost button, its icon and its text. */
export const TableBatchAction = forwardRef<
  HTMLButtonElement,
  TableBatchActionProps
>(function TableBatchAction(
  {
    children,
    renderIcon,
    iconDescription,
    hasIconOnly = false,
    onClick,
    ...props
  },
  ref
) {
  const rest = Object.fromEntries(
    Object.entries(props).filter(([key]) => !UNUSED_BUTTON_PROPS.includes(key))
  ) as typeof props;
  // v11's Button: a danger kind's description, hidden in the button and, but
  // for a plain link, describing it.
  const {
    kind = '',
    dangerDescription,
    isSelected,
  } = props as {
    kind?: string;
    dangerDescription?: string;
    isSelected?: boolean;
  };
  const dangerId = useId();
  const danger = DANGER_KINDS.includes(kind) && !!dangerDescription;
  const link = !props.as && !!props.href && !props.disabled;
  // v11's: a ghost icon-only action's selection, as state only.
  const pressed =
    props['aria-pressed'] ??
    (hasIconOnly && kind === 'ghost' && !link ? isSelected : undefined);
  const text = textOf(children).trim();
  // Text, or an element that renders its own (a translated message).
  const shows = Children.toArray(children).some(
    (n) => typeof n !== 'string' || !!n.trim()
  );
  // v11's other icon-only form: the icon is the child, drawn as it is.
  const nodes = Children.toArray(children);
  const childIcon =
    hasIconOnly &&
    !renderIcon &&
    !!iconDescription &&
    // An element with words of its own is a label, not an icon.
    !text &&
    nodes.some(isValidElement) &&
    nodes.every((n) => isValidElement(n) || !String(n).trim());
  const iconOnly = hasIconOnly && (!!renderIcon || childIcon);
  const name = iconOnly ? iconDescription || text : text || iconDescription;
  return (
    <ToolbarButton
      {...rest}
      className={
        [rest.className, DANGER_CLASSES[kind]].filter(Boolean).join(' ') ||
        undefined
      }
      aria-pressed={pressed}
      {...(danger && !link ? { 'aria-describedby': dangerId } : null)}
      assistiveContent={
        danger ? (
          <span id={dangerId} className="cds-data-table__assistive">
            {dangerDescription}
          </span>
        ) : undefined
      }
      buttonRef={ref}
      label={name || ''}
      // An icon alone with no words for a name takes it from what the
      // children render.
      labelContent={shows && !(iconOnly && name) ? children : undefined}
      renderIcon={renderIcon}
      showLabel={!hasIconOnly && shows}
      onClick={(e) => onClick?.(e as MouseEvent<HTMLButtonElement>)}>
      {childIcon ? children : undefined}
    </ToolbarButton>
  );
});
TableBatchAction.displayName = 'TableBatchAction';
