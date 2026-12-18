/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Select, SelectItem } from '@carbon-labs/react-select';
import { TextInput } from '@carbon-labs/react-text-input';
import { Button } from '@carbon-labs/react-button';
import '@carbon-labs/react-selection-kit/scss/selection-kit.scss';
import {
  Analytics,
  Dashboard,
  Download,
  Edit,
  Package,
  Settings,
  Share,
  TrashCan,
} from '@carbon-labs/react-motion-icons';
import { AppShell, Header, Region } from '@carbon-labs/react-app-shell';
import type { AppShellNavRenderProps } from '@carbon-labs/react-app-shell';
import { SideNav, SideNavLink } from '@carbon-labs/react-side-nav';
import {
  DataTable,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@carbon-labs/react-data-table';
import type { DataTableRenderProps } from '@carbon-labs/react-data-table';
import { SIDE_PANEL_FRAMES, SidePanel } from '../index';
import type {
  SidePanelExit,
  SidePanelFrame,
  SidePanelPlacement,
  SidePanelProps,
  SidePanelSize,
} from '../index';
import mdx from './SidePanel.mdx';

const SIZES: SidePanelSize[] = ['xs', 'sm', 'md', 'lg', 'xl', '2xl'];
const PLACEMENTS: SidePanelPlacement[] = ['start', 'end'];
const EXITS: SidePanelExit[] = ['collapse', 'reversed'];

export default {
  title: 'V12/SidePanel',
  component: SidePanel,
  tags: ['alpha'],
  parameters: {
    layout: 'fullscreen',
    docs: {
      page: mdx,
    },
    v12: {
      motion: [
        'snap-by-its-edge',
        'axial-timing',
        'snap-floating',
        'content-arrival',
        'collapse-exit',
        'push',
        'overlay',
        'step-swap',
        'condensed-title',
        'tooltip-hold',
      ],
      reduced: {
        'snap-by-its-edge': 'shorter-clock',
        'snap-floating': 'at-once',
        'content-arrival': 'at-once',
        push: 'at-once',
        overlay: 'shorter-clock',
        'step-swap': 'at-once',
      },
      states: ['closed', 'open'],
    },
  },
  argTypes: {
    size: { control: 'inline-radio', options: SIZES },
    placement: { control: 'inline-radio', options: PLACEMENTS },
    frame: { control: 'inline-radio', options: SIDE_PANEL_FRAMES },
    scope: { control: 'inline-radio', options: ['page', 'container'] },
    exit: { control: 'inline-radio', options: EXITS },
    timeScale: { control: { type: 'range', min: 0.1, max: 4, step: 0.1 } },
    open: { control: false },
    children: { control: false },
    actions: { control: false },
    actionToolbarButtons: { control: false },
    currentStep: { control: false },
    launcherButtonRef: { control: false },
    selectorPageContent: { control: false },
    selectorPrimaryFocus: { control: false },
    decorator: { control: false },
    slug: { control: false },
  },
};

/**
 * One screen: a framed stage no taller than the window, with the panel placed
 * inside it (`scope="container"`), so a story shows whole on one screen, in the
 * docs page as well as on its own.
 */
const stage = {
  position: 'relative' as const,
  overflow: 'hidden',
  boxSizing: 'border-box' as const,
  blockSize: 'min(100vh, 34rem)',
  minBlockSize: 340,
  border: '1px solid var(--cds-border-subtle)',
};

/** The page beside the panel; with `slideIn` its margin makes room. */
const page = {
  display: 'grid',
  gap: 16,
  alignContent: 'start',
  justifyItems: 'start',
  padding: 24,
};

/** How tall a story's frame is in the review app: the stage, which holds the panel whole. */
const STAGE = 380;

const row = { display: 'flex', gap: 16, flexWrap: 'wrap' as const };
const text = { margin: 0, maxInlineSize: '40rem' };
const fields = { display: 'grid', gap: 16 };

/** A few form fields for the panel's body. */
function Filters({ id }: { id: string }) {
  return (
    <div style={fields}>
      <TextInput
        id={`${id}-name`}
        labelText="Name contains"
        defaultValue="report"
      />
      <Select id={`${id}-status`} labelText="Status" defaultValue="active">
        <SelectItem value="active" text="Active" />
        <SelectItem value="paused" text="Paused" />
        <SelectItem value="archived" text="Archived" />
      </Select>
    </div>
  );
}

/** Press the button to open the panel over the page. `includeOverlay` dims the page and keeps focus in the panel; a press on the dim, the close button or Escape closes it. `scope="container"` places the panel inside the stage, not the window. */
export const Default = {
  parameters: { v12: { frameHeight: STAGE } },
  args: {
    title: 'Edit project',
    subtitle: 'Change the filters, then save.',
    labelText: 'Projects',
    size: 'md',
    placement: 'end',
    frame: 'flush',
    scope: 'container',
    exit: 'collapse',
    includeOverlay: true,
    slideIn: false,
    animateTitle: true,
    condensedActions: false,
    closeIconDescription: 'Close',
    timeScale: 1,
  },
  render: function DefaultStory(args: SidePanelProps) {
    const [open, setOpen] = useState(false);
    const launcher = useRef<HTMLElement>(null);
    const close = () => setOpen(false);
    return (
      <div style={stage}>
        <div id="side-panel-story-default" style={page}>
          <Button
            size="sm"
            variant="outlined"
            ref={launcher}
            onClick={() => setOpen(true)}>
            Open side panel
          </Button>
          <p style={text}>
            The list of projects stays on the page while the panel is open.
          </p>
        </div>
        <SidePanel
          {...args}
          open={open}
          launcherButtonRef={launcher}
          selectorPageContent="#side-panel-story-default"
          onRequestClose={close}
          actions={[
            { label: 'Cancel', onClick: close },
            { label: 'Save', onClick: close },
          ]}>
          <Filters id="side-panel-story-default" />
        </SidePanel>
      </div>
    );
  },
};

interface PanelPick {
  size: SidePanelSize;
  placement: SidePanelPlacement;
  frame: SidePanelFrame;
  exit: SidePanelExit;
}

const BASE: PanelPick = {
  size: 'md',
  placement: 'end',
  frame: 'flush',
  exit: 'collapse',
};

const choiceRow = {
  display: 'flex',
  gap: 8,
  flexWrap: 'wrap' as const,
  alignItems: 'center',
};
const choiceLabel = {
  inlineSize: '5rem',
  color: 'var(--cds-text-secondary)',
};

/**
 * Every placement, size, frame and exit in one place. Each button opens the
 * panel in that option. The sizes are xs 16rem, sm 20rem, md 30rem, lg 40rem,
 * xl 75% and 2xl 90%. Flush is attached to the edge; inset sits 8px in;
 * floating is raised over the page and opens from the press. Collapse pulls
 * the far edge back to the near one; reversed plays the entrance back.
 */
export const Options = {
  parameters: { v12: { frameHeight: STAGE } },
  render: function OptionsStory() {
    // One panel a frame, each mounted from the start: the inset and floating
    // panels hear the press that opens them (a panel that took its frame in
    // the same click as `open` would not have been listening yet).
    const [open, setOpen] = useState<SidePanelFrame | null>(null);
    const [pick, setPick] = useState<PanelPick>(BASE);
    const show = (next: Partial<PanelPick>) => {
      const now = { ...BASE, ...next };
      setPick(now);
      setOpen(now.frame);
    };
    return (
      <div style={stage}>
        <div style={page}>
          <div style={choiceRow} role="group" aria-label="Placement">
            <span style={choiceLabel}>Placement</span>
            {PLACEMENTS.map((p) => (
              <Button
                size="sm"
                variant="outlined"
                key={p}
                onClick={() => show({ placement: p })}>
                {p}
              </Button>
            ))}
          </div>
          <div style={choiceRow} role="group" aria-label="Size">
            <span style={choiceLabel}>Size</span>
            {SIZES.map((s) => (
              <Button
                size="sm"
                variant="outlined"
                key={s}
                onClick={() => show({ size: s })}>
                {s}
              </Button>
            ))}
          </div>
          <div style={choiceRow} role="group" aria-label="Frame">
            <span style={choiceLabel}>Frame</span>
            {SIDE_PANEL_FRAMES.map((f) => (
              <Button
                size="sm"
                variant="outlined"
                key={f}
                onClick={() => show({ frame: f })}>
                {f}
              </Button>
            ))}
          </div>
          <div style={choiceRow} role="group" aria-label="Exit">
            <span style={choiceLabel}>Exit</span>
            {EXITS.map((x) => (
              <Button
                size="sm"
                variant="outlined"
                key={x}
                onClick={() => show({ exit: x })}>
                {x}
              </Button>
            ))}
          </div>
        </div>
        {SIDE_PANEL_FRAMES.map((f) => (
          <SidePanel
            scope="container"
            key={f}
            open={open === f}
            frame={f}
            size={pick.size}
            placement={pick.placement}
            exit={pick.exit}
            title="Filters"
            subtitle={`${pick.frame}, ${pick.size}, ${pick.placement}, exit ${pick.exit}`}
            onRequestClose={() => setOpen(null)}>
            <Filters id={`side-panel-story-options-${f}`} />
          </SidePanel>
        ))}
      </div>
    );
  },
};

/** The workspace the panel pushes: room for the story's buttons above it, the shell filling the rest, all on one screen. */
const pushScreen = {
  display: 'flex',
  flexDirection: 'column' as const,
  boxSizing: 'border-box' as const,
  blockSize: 'min(100vh, 40rem)',
  minBlockSize: 480,
};
const pushBar = {
  display: 'flex',
  flexWrap: 'wrap' as const,
  gap: 8,
  alignItems: 'center',
  padding: 16,
};
const pushFrame = {
  position: 'relative' as const,
  flex: '1 1 0',
  minBlockSize: 0,
};
const workspacePage = {
  display: 'grid',
  gap: 24,
  alignContent: 'start',
  padding: 32,
};
const toolbar = {
  display: 'flex',
  flexWrap: 'wrap' as const,
  gap: 8,
  alignItems: 'center',
};
const cards = {
  display: 'grid',
  gap: 16,
  gridTemplateColumns: 'repeat(auto-fill, minmax(12rem, 1fr))',
};
const cardLabel = { margin: 0, color: 'var(--cds-text-secondary)' };
const cardValue = { margin: '8px 0 0', fontSize: 32, lineHeight: 1 };

const SHIPMENTS = [
  { label: 'In transit', value: '42' },
  { label: 'Delivered this week', value: '318' },
  { label: 'Delayed', value: '6' },
  { label: 'Returns open', value: '11' },
];

const PAGE_TEXT = [
  'When the panel opens, the page holds: the cards, the table and this paragraph keep their width and their place, and the panel pushes the workspace aside, covering the page from its edge.',
];

interface Shipment {
  id: string;
  destination: string;
  carrier: string;
  status: string;
}

const SHIPMENT_HEADERS = [
  { key: 'id', header: 'Shipment' },
  { key: 'destination', header: 'Destination' },
  { key: 'carrier', header: 'Carrier' },
  { key: 'status', header: 'Status' },
];

const DESTINATIONS = ['Austin', 'Boston', 'Denver', 'Seattle'];
const CARRIERS = ['North Freight', 'Coastal', 'Ridge Lines'];
const STATUSES = ['In transit', 'Delivered', 'Delayed'];

const SHIPMENT_ROWS: Shipment[] = Array.from({ length: 6 }, (_, i) => ({
  id: `SH-${String(1040 + i)}`,
  destination: DESTINATIONS[i % DESTINATIONS.length] ?? '',
  carrier: CARRIERS[i % CARRIERS.length] ?? '',
  status: STATUSES[(i * 2) % STATUSES.length] ?? '',
}));

/** The page's table: rows that keep their shape as the page makes room. */
function ShipmentsTable() {
  return (
    <DataTable rows={SHIPMENT_ROWS} headers={SHIPMENT_HEADERS}>
      {({
        rows,
        headers,
        getHeaderProps,
        getRowProps,
        getTableProps,
      }: DataTableRenderProps<Shipment, React.ReactNode[]>) => (
        <TableContainer title="Recent shipments">
          <Table {...getTableProps()} aria-label="Recent shipments">
            <TableHead>
              <TableRow>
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

const NAV = [
  { label: 'Overview', icon: Dashboard },
  { label: 'Shipments', icon: Package },
  { label: 'Reports', icon: Analytics },
  { label: 'Settings', icon: Settings },
];

/** How long the page stays held after the panel is told to close: its longest exit, slow motion included. */
const HOLD_RELEASE_MS = 900;

/**
 * Holds a page at the width it had when the panel was told to open, so the
 * push doesn't reflow it: the workspace narrows and clips it at the panel's
 * edge, and its content keeps its width and place. Let go once the panel has
 * left, so the page follows its window again.
 */
function useHeldWidth(timeScale: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number | null>(null);
  const release = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(release.current), []);
  return {
    ref,
    /** The style that holds it. */
    style: width === null ? undefined : { inlineSize: width, flex: 'none' },
    /** Hold it where it is, as the panel opens. */
    hold: () => {
      window.clearTimeout(release.current);
      setWidth((w) => w ?? ref.current?.offsetWidth ?? null);
    },
    /** Let it go, once the panel has left. */
    letGo: () => {
      window.clearTimeout(release.current);
      release.current = window.setTimeout(
        () => setWidth(null),
        HOLD_RELEASE_MS * timeScale
      );
    },
  };
}

/** The page in the workspace: a heading, a toolbar, cards that reflow, a table and a paragraph that wraps. */
function ShipmentsPage({
  launcher,
  onFilter,
}: {
  launcher: React.RefObject<HTMLElement>;
  onFilter: () => void;
}) {
  return (
    <div style={workspacePage}>
      <h1 style={{ margin: 0 }}>Shipments</h1>
      <div style={toolbar} role="toolbar" aria-label="Shipments">
        <Button size="sm" ref={launcher} onClick={onFilter}>
          Filter
        </Button>
        <Button size="sm" variant="outlined">
          Export
        </Button>
        <Button size="sm" frame="ghost">
          Refresh
        </Button>
      </div>
      <div style={cards}>
        {SHIPMENTS.map((s) => (
          <Region
            key={s.label}
            surface="quiet"
            padding="default"
            aria-label={s.label}>
            <p style={cardLabel}>{s.label}</p>
            <p style={cardValue}>{s.value}</p>
          </Region>
        ))}
      </div>
      <ShipmentsTable />
      {PAGE_TEXT.map((p) => (
        <p key={p} style={text}>
          {p}
        </p>
      ))}
    </div>
  );
}

/**
 * The push, in an app shell's inset workspace: the workspace narrows for the
 * panel, in and out, and the page in it is held: it keeps its width and place
 * and is clipped at the panel's edge, with no reflow. Pick the frame, size,
 * edge and exit in the controls.
 */
export const Push = {
  parameters: { v12: { frameHeight: 540 } },
  args: {
    frame: 'inset',
    size: 'md',
    placement: 'end',
    exit: 'collapse',
    timeScale: 1,
  },
  argTypes: {
    frame: { control: 'inline-radio', options: ['inset', 'flush'] },
  },
  render: function PushStory({
    frame,
    size,
    placement,
    exit,
    timeScale = 1,
  }: SidePanelProps) {
    const [open, setOpen] = useState(false);
    const launcher = useRef<HTMLElement>(null);
    const midOpen = useRef<number | undefined>(undefined);
    useEffect(() => () => window.clearTimeout(midOpen.current), []);
    // The page holds its width while the panel is open (and leaving).
    const held = useHeldWidth(timeScale);
    const show = () => {
      held.hold();
      setOpen(true);
    };
    const close = () => {
      window.clearTimeout(midOpen.current);
      held.letGo();
      setOpen(false);
    };
    return (
      <div style={pushScreen}>
        <div style={pushBar}>
          <Button size="sm" variant="outlined" disabled={open} onClick={show}>
            Open
          </Button>
          <Button size="sm" variant="outlined" disabled={!open} onClick={close}>
            Close
          </Button>
          <Button
            size="sm"
            variant="outlined"
            disabled={open}
            onClick={() => {
              show();
              // About halfway through an md panel's entrance.
              midOpen.current = window.setTimeout(close, 150 * timeScale);
            }}>
            Close mid-open
          </Button>
        </div>
        <div style={pushFrame}>
          <AppShell
            scope="container"
            frame="inset"
            // The push from medium up, so the docs page's narrower frame pushes too.
            layout={{ medium: { panel: 'push' } }}
            header={
              <Header aria-label="Shipping" name="Example" product="Shipping" />
            }
            nav={(n: AppShellNavRenderProps) => (
              <SideNav
                aria-label="Shipping"
                collapsible={n.collapsible}
                collapsed={n.collapsed}
                onCollapsedChange={n.onCollapsedChange}>
                {NAV.map((i) => (
                  <SideNavLink
                    key={i.label}
                    href="#"
                    current={i.label === 'Shipments'}
                    renderIcon={i.icon}
                    onClick={(e: React.MouseEvent) => e.preventDefault()}>
                    {i.label}
                  </SideNavLink>
                ))}
              </SideNav>
            )}
            panel={
              <SidePanel
                open={open}
                frame={frame}
                size={size}
                placement={placement}
                exit={exit}
                timeScale={timeScale}
                title="Filter shipments"
                subtitle="The page holds; the workspace narrows for the panel."
                launcherButtonRef={launcher}
                onRequestClose={close}
                actions={[
                  { label: 'Reset', onClick: close },
                  { label: 'Apply', onClick: close },
                ]}>
                <Filters id="side-panel-story-push" />
              </SidePanel>
            }>
            <div ref={held.ref} style={held.style}>
              <ShipmentsPage launcher={launcher} onFilter={show} />
            </div>
          </AppShell>
        </div>
      </div>
    );
  },
};

/** A toolbar under the title and up to three footer actions. Publish shows the primary button busy, then the panel closes. */
export const WithActions = {
  parameters: { v12: { frameHeight: STAGE } },
  render: function WithActionsStory() {
    const [open, setOpen] = useState(false);
    const [condensed, setCondensed] = useState(false);
    const [busy, setBusy] = useState(false);
    useEffect(() => {
      if (!busy) {
        return;
      }
      const t = window.setTimeout(() => {
        setBusy(false);
        setOpen(false);
      }, 1200);
      return () => window.clearTimeout(t);
    }, [busy]);
    const close = () => setOpen(false);
    return (
      <div style={stage}>
        <div style={page}>
          <div style={row}>
            <Button
              size="sm"
              variant="outlined"
              onClick={() => {
                setCondensed(false);
                setOpen(true);
              }}>
              Open with actions
            </Button>
            <Button
              size="sm"
              variant="outlined"
              onClick={() => {
                setCondensed(true);
                setOpen(true);
              }}>
              Open with condensed actions
            </Button>
          </div>
        </div>
        <SidePanel
          scope="container"
          open={open}
          title="Quarterly summary"
          subtitle="Draft"
          condensedActions={condensed}
          onRequestClose={close}
          actionToolbarButtons={[
            { label: 'Edit', icon: Edit },
            { label: 'Share', icon: Share },
            { label: 'Download', icon: Download },
            { label: 'Delete', icon: TrashCan },
            { label: 'Duplicate' },
          ]}
          actions={[
            { label: 'Cancel', onClick: close },
            { label: 'Save draft', onClick: close },
            {
              label: busy ? 'Publishing' : 'Publish',
              loading: busy,
              onClick: () => setBusy(true),
            },
          ]}>
          <p style={text}>
            The summary collects the figures from every team. Publish it to
            share it with everyone in the workspace.
          </p>
        </SidePanel>
      </div>
    );
  },
};

const STEPS = [
  {
    title: 'Choose a source',
    body: 'Pick the data the report reads from. You can add more sources later.',
  },
  {
    title: 'Pick the columns',
    body: 'Choose which columns appear in the report and in what order.',
  },
  {
    title: 'Review',
    body: 'Everything is ready. Create the report to share it with your team.',
  },
];

/** Steps: a new `currentStep` swaps the body out, then in. Past the first step a back button shows. */
export const MultiStep = {
  parameters: { v12: { frameHeight: STAGE } },
  render: function MultiStepStory() {
    const [open, setOpen] = useState(false);
    const [step, setStep] = useState(0);
    const last = step === STEPS.length - 1;
    const close = () => setOpen(false);
    return (
      <div style={stage}>
        <div style={page}>
          <Button
            size="sm"
            variant="outlined"
            onClick={() => {
              setStep(0);
              setOpen(true);
            }}>
            Create a report
          </Button>
        </div>
        <SidePanel
          scope="container"
          open={open}
          currentStep={step}
          labelText={`Step ${step + 1} of ${STEPS.length}`}
          title="Create a report"
          onNavigationBack={() => setStep((s) => Math.max(0, s - 1))}
          onRequestClose={close}
          actions={[
            { label: 'Cancel', onClick: close },
            {
              label: last ? 'Create' : 'Next',
              onClick: () => (last ? close() : setStep((s) => s + 1)),
            },
          ]}>
          <h3 style={{ margin: '0 0 8px' }}>{STEPS[step].title}</h3>
          <p style={text}>{STEPS[step].body}</p>
        </SidePanel>
      </div>
    );
  },
};

const ENTRIES = Array.from(
  { length: 16 },
  (_, i) =>
    `Entry ${i + 1}. A change was made to the project settings. The new values apply to every member, and the previous values are kept in the history.`
);

/** A long body scrolls. Once the title is under the top bar, the bar shows it, small. */
export const LongContent = {
  parameters: { v12: { frameHeight: STAGE } },
  render: function LongContentStory() {
    const [open, setOpen] = useState(false);
    return (
      <div style={stage}>
        <div style={page}>
          <Button size="sm" variant="outlined" onClick={() => setOpen(true)}>
            Open activity
          </Button>
        </div>
        <SidePanel
          scope="container"
          open={open}
          title="Activity"
          subtitle="Everything that changed in this project."
          onRequestClose={() => setOpen(false)}>
          <div style={fields}>
            {ENTRIES.map((e) => (
              <p key={e} style={text}>
                {e}
              </p>
            ))}
          </div>
        </SidePanel>
      </div>
    );
  },
};
