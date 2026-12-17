/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React, { useRef, useState } from 'react';
import '@carbon-labs/react-selection-kit/scss/selection-kit.scss';
import { Button } from '@carbon-labs/react-button';
import { Select, SelectItem } from '@carbon-labs/react-select';
import { TextInput } from '@carbon-labs/react-text-input';
import { Download, Edit, Share } from '@carbon-labs/react-motion-icons';
import { Tearsheet, TearsheetNarrow } from '../index';
import type {
  TearsheetInfluencerPosition,
  TearsheetNarrowProps,
  TearsheetProps,
} from '../index';
import mdx from './Tearsheet.mdx';

const POSITIONS: TearsheetInfluencerPosition[] = ['start', 'end'];
const WIDTHS: NonNullable<TearsheetProps['influencerWidth']>[] = [
  'narrow',
  'wide',
];

export default {
  title: 'V12/Tearsheet',
  component: Tearsheet,
  subcomponents: {
    TearsheetNarrow:
      TearsheetNarrow as React.ComponentType<TearsheetNarrowProps>,
  },
  tags: ['alpha'],
  parameters: {
    layout: 'fullscreen',
    docs: {
      page: mdx,
    },
    v12: {
      motion: [
        'snap-rise',
        'axial-timing',
        'collapse-exit',
        'content-arrival',
        'dim-and-blur',
        'page-recede',
        'stack-depth',
        'tooltip-hold',
      ],
      reduced: {
        'snap-rise': 'shorter-clock',
        'collapse-exit': 'shorter-clock',
        'content-arrival': 'at-once',
        'dim-and-blur': 'shorter-clock',
        'page-recede': 'at-once',
      },
      states: ['closed', 'open', 'stacked'],
    },
  },
  argTypes: {
    influencerPosition: { control: 'inline-radio', options: POSITIONS },
    influencerWidth: { control: 'inline-radio', options: WIDTHS },
    verticalPosition: { control: 'inline-radio', options: ['normal', 'lower'] },
    backdrop: { control: 'object' },
    timeScale: { control: { type: 'range', min: 0.1, max: 4, step: 0.1 } },
    open: { control: false },
    children: { control: false },
    actions: { control: false },
    headerActions: { control: false },
    influencer: { control: false },
    navigation: { control: false },
    launcherButtonRef: { control: false },
    portalTarget: { control: false },
    selectorPrimaryFocus: { control: false },
    selectorsFloatingMenus: { control: false },
    decorator: { control: false },
    slug: { control: false },
  },
};

/** The page behind the sheet: it draws back and blurs while a sheet is open. */
const page = {
  display: 'grid',
  gap: 16,
  alignContent: 'start',
  justifyItems: 'start',
  padding: 24,
  minBlockSize: 120,
};

/** How tall a story's frame is in the review app: a sheet fills the frame below a 48px gap. */
const SHEET = 420;

const choiceRow = {
  display: 'flex',
  gap: 8,
  flexWrap: 'wrap' as const,
  alignItems: 'center',
};
const choiceLabel = {
  inlineSize: '6rem',
  color: 'var(--cds-text-secondary)',
};
const text = { margin: 0, maxInlineSize: '40rem' };
const fields = { display: 'grid', gap: 16, maxInlineSize: '32rem' };

function PageText() {
  return (
    <p style={text}>
      The page stays where it is. A sheet rises over it, and it comes back as
      the sheet leaves.
    </p>
  );
}

/** A few form fields for the sheet's main area. */
function Fields({ id }: { id: string }) {
  return (
    <div style={fields}>
      <TextInput id={`${id}-name`} labelText="Name" defaultValue="Northwind" />
      <Select id={`${id}-region`} labelText="Region" defaultValue="east">
        <SelectItem value="east" text="East" />
        <SelectItem value="west" text="West" />
        <SelectItem value="central" text="Central" />
      </Select>
    </div>
  );
}

const SECTIONS = ['General', 'Members', 'Access', 'Billing', 'Review'];

/** A list for the influencer column. */
function Sections() {
  return (
    <ul style={{ margin: 0, paddingInlineStart: 20, display: 'grid', gap: 8 }}>
      {SECTIONS.map((s) => (
        <li key={s}>{s}</li>
      ))}
    </ul>
  );
}

/** Press the button to open the sheet; it rises from the bottom edge. Escape, Cancel or Create closes it. */
export const Default = {
  parameters: { v12: { frameHeight: SHEET } },
  args: {
    label: 'Projects',
    title: 'Create a project',
    description: 'Name the project and choose where its data is kept.',
    verticalPosition: 'normal',
    closeIconDescription: 'Close',
    warm: true,
    timeScale: 1,
  },
  render: function DefaultStory(args: TearsheetProps) {
    const [open, setOpen] = useState(false);
    const launcher = useRef<HTMLElement>(null);
    const close = () => setOpen(false);
    return (
      <div style={page}>
        <Button
          size="sm"
          variant="outlined"
          ref={launcher}
          onClick={() => setOpen(true)}>
          Open tearsheet
        </Button>
        <PageText />
        <Tearsheet
          {...args}
          open={open}
          launcherButtonRef={launcher}
          onClose={close}
          actions={[
            { label: 'Cancel', onClick: close },
            { label: 'Create', onClick: close },
          ]}>
          <Fields id="tearsheet-story-default" />
        </Tearsheet>
      </div>
    );
  },
};

type SheetKind = 'standard' | 'influencer' | 'passive' | 'narrow' | 'lower';

interface SheetPick {
  kind: SheetKind;
  position: TearsheetInfluencerPosition;
  width: 'narrow' | 'wide';
  backdrop: number;
}

const BASE: SheetPick = {
  kind: 'standard',
  position: 'start',
  width: 'narrow',
  backdrop: 0,
};

const BACKDROPS: { name: string; backdrop: TearsheetProps['backdrop'] }[] = [
  { name: 'Scale and blur', backdrop: { scale: true, blur: 'even' } },
  { name: 'Blur only', backdrop: { scale: false } },
  { name: 'Scale only', backdrop: { blur: false } },
  { name: 'Dim only', backdrop: false },
];

/** What each kind opens: `Tearsheet` (with an influencer, with no actions, or lower) or `TearsheetNarrow`. */
const KINDS: Record<SheetKind, { title: string; actions?: string }> = {
  standard: { title: 'Project settings', actions: 'Save' },
  influencer: { title: 'Project settings', actions: 'Save' },
  passive: { title: 'What changed' },
  narrow: { title: 'Rename the project', actions: 'Rename' },
  lower: { title: 'Import data', actions: 'Import' },
};

/** Every layout, influencer placement and backdrop in one place. Each button opens the sheet in that option. */
export const Variants = {
  parameters: { v12: { frameHeight: SHEET } },
  render: function VariantsStory() {
    const [open, setOpen] = useState(false);
    const [pick, setPick] = useState<SheetPick>(BASE);
    const show = (next: Partial<SheetPick>) => {
      setPick({ ...BASE, ...next });
      setOpen(true);
    };
    const close = () => setOpen(false);
    const { kind, position, width, backdrop } = pick;
    const { title, actions } = KINDS[kind];
    const buttons = actions
      ? [
          { label: 'Cancel', onClick: close },
          { label: actions, onClick: close },
        ]
      : undefined;
    return (
      <div style={page}>
        <div style={choiceRow} role="group" aria-label="Influencer">
          <span style={choiceLabel}>Influencer</span>
          {POSITIONS.flatMap((p) =>
            WIDTHS.map((w) => (
              <Button
                size="sm"
                variant="outlined"
                key={`${p}-${w}`}
                onClick={() =>
                  show({ kind: 'influencer', position: p, width: w })
                }>
                {p}, {w}
              </Button>
            ))
          )}
        </div>
        <div style={choiceRow} role="group" aria-label="Layout">
          <span style={choiceLabel}>Layout</span>
          <Button
            size="sm"
            variant="outlined"
            onClick={() => show({ kind: 'passive' })}>
            Passive
          </Button>
          <Button
            size="sm"
            variant="outlined"
            onClick={() => show({ kind: 'narrow' })}>
            Narrow
          </Button>
          <Button
            size="sm"
            variant="outlined"
            onClick={() => show({ kind: 'lower' })}>
            Lower
          </Button>
        </div>
        <div style={choiceRow} role="group" aria-label="Backdrop">
          <span style={choiceLabel}>Backdrop</span>
          {BACKDROPS.map((b, i) => (
            <Button
              size="sm"
              variant="outlined"
              key={b.name}
              onClick={() => show({ backdrop: i })}>
              {b.name}
            </Button>
          ))}
        </div>
        <Tearsheet
          open={open && kind !== 'narrow'}
          title={title}
          description={
            kind === 'influencer'
              ? `The influencer sits at the ${position}.`
              : kind === 'passive'
                ? 'Read only.'
                : undefined
          }
          influencer={kind === 'influencer' ? <Sections /> : undefined}
          influencerPosition={position}
          influencerWidth={width}
          verticalPosition={kind === 'lower' ? 'lower' : 'normal'}
          backdrop={BACKDROPS[backdrop].backdrop}
          onClose={close}
          actions={buttons}>
          {kind === 'passive' ? (
            <p style={text}>Three settings changed since the last visit.</p>
          ) : kind === 'lower' ? (
            <TextInput
              id="tearsheet-story-variants-lower"
              labelText="Source"
              defaultValue="contacts.csv"
            />
          ) : (
            <Fields id="tearsheet-story-variants" />
          )}
        </Tearsheet>
        <TearsheetNarrow
          open={open && kind === 'narrow'}
          label="Projects"
          title={title}
          backdrop={BACKDROPS[backdrop].backdrop}
          onClose={close}
          actions={buttons}>
          <TextInput
            id="tearsheet-story-variants-narrow"
            labelText="Name"
            defaultValue="Northwind"
          />
        </TearsheetNarrow>
      </div>
    );
  },
};

/** `headerActions` beside the title. Their tooltips wait until the sheet and its content have landed. */
export const HeaderActions = {
  parameters: { v12: { frameHeight: 340 } },
  render: function HeaderActionsStory() {
    const [open, setOpen] = useState(false);
    const close = () => setOpen(false);
    return (
      <div style={page}>
        <Button size="sm" variant="outlined" onClick={() => setOpen(true)}>
          Open with header actions
        </Button>
        <PageText />
        <Tearsheet
          open={open}
          label="Report"
          title="Quarterly summary"
          headerActions={
            <div style={{ display: 'flex', gap: 4 }}>
              <Button
                frame="ghost"
                hasIconOnly
                renderIcon={Edit}
                iconDescription="Edit"
              />
              <Button
                frame="ghost"
                hasIconOnly
                renderIcon={Share}
                iconDescription="Share"
              />
              <Button
                frame="ghost"
                hasIconOnly
                renderIcon={Download}
                iconDescription="Download"
              />
            </div>
          }
          hasCloseIcon
          onClose={close}
          actions={[{ label: 'Done', onClick: close }]}>
          <p style={text}>
            The summary collects the figures from every team. Hover an icon in
            the header to see its name.
          </p>
        </Tearsheet>
      </div>
    );
  },
};

/** A narrow sheet over another: the one below recedes, lifts, rounds its bottom corners and dims. Escape closes the top one only. */
export const Stacked = {
  parameters: { v12: { frameHeight: 420 } },
  render: function StackedStory() {
    const [first, setFirst] = useState(false);
    const [second, setSecond] = useState(false);
    const inner = useRef<HTMLElement>(null);
    const closeFirst = () => setFirst(false);
    const closeSecond = () => setSecond(false);
    return (
      <div style={page}>
        <Button size="sm" variant="outlined" onClick={() => setFirst(true)}>
          Open tearsheet
        </Button>
        <PageText />
        <Tearsheet
          open={first}
          title="Team"
          description="Everyone with access to the project."
          onClose={closeFirst}
          actions={[
            { label: 'Cancel', onClick: closeFirst },
            { label: 'Save', onClick: closeFirst },
          ]}>
          <div style={{ display: 'grid', gap: 16, justifyItems: 'start' }}>
            <p style={text}>Four members can edit this project.</p>
            <Button
              size="sm"
              variant="outlined"
              ref={inner}
              onClick={() => setSecond(true)}>
              Add a member
            </Button>
          </div>
        </Tearsheet>
        <TearsheetNarrow
          open={second}
          title="Add a member"
          launcherButtonRef={inner}
          onClose={closeSecond}
          actions={[
            { label: 'Cancel', onClick: closeSecond },
            { label: 'Add', onClick: closeSecond },
          ]}>
          <div style={fields}>
            <TextInput
              id="tearsheet-story-stack-email"
              labelText="Email"
              type="email"
              defaultValue="member@example.com"
            />
          </div>
        </TearsheetNarrow>
      </div>
    );
  },
};

const ENTRIES = Array.from(
  { length: 18 },
  (_, i) =>
    `Entry ${i + 1}. A setting changed on the project. The new value applies to every member, and the old one is kept in the history.`
);

/** A long main area scrolls inside the sheet, the header and the actions in place. */
export const LongContent = {
  parameters: { v12: { frameHeight: 420 } },
  render: function LongContentStory() {
    const [open, setOpen] = useState(false);
    const close = () => setOpen(false);
    return (
      <div style={page}>
        <Button size="sm" variant="outlined" onClick={() => setOpen(true)}>
          Open activity
        </Button>
        <PageText />
        <Tearsheet
          open={open}
          title="Activity"
          description="Everything that changed in this project."
          influencer={<Sections />}
          onClose={close}
          actions={[{ label: 'Close', onClick: close }]}>
          <div style={{ display: 'grid', gap: 16 }}>
            {ENTRIES.map((e) => (
              <p key={e} style={text}>
                {e}
              </p>
            ))}
          </div>
        </Tearsheet>
      </div>
    );
  },
};
