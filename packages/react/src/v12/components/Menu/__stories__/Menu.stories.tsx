/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Button } from '@carbon-labs/react-button';
import React, { useEffect, useRef, useState } from 'react';
import { RadioButton, RadioButtonGroup } from '@carbon-labs/react-radio-button';
import { Checkbox } from '@carbon-labs/react-checkbox';
import '@carbon-labs/react-selection-kit/scss/selection-kit.scss';
import {
  animateLayout,
  durationStepForDistance,
  easingCss,
  motionTokens,
  useMenuTrigger,
  usePrefersReducedMotion,
} from '@carbon-labs/v12-motion';
import {
  Copy,
  Cut,
  Download,
  Edit,
  Export,
  Paste,
  Settings,
  Share,
  TrashCan,
} from '@carbon-labs/react-motion-icons';
import {
  Menu,
  MenuButton,
  MenuItem,
  MenuItemDivider,
  MenuItemGroup,
  MenuItemRadioGroup,
  MenuItemSelectable,
  OverflowMenu,
} from '../index';
import type { MenuAlignment, MenuProps } from '../index';
import mdx from './Menu.mdx';

const ALIGNMENTS: MenuAlignment[] = [
  'top',
  'top-start',
  'top-end',
  'bottom',
  'bottom-start',
  'bottom-end',
];

export default {
  title: 'V12/Menu',
  component: Menu,
  subcomponents: {
    MenuItem,
    MenuItemSelectable,
    MenuItemRadioGroup,
    MenuItemGroup,
    MenuItemDivider,
    MenuButton,
    OverflowMenu,
  },
  tags: ['alpha'],
  parameters: {
    docs: {
      page: mdx,
    },
    v12: {
      motion: [
        'open',
        'content',
        'fade',
        'close',
        'highlight',
        'danger',
        'press',
        'submenu',
        'chevron',
        'tooltip',
        'hover',
        'press-and-release',
        'focus',
      ],
      reduced: {
        open: 'at-once',
        content: 'at-once',
        fade: 'at-once',
        close: 'at-once',
        highlight: 'shorter-clock',
        submenu: 'at-once',
        chevron: 'at-once',
        tooltip: 'at-once',
        hover: 'at-once',
        'press-and-release': 'at-once',
      },
      states: ['closed', 'open', 'loading', 'disabled'],
    },
  },
  argTypes: {
    variant: {
      control: 'inline-radio',
      options: ['inverse', 'tonal', 'outlined', 'hero'],
    },
    size: { control: 'inline-radio', options: ['xs', 'sm', 'md', 'lg'] },
    corners: {
      control: 'inline-radio',
      options: ['rounded', 'full', 'square'],
    },
    menuAlignment: { control: 'select', options: ALIGNMENTS },
    initialFocus: {
      control: 'inline-radio',
      options: ['first', 'last', 'menu'],
    },
    outlinedFill: { control: 'inline-radio', options: ['subtle', 'raised'] },
    timeScale: { control: { type: 'range', min: 0.1, max: 4, step: 0.1 } },
    open: { control: false },
    anchor: { control: false },
    target: { control: false },
    origin: { control: false },
    x: { control: false },
    y: { control: false },
    motion: { control: false },
    mode: { control: false },
    children: { control: false },
  },
};

/** Room below and beside the triggers, so menus and submenus are never clipped. */
const stage = {
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'flex-start',
  gap: 24,
  flexWrap: 'wrap' as const,
  padding: '32px 240px 320px',
};

/** A Menu on a plain trigger. Press it, or focus it and press Enter, Space or ↓. */
export const Default = {
  args: {
    label: 'Edit',
    variant: 'inverse',
    corners: 'rounded',
    menuAlignment: 'bottom-start',
    outline: true,
    shadow: false,
    exitFade: true,
    timeScale: 1,
  },
  render: function DefaultStory(args: MenuProps) {
    const { open, setOpen, button, setButton, origin, initialFocus, handlers } =
      useMenuTrigger({ openFrom: 'pointer', timeScale: args.timeScale });
    return (
      <div style={stage}>
        <Button
          ref={setButton}
          size="sm"
          variant="outlined"
          aria-haspopup="menu"
          aria-expanded={open}
          {...handlers}>
          Edit
        </Button>
        <Menu
          {...args}
          open={open}
          onClose={() => setOpen(false)}
          anchor={button}
          origin={origin}
          initialFocus={initialFocus}>
          <MenuItem label="Cut" shortcut="⌘X" renderIcon={Cut} />
          <MenuItem label="Copy" shortcut="⌘C" renderIcon={Copy} />
          <MenuItem label="Paste" shortcut="⌘V" renderIcon={Paste} />
          <MenuItemDivider />
          <MenuItem label="Rename" renderIcon={Edit} />
          <MenuItem label="Download" renderIcon={Download} />
        </Menu>
      </div>
    );
  },
};

/** MenuButton: a labeled button that only opens a menu. Its chevron turns while the menu shows. At the menu's default size (md) and 8px corners, as the other examples. */
export const WithMenuButton = {
  render: () => (
    <div style={stage}>
      <MenuButton label="Actions" size="md" corners="rounded">
        <MenuItem label="Duplicate" />
        <MenuItem label="Move to folder" />
        <MenuItem label="Archive" />
      </MenuButton>
      <MenuButton
        label="Secondary"
        kind="secondary"
        size="md"
        corners="rounded">
        <MenuItem label="Duplicate" />
        <MenuItem label="Move to folder" />
        <MenuItem label="Archive" />
      </MenuButton>
      <MenuButton
        label="Outlined"
        variant="outlined"
        menuVariant="outlined"
        size="md"
        corners="rounded">
        <MenuItem label="Duplicate" />
        <MenuItem label="Move to folder" />
        <MenuItem label="Archive" />
      </MenuButton>
      <MenuButton
        label="Tonal"
        variant="tonal"
        menuVariant="tonal"
        size="md"
        corners="rounded">
        <MenuItem label="Duplicate" />
        <MenuItem label="Move to folder" />
        <MenuItem label="Archive" />
      </MenuButton>
      <MenuButton label="Ghost" frame="ghost" size="md" corners="rounded">
        <MenuItem label="Duplicate" />
        <MenuItem label="Move to folder" />
        <MenuItem label="Archive" />
      </MenuButton>
    </div>
  ),
};

/** OverflowMenu: an icon button that opens a menu. Its label is its tooltip. `flipped` aligns the menu's end with the trigger's. */
export const WithOverflowMenu = {
  render: () => (
    <div style={stage}>
      <OverflowMenu label="Row options">
        <MenuItem label="Open" />
        <MenuItem label="Rename" />
        <MenuItem label="Share" />
      </OverflowMenu>
      <OverflowMenu label="Row options, flipped" flipped>
        <MenuItem label="Open" />
        <MenuItem label="Rename" />
        <MenuItem label="Share" />
      </OverflowMenu>
      <OverflowMenu label="Settings" renderIcon={Settings} size="lg">
        <MenuItem label="Preferences" />
        <MenuItem label="Keyboard shortcuts" />
      </OverflowMenu>
    </div>
  ),
};

/** Corners: 8px by default, whatever the trigger's shape. `corners="full"` (or `KitDefaults corners="full"`) asks for the pill. */
export const Corners = {
  render: () => (
    <div style={stage}>
      <MenuButton label="Rounded (default)">
        <MenuItem label="Duplicate" />
        <MenuItem label="Move to folder" />
        <MenuItem label="Archive" />
      </MenuButton>
      <MenuButton label="Pill" corners="full">
        <MenuItem label="Duplicate" />
        <MenuItem label="Move to folder" />
        <MenuItem label="Archive" />
      </MenuButton>
      <MenuButton label="Square" corners="square">
        <MenuItem label="Duplicate" />
        <MenuItem label="Move to folder" />
        <MenuItem label="Archive" />
      </MenuButton>
    </div>
  ),
};

/** A MenuItem with MenuItems inside opens a submenu, one level deep: on hover, →, or Enter. ← and Escape go back. */
export const Submenu = {
  render: () => (
    <div style={stage}>
      <MenuButton label="File">
        <MenuItem label="New" shortcut="⌘N" />
        <MenuItem label="Open" shortcut="⌘O" />
        <MenuItem label="Export as" renderIcon={Export}>
          <MenuItem label="PDF" />
          <MenuItem label="CSV" />
          <MenuItem label="PNG" />
        </MenuItem>
        <MenuItem label="Share with" renderIcon={Share}>
          <MenuItem label="Team" />
          <MenuItem label="Organization" />
          <MenuItem label="Anyone with the link" />
        </MenuItem>
        <MenuItemDivider />
        <MenuItem label="Close" shortcut="⌘W" />
      </MenuButton>
    </div>
  ),
};

const ZOOMS = ['50%', '100%', '200%'];
const SORTS = ['Name', 'Date modified', 'Size'];

/** Checkbox rows and radio groups. The zoom rows take the keys 1 to 3 while the menu is open. */
export const Selectable = {
  render: function SelectableStory() {
    const [grid, setGrid] = useState(true);
    const [zoom, setZoom] = useState('100%');
    return (
      <div style={{ ...stage, flexDirection: 'column', alignItems: 'center' }}>
        <MenuButton label="View" kind="secondary">
          <MenuItemSelectable
            label="Show grid"
            selected={grid}
            onChange={setGrid}
          />
          <MenuItemSelectable label="Show rulers" defaultSelected={false} />
          <MenuItemDivider />
          <MenuItemRadioGroup
            label="Zoom"
            items={ZOOMS}
            selectedItem={zoom}
            onChange={setZoom}
            shortcuts
          />
          <MenuItemDivider />
          <MenuItemRadioGroup
            label="Sort by"
            items={SORTS}
            defaultSelectedItem="Name"
            mark="radio"
          />
        </MenuButton>
        <p style={{ margin: 0 }}>
          Grid {grid ? 'on' : 'off'}, zoom {zoom}
        </p>
      </div>
    );
  },
};

/** Groups with headings, dividers, and disabled rows. A disabled row with a reason stays reachable by keyboard and shows it in a tooltip. */
export const GroupsAndDividers = {
  render: () => (
    <div style={stage}>
      <OverflowMenu label="Document options">
        <MenuItemGroup label="Edit">
          <MenuItem label="Rename" renderIcon={Edit} />
          <MenuItem label="Duplicate" renderIcon={Copy} />
        </MenuItemGroup>
        <MenuItemDivider />
        <MenuItemGroup label="Share">
          <MenuItem label="Copy link" />
          <MenuItem
            label="Publish"
            disabled
            disabledReason="Only owners can publish"
          />
          <MenuItem label="Print" disabled />
        </MenuItemGroup>
      </OverflowMenu>
    </div>
  ),
};

/** A danger row: danger text, and the highlight takes the danger color. */
export const Danger = {
  render: () => (
    <div style={stage}>
      <OverflowMenu label="File options">
        <MenuItem label="Rename" renderIcon={Edit} />
        <MenuItem label="Download" renderIcon={Download} />
        <MenuItemDivider />
        <MenuItem
          label="Delete"
          kind="danger"
          dangerDescription="Deletes the file"
          renderIcon={TrashCan}
        />
      </OverflowMenu>
    </div>
  ),
};

/** A menu at a point: right-click the area, or focus it and press Shift+F10. A press anywhere else closes it. */
export const ContextMenu = {
  render: function ContextMenuStory() {
    const [open, setOpen] = useState(false);
    const [at, setAt] = useState({ x: 0, y: 0 });
    const [focus, setFocus] = useState<'first' | 'menu'>('menu');
    const show = (x: number, y: number, from: 'first' | 'menu') => {
      setAt({ x, y });
      setFocus(from);
      setOpen(true);
    };
    return (
      <div style={{ padding: '32px 32px 240px' }}>
        <button
          type="button"
          style={{
            display: 'grid',
            placeItems: 'center',
            inlineSize: '100%',
            blockSize: 240,
            border: '1px dashed currentColor',
            borderRadius: 8,
            background: 'none',
            color: 'inherit',
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            show(e.clientX, e.clientY, 'menu');
          }}
          onKeyDown={(e) => {
            if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
              e.preventDefault();
              const r = e.currentTarget.getBoundingClientRect();
              show(r.left + r.width / 2, r.top + r.height / 2, 'first');
            }
          }}>
          Right-click here
        </button>
        <Menu
          label="Canvas actions"
          open={open}
          x={at.x}
          y={at.y}
          initialFocus={focus}
          onClose={() => setOpen(false)}>
          <MenuItem label="Cut" shortcut="⌘X" />
          <MenuItem label="Copy" shortcut="⌘C" />
          <MenuItem label="Paste" shortcut="⌘V" />
          <MenuItemDivider />
          <MenuItem label="Select all" shortcut="⌘A" />
        </Menu>
      </div>
    );
  },
};

const VARIANTS = ['inverse', 'tonal', 'outlined', 'hero'] as const;

/** The four highlight looks, drawn in place with `inline`. Hover the rows, or tab in and use the arrows. */
export const Variants = {
  render: () => (
    <div style={{ display: 'flex', gap: 32, flexWrap: 'wrap', padding: 32 }}>
      {VARIANTS.map((variant) => (
        <Menu key={variant} label={variant} variant={variant} inline>
          <MenuItem label="Cut" shortcut="⌘X" />
          <MenuItem label="Copy" shortcut="⌘C" />
          <MenuItem label="Paste" shortcut="⌘V" />
          <MenuItemDivider />
          <MenuItem label="Delete" kind="danger" />
        </Menu>
      ))}
    </div>
  ),
};

/** Placeholder rows while the items load. */
export const Loading = {
  render: function LoadingStory() {
    const [loading, setLoading] = useState(true);
    const rows = ['Production', 'Staging', 'Development'];
    return (
      <div style={{ ...stage, flexDirection: 'column', alignItems: 'center' }}>
        <Checkbox
          id="menu-loading"
          labelText="Loading"
          checked={loading}
          onChange={(_e, { checked }) => setLoading(checked)}
        />
        <MenuButton
          label="Environment"
          loading={loading}
          skeletonCount={rows.length}
          skeletonLabels={rows}>
          {loading ? null : rows.map((r) => <MenuItem key={r} label={r} />)}
        </MenuButton>
      </div>
    );
  },
};

/** How the moving example moves its trigger. */
type Move = 'all' | 'jump' | 'transition' | 'script';

const MOVES: Move[] = ['all', 'jump', 'transition', 'script'];

/** How far it moves, px; the clock follows the distance. */
const TRAVEL = 160;

/**
 * Moves what it holds every 1.6s: `jump` re-renders it elsewhere,
 * `transition` eases its margin (CSS), `script` grows the space before it
 * with the seam's `animateLayout`, nothing else changing. `all` takes turns.
 */
function MovingRow({
  id,
  children,
}: {
  id: string;
  children: React.ReactNode;
}) {
  const reduced = usePrefersReducedMotion();
  const space = useRef<HTMLSpanElement>(null);
  const [move, setMove] = useState<Move>('all');
  const [still, setStill] = useState(false);
  const [far, setFar] = useState(false);
  const [eased, setEased] = useState(false);
  const turn = useRef(0);
  const ms = motionTokens.duration[durationStepForDistance(TRAVEL)];
  const ease = easingCss('standard-productive');
  useEffect(() => {
    if (still) return;
    const timer = window.setInterval(() => {
      const kinds: Move[] =
        move === 'all' ? ['jump', 'transition', 'script'] : [move];
      const kind = kinds[turn.current++ % kinds.length];
      const el = space.current;
      if (kind === 'script' && el) {
        const from = el.offsetWidth;
        const to = from ? 0 : TRAVEL;
        const { animation } = animateLayout(
          el,
          el,
          [{ inlineSize: `${from}px` }, { inlineSize: `${to}px` }],
          { ms, easing: ease, reason: 'moving-example' }
        );
        void animation.finished.then(
          () => (el.style.inlineSize = `${to}px`),
          () => {}
        );
        return;
      }
      setEased(kind === 'transition' && !reduced);
      setFar((f) => !f);
    }, 1600);
    return () => window.clearInterval(timer);
  }, [move, still, reduced, ms, ease]);
  return (
    <div style={{ display: 'grid', gap: 24 }}>
      <RadioButtonGroup
        name={`${id}-move`}
        legendText="Move"
        orientation="horizontal"
        valueSelected={move}
        onChange={(v) => setMove(v as Move)}>
        {MOVES.map((m) => (
          <RadioButton key={m} value={m} id={`${id}-move-${m}`} labelText={m} />
        ))}
      </RadioButtonGroup>
      <Checkbox
        id={`${id}-still`}
        labelText="Hold still"
        checked={still}
        onChange={(_e, { checked }) => setStill(checked)}
      />
      <div style={{ display: 'flex', alignItems: 'flex-start' }}>
        <span
          ref={space}
          aria-hidden="true"
          style={{ flex: 'none', inlineSize: 0 }}
        />
        <div
          style={{
            marginInlineStart: far ? TRAVEL : 0,
            transition: eased ? `margin-inline-start ${ms}ms ${ease}` : 'none',
          }}>
          {children}
        </div>
      </div>
    </div>
  );
}

/** The menu stays on its trigger while the trigger moves: open it, and pick a kind of move. */
export const MovingTrigger = {
  render: () => (
    <div style={{ ...stage, justifyContent: 'flex-start' }}>
      <MovingRow id="menu-moving">
        <MenuButton label="Actions">
          <MenuItem label="Duplicate" />
          <MenuItem label="Move to folder" />
          <MenuItem label="Archive" />
        </MenuButton>
      </MovingRow>
    </div>
  ),
};
