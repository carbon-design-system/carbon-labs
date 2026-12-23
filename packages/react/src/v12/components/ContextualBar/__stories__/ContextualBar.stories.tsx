/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React, { useState, type ReactNode } from 'react';
import { spacing05, spacing07 } from '@carbon/layout';
import { Button } from '@carbon-labs/react-button';
import { Checkbox } from '@carbon-labs/react-checkbox';
import {
  Close,
  Copy,
  Download,
  Edit,
  Information,
  Launch,
  Share,
  TrashCan,
} from '@carbon-labs/react-motion-icons';
import {
  Toolbar as ActionToolbar,
  ToolbarButton,
  ToolbarDivider,
} from '@carbon-labs/react-toolbar';
import { AppShell, Header } from '@carbon-labs/react-app-shell';
import { Scroller } from '@carbon-labs/react-scroller';
import { Search } from '@carbon-labs/react-search';
import { Select, SelectItem } from '@carbon-labs/react-select';
import { TextInput } from '@carbon-labs/react-text-input';
import '@carbon-labs/react-selection-kit/scss/selection-kit.scss';
import { ContextualBar } from '../index';
import type {
  ContextualBarPlacement,
  ContextualBarProps,
  ContextualBarVariant,
} from '../index';
import mdx from './ContextualBar.mdx';

type Kind = NonNullable<ContextualBarProps['kind']>;

const PLACEMENTS: ContextualBarPlacement[] = ['inline', 'overlay', 'toolbar'];
const VARIANTS: ContextualBarVariant[] = ['tonal', 'inverse'];
const KINDS: Kind[] = [
  'info',
  'info-square',
  'success',
  'warning',
  'warning-alt',
  'error',
];

export default {
  title: 'V12/ContextualBar',
  component: ContextualBar,
  subcomponents: {
    'ContextualBar.Count': ContextualBar.Count,
    'ContextualBar.Swap': ContextualBar.Swap,
  },
  tags: ['alpha'],
  parameters: {
    docs: {
      page: mdx,
    },
    v12: {
      motion: [
        'axial',
        'snap-in',
        'snap-out',
        'content',
        'content-fade',
        'room',
        'dock-mask',
        'count',
        'swap',
        'stillness',
      ],
      reduced: {
        axial: 'at-once',
        'snap-in': 'shorter-clock',
        'snap-out': 'shorter-clock',
        content: 'at-once',
        'content-fade': 'at-once',
        room: 'at-once',
        'dock-mask': 'at-once',
        count: 'at-once',
        swap: 'at-once',
      },
      states: ['closed', 'open'],
    },
  },
  argTypes: {
    placement: { control: 'inline-radio', options: PLACEMENTS },
    variant: { control: 'inline-radio', options: VARIANTS },
    kind: { control: 'select', options: KINDS },
    originBand: { control: { type: 'range', min: 0, max: 0.5, step: 0.05 } },
    shadow: { control: 'boolean' },
    timeScale: { control: { type: 'range', min: 0.1, max: 4, step: 0.1 } },
    inset: { control: 'inline-radio', options: ['default', 'flush'] },
    open: { control: false },
    actions: { control: false },
    children: { control: false },
  },
};

const stage = { display: 'grid', gap: 16, maxInlineSize: '48rem' };
/**
 * A page with no global header above it: the dock's line is the top of the
 * view, so a bar at the top of the story rests in its place and pushes what
 * follows, rather than sticking 3rem down over it.
 */
const page = { ...stage, ['--cds-contextual-bar-top' as string]: '0px' };
const controls = {
  display: 'flex',
  gap: 8,
  flexWrap: 'wrap' as const,
  alignItems: 'center',
};
const text = { margin: 0, maxInlineSize: '40rem' };
/** A list in the kit's Scroller, with no global header above it: the dock sticks at its top. */
const scroller = {
  ['--cds-contextual-bar-top' as string]: '0px',
  blockSize: 360,
  border: '1px solid var(--cds-border-subtle-01, #c6c6c6)',
};
/** The rows' content sits in by `spacing-05`, the bar's own inset, so the bar's text lines up with theirs. */
const list = {
  margin: 0,
  padding: `0 ${spacing05} ${spacing05}`,
  listStyle: 'none',
};
const listRow = {
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  minBlockSize: 48,
  borderBlockEnd: '1px solid var(--cds-border-subtle-01, #e0e0e0)',
};
/** A toolbar row: the line a `toolbar` bar lies over. */
const toolbarRow = {
  position: 'relative' as const,
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  minBlockSize: 48,
  paddingInline: 16,
};
/** The actions, at the row's end. */
const end = {
  display: 'flex',
  alignItems: 'center',
  marginInlineStart: 'auto',
};

const FILES = [
  'Annual report',
  'Budget draft',
  'Field notes',
  'Meeting agenda',
  'Product brief',
  'Research plan',
  'Survey results',
  'Team roster',
  'Travel policy',
  'Supplier list',
  'Style guide',
  'Weekly summary',
];

/** Which rows are selected. */
function useSelection() {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  const clear = () => setSelected(new Set());
  return { selected, toggle, clear };
}

/** The rows, each with a checkbox. */
function Rows({
  id,
  selected,
  onToggle,
}: {
  id: string;
  selected: ReadonlySet<string>;
  onToggle: (name: string) => void;
}) {
  return (
    <ul style={list} aria-label="Files">
      {FILES.map((name, i) => (
        <li key={name} style={listRow}>
          <Checkbox
            id={`${id}-${i}`}
            labelText={name}
            checked={selected.has(name)}
            onChange={() => onToggle(name)}
          />
        </li>
      ))}
    </ul>
  );
}

/** What the bar shows for a selection: a rolling count, then a toolbar of ghost actions, one item's or many items'. */
function SelectionActions({
  count,
  onClear,
}: {
  count: number;
  onClear: () => void;
}) {
  return (
    <>
      <ContextualBar.Count
        value={count}
        label={(n) => (n === 1 ? 'item selected' : 'items selected')}
      />
      <span style={end}>
        <ActionToolbar aria-label="Selection actions" size="sm" overflow="none">
          <ContextualBar.Swap swapKey={count === 1 ? 'one' : 'many'}>
            {count === 1 ? (
              <>
                <ToolbarButton label="Open" renderIcon={Launch} />
                <ToolbarButton label="Rename" renderIcon={Edit} />
                <ToolbarButton label="Details" renderIcon={Information} />
              </>
            ) : (
              <>
                <ToolbarButton label="Copy" renderIcon={Copy} />
                <ToolbarButton label="Share" renderIcon={Share} />
              </>
            )}
          </ContextualBar.Swap>
          <ToolbarButton label="Download" renderIcon={Download} />
          <ToolbarButton
            label="Delete"
            renderIcon={TrashCan}
            onClick={onClear}
          />
          <ToolbarDivider />
          <ToolbarButton
            label="Clear selection"
            renderIcon={Close}
            onClick={onClear}
          />
        </ActionToolbar>
      </span>
    </>
  );
}

/** The list's own toolbar: a search field and its actions. */
function ToolbarFields({ children }: { children?: ReactNode }) {
  return (
    <div style={toolbarRow}>
      <Search labelText="Search" placeholder="Search files" />
      <Button size="sm" variant="outlined">
        Filter
      </Button>
      <Button size="sm" variant="outlined">
        Upload
      </Button>
      {children}
    </div>
  );
}

/** Select rows to show the bar; clear them to fold it away. The count rolls, and the actions swap between one item and many. */
export const Default = {
  args: {
    label: 'Selection',
    placement: 'inline',
    variant: 'tonal',
    kind: 'info',
    originBand: 0.5,
    shadow: false,
    timeScale: 1,
  },
  render: function DefaultStory(args: ContextualBarProps) {
    const { selected, toggle, clear } = useSelection();
    const bar = (
      <ContextualBar {...args} open={selected.size > 0}>
        <SelectionActions count={selected.size} onClear={clear} />
      </ContextualBar>
    );
    const inToolbar = args.placement === 'toolbar';
    return (
      <div style={stage}>
        <Scroller style={scroller} aria-label="File list">
          <ToolbarFields>{inToolbar ? bar : null}</ToolbarFields>
          {inToolbar ? null : bar}
          <Rows
            id="contextual-bar-default"
            selected={selected}
            onToggle={toggle}
          />
        </Scroller>
      </div>
    );
  },
};

/** Inline, the default: in the flow. Its room opens and the rows glide down; scroll and it stays docked over them. */
export const Inline = {
  render: function InlineStory() {
    const { selected, toggle, clear } = useSelection();
    return (
      <div style={stage}>
        <p style={text}>
          Scroll down, then select a row: the bar grows from the edge nearer the
          press.
        </p>
        <Scroller style={scroller} aria-label="File list">
          <ContextualBar label="Selection" open={selected.size > 0}>
            <SelectionActions count={selected.size} onClear={clear} />
          </ContextualBar>
          <Rows
            id="contextual-bar-inline"
            selected={selected}
            onToggle={toggle}
          />
        </Scroller>
      </div>
    );
  },
};

/** `placement="overlay"`: a pill over the rows. It takes no room, so the rows never move. */
export const Overlay = {
  render: function OverlayStory() {
    const { selected, toggle, clear } = useSelection();
    return (
      <div style={stage}>
        <Scroller style={scroller} aria-label="File list">
          <ContextualBar
            label="Selection"
            placement="overlay"
            open={selected.size > 0}>
            <SelectionActions count={selected.size} onClear={clear} />
          </ContextualBar>
          <Rows
            id="contextual-bar-overlay"
            selected={selected}
            onToggle={toggle}
          />
        </Scroller>
      </div>
    );
  },
};

/** `placement="toolbar"`: the bar takes the toolbar row's place while rows are selected, and the row's own fields hide. */
export const Toolbar = {
  render: function ToolbarStory() {
    const { selected, toggle, clear } = useSelection();
    return (
      <div style={stage}>
        <Scroller style={scroller} aria-label="File list">
          <ToolbarFields>
            <ContextualBar
              label="Selection"
              placement="toolbar"
              open={selected.size > 0}>
              <SelectionActions count={selected.size} onClear={clear} />
            </ContextualBar>
          </ToolbarFields>
          <Rows
            id="contextual-bar-toolbar"
            selected={selected}
            onToggle={toggle}
          />
        </Scroller>
      </div>
    );
  },
};

/** Tonal and inverse, with each status. Show the bars, then change the status. */
export const Variants = {
  render: function VariantsStory() {
    const [open, setOpen] = useState(true);
    const [kind, setKind] = useState<Kind | null>('info');
    return (
      <div style={page}>
        <div style={controls}>
          <Button
            size="sm"
            variant="outlined"
            onClick={() => setOpen((o) => !o)}>
            {open ? 'Hide the bars' : 'Show the bars'}
          </Button>
        </div>
        <div style={controls} role="group" aria-label="Status">
          <Button
            size="sm"
            variant="outlined"
            aria-pressed={kind === null}
            onClick={() => setKind(null)}>
            No status
          </Button>
          {KINDS.map((k) => (
            <Button
              size="sm"
              variant="outlined"
              key={k}
              aria-pressed={kind === k}
              onClick={() => setKind(k)}>
              {k}
            </Button>
          ))}
        </div>
        {VARIANTS.map((variant) => (
          <div key={variant} style={{ display: 'grid', gap: 8 }}>
            <h3 style={{ margin: 0 }}>{variant}</h3>
            <ContextualBar
              label={`Status, ${variant}`}
              open={open}
              variant={variant}
              kind={kind}>
              <span>3 changes waiting for review</span>
              <span style={end}>
                <Button size="sm" frame="none">
                  Undo
                </Button>
              </span>
            </ContextualBar>
            <p style={text}>The page goes on below the bar.</p>
          </div>
        ))}
      </div>
    );
  },
};

/** `actions` at the bar's end, and `inset="flush"` across a box that has its own padding. */
export const ActionsAndFlush = {
  render: function ActionsAndFlushStory() {
    const [open, setOpen] = useState(true);
    return (
      <div
        style={{
          ...page,
          display: 'flex',
          flexDirection: 'column',
          padding: 16,
          border: '1px solid var(--cds-border-subtle-01, #e0e0e0)',
          borderRadius: 8,
        }}>
        <div style={controls}>
          <Button size="sm" variant="outlined" onClick={() => setOpen(!open)}>
            {open ? 'Hide the bar' : 'Show the bar'}
          </Button>
        </div>
        <ContextualBar
          label="Draft changes"
          open={open}
          inset="flush"
          actions={
            <>
              <Button size="sm" frame="none" onClick={() => setOpen(false)}>
                Discard
              </Button>
              <Button size="sm" frame="none" onClick={() => setOpen(false)}>
                Save
              </Button>
            </>
          }>
          <span>You have unsaved changes.</span>
        </ContextualBar>
        <p style={text}>The page goes on below the bar.</p>
      </div>
    );
  },
};

const SAVED = { name: 'Northwind', region: 'East' };

/** Change a field to show the bar; save or discard to fold it away. */
export const UnsavedChanges = {
  render: function UnsavedChangesStory() {
    const [values, setValues] = useState(SAVED);
    const [last, setLast] = useState(SAVED);
    const dirty = values.name !== last.name || values.region !== last.region;
    return (
      // A flex column, so the bar's room takes in the gap it adds (see InAColumnWithGap).
      <div style={{ ...page, display: 'flex', flexDirection: 'column' }}>
        <ContextualBar label="Unsaved changes" open={dirty}>
          <span>You have unsaved changes.</span>
          <span style={end}>
            <Button size="sm" frame="none" onClick={() => setValues(last)}>
              Discard
            </Button>
            <Button size="sm" frame="none" onClick={() => setLast(values)}>
              Save
            </Button>
          </span>
        </ContextualBar>
        <div style={{ display: 'grid', gap: 16, maxInlineSize: '24rem' }}>
          <TextInput
            id="contextual-bar-name"
            labelText="Name"
            value={values.name}
            onChange={(e) => setValues({ ...values, name: e.target.value })}
          />
          <Select
            id="contextual-bar-region"
            labelText="Region"
            value={values.region}
            onChange={(e) => setValues({ ...values, region: e.target.value })}>
            <SelectItem value="East" text="East" />
            <SelectItem value="West" text="West" />
            <SelectItem value="Central" text="Central" />
          </Select>
        </div>
      </div>
    );
  },
};

/**
 * Inline in a flex column that spaces its items with `gap`: the bar's room opens and closes on
 * its clock including the gap it adds, so the content below never moves by the gap in one frame.
 * (A grid's tracks cannot be smaller than nothing: a bar in a grid adds the gap at once.)
 */
export const InAColumnWithGap = {
  render: function InAColumnWithGapStory() {
    const [open, setOpen] = useState(false);
    return (
      <div
        data-testid="gap-column"
        style={{
          ...stage,
          ['--cds-contextual-bar-top' as string]: '0px',
          display: 'flex',
          flexDirection: 'column',
          gap: 24,
        }}>
        <h2 style={{ margin: 0 }}>Settings</h2>
        <ContextualBar label="Unsaved settings" open={open}>
          <span>1 unsaved change</span>
          <span style={end}>
            <Button size="sm" frame="none" onClick={() => setOpen(false)}>
              Discard
            </Button>
          </span>
        </ContextualBar>
        <div data-testid="gap-below" style={controls}>
          <Button size="sm" variant="outlined" onClick={() => setOpen(!open)}>
            {open ? 'Hide the bar' : 'Show the bar'}
          </Button>
        </div>
      </div>
    );
  },
};

const PARAGRAPH =
  'The page goes on below the bar. Scroll it: the bar docks under the header, the page fading out beneath it, and nothing shows above it.';

/** Inline, first in an app shell's inset workspace, the page scrolling: it docks under the header, 8px into the workspace. */
export const InAppShell = {
  parameters: { layout: 'fullscreen' },
  render: function InAppShellStory() {
    const [open, setOpen] = useState(true);
    return (
      <AppShell
        frame="inset"
        mainTheme="inverse"
        mainProps={{ style: { padding: spacing07 } }}
        header={<Header aria-label="Example" name="Example" product="Shell" />}>
        <ContextualBar label="Draft" open={open}>
          <span>Draft · 1 change</span>
          <span style={end}>
            <Button size="sm" frame="none" onClick={() => setOpen(false)}>
              Discard
            </Button>
          </span>
        </ContextualBar>
        <div style={{ display: 'grid', gap: 16 }}>
          <h1 style={{ margin: 0 }}>A page</h1>
          <div style={controls}>
            <Button
              size="sm"
              variant="outlined"
              onClick={() => setOpen((o) => !o)}>
              {open ? 'Hide the bar' : 'Show the bar'}
            </Button>
          </div>
          {Array.from({ length: 40 }, (_, i) => (
            <p key={i} style={text}>
              {PARAGRAPH}
            </p>
          ))}
        </div>
      </AppShell>
    );
  },
};
