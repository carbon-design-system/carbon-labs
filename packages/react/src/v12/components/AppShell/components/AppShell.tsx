/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import {
  cloneElement,
  Component,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  durationStepForDistance,
  motionTokens,
  stepDown,
  type DurationToken,
  easingCss,
  TooltipMotionContext,
  useMotionLevelAt,
  type MotionLevel,
} from '@carbon-labs/v12-motion';
import { MODAL_CHROME_ATTR } from '@carbon-labs/react-modal';
import { SidePanelOpenToggle } from '@carbon-labs/react-motion-icons';
import { KitDefaults } from '@carbon-labs/react-kit-defaults';
import { IconButton } from '@carbon-labs/react-tooltip';
import { Scroller, WindowScroller } from '@carbon-labs/react-scroller';
import { JumpTo } from '@carbon-labs/react-jump-to';
import { type SidePanelProps } from '@carbon-labs/react-side-panel';
import { useLatest } from '@carbon-labs/react-selection-kit';
import { useStableCallback } from '@carbon-labs/react-util';
import { useReducedGetter } from '@carbon-labs/react-util';
import {
  APP_HEADER_HEIGHT,
  APP_SHELL_LAYOUT,
  AppShellActionsSlotContext,
  AppShellContext,
  AppShellFoldHeldContext,
  AppShellFoldToggleContext,
  AppShellFootSlotContext,
  AppShellHeaderSlotContext,
  AppShellMenuButtonContext,
  AppShellWorkspaceContext,
  type AppShellFoldPlacement,
  type AppShellFrame,
  type AppShellHeaderPlacement,
  type AppShellLayout,
  type AppShellNavMode,
  type AppShellOpenNavOptions,
  type AppShellScope,
  type AppShellState,
} from './context';
import { NavOverlay } from './NavOverlay';
import { createHeldPush, type HeldPush } from './heldPush';
import { createPlaceKeeper, type PlaceKeeper } from './keepPlace';
import { useTheme } from '@carbon/react';
import {
  inverseTheme,
  KIT_THEME,
  themeOf,
  themeZoneAt,
  ThemeZone,
  zoneClass,
  type CarbonThemeName,
  type KitTheme,
  type ZoneTheme,
} from '@carbon-labs/react-theme-zone';
import { onThemeChange } from '@carbon-labs/react-util';
import { useSizeClass, type SizeClass } from './useSizeClass';
import './app-shell.scss';

/* ============================================================================
 * AppShell — the frame a recipe sits in
 * ============================================================================
 *
 * Slots: `header` (the kit's Header), `nav` (a SideNav, as a render
 * function), `children` (main) and an optional `panel` (a SidePanel). It
 * reads its own size class (useSizeClass) and sets the nav's and the panel's
 * modes from it (APP_SHELL_LAYOUT):
 *
 *   compact   the nav an overlay (NavOverlay): a SidePanel at the start,
 *             under the header, over the page with its dim, opened from the
 *             header's menu button, which is its Close while it's open
 *             (Carbon's UI shell); Escape, a press outside or a link
 *             followed in it close it too; focus goes in, Tab goes round
 *             the menu button and the nav, and focus comes back to the
 *             menu button. The header's actions that don't fit move into
 *             the overlay's top. The panel a full-width sheet with its
 *             overlay
 *   medium    the nav a rail (`collapsed` to the nav's render function); the
 *             panel over the page
 *   expanded,
 *   large     the nav a panel; the panel pushed beside main (SidePanel's
 *             `slideIn`: main makes room on the panel's clock)
 *
 * A pushing panel has two ways to do it (`panelPush`): `reveal` (default),
 * SidePanel's push; `held`, the panel plays its own opening and the page,
 * laid out once, holds still while its edge moves with it (heldPush.ts).
 * Either way the row the person pressed stays in view as the page restacks at
 * its new width, open and closed (keepPlace.ts).
 *
 * A class edge crossed while the panel is open re-places it at once, the
 * same panel (no second entrance); its overlay is the opening's.
 *
 * The motion is the parts' own: the rail's fold and soft edge are the
 * SideNav's, the overlay's and the panel's entrance, push and overlay the
 * SidePanel's. Reduced motion is theirs too.
 *
 *   page       (default) the header fixed at the top, the nav sticky under
 *              it, main scrolling with the page under the kit's
 *              WindowScroller, inset under the header
 *   container  the shell fills its container (a lab's frame, a pane): main
 *              scrolls in the kit's Scroller, the nav and the panel are
 *              placed in the shell
 *
 * The workspace layout, each its own axis:
 *
 *   frame            flush (default): main is a column on the page. inset:
 *                    main is the workspace, its own rounded surface (16, the
 *                    outermost on the page) standing in from the page, 8px
 *                    from the nav's column and 16 from the other edges, the
 *                    quiet fill with no hairline; what's in it takes a framed
 *                    surface's defaults (ghost, rounded containers). By size class
 *                    (APP_SHELL_LAYOUT `main`): flush and square at compact
 *   chromeTheme      dark (default), light, page or inverse: the chrome's
 *                    theme (the header, the nav column, the page round an
 *                    inset workspace), dark on every theme as Carbon's UI
 *                    shell. In the page's theme
 *                    (`page`), in v12 light and dark, the chrome is the quiet
 *                    step off the page's ground and the workspace is the
 *                    ground (app-shell.scss)
 *   mainTheme        page (default), light, dark or inverse (the opposite
 *                    of the page's): the workspace's theme, and the panel's.
 *                    Page is the theme round the shell, not the chrome's
 *   headerPlacement  bar (default): across the top. nav: the header is the
 *                    nav column's top row, ghost, its actions pinned to the
 *                    column's foot, and main runs from the top. By size class
 *                    (APP_SHELL_LAYOUT `header`): a bar at compact (the menu
 *                    button needs it); on the rail, the logo alone
 *   the panel        on an inset shell, an inset SidePanel (its own `frame`
 *                    wins): a second surface beside the workspace, the
 *                    workspace's gutter (16) and corners (16), pushing it; a
 *                    flush one attached to the shell's edge, square. At the
 *                    start, after the nav's column, the page a gutter from
 *                    it; xl and 2xl of the workspace's row, pushing capped so
 *                    the page keeps 20rem
 * ========================================================================== */

/** The theme round the shell (the page's), read before the first paint and on every theme change; null is no zone, the light side. Before it is read, Carbon's context names the side, in the pair the page is in. */
function useThemeRound(ref: RefObject<HTMLElement | null>) {
  const context = useTheme().theme as string | undefined;
  const [read, setRead] = useState<CarbonThemeName | null | undefined>();
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setRead(themeZoneAt(el.parentElement));
    measure();
    return onThemeChange(el, measure);
  }, [ref]);
  if (read !== undefined) return read;
  const page =
    typeof document === 'undefined'
      ? null
      : themeZoneAt(document.documentElement);
  // Carbon's context knows only its own names: white and g100 here.
  return context === 'white' || context === 'g100'
    ? themeOf(KIT_THEME[context], page)
    : page;
}

/**
 * The workspace's theme in a chrome of its own: `page` and `inverse` are the page's, not the chrome's. The
 * chrome's own theme is `page`: the workspace adds no zone and keeps its quiet fill.
 */
function workspaceTheme(
  mainTheme: ZoneTheme,
  chromeTheme: ZoneTheme,
  round: CarbonThemeName | null
): ZoneTheme {
  if (chromeTheme === 'page') return mainTheme;
  const kit = (theme: CarbonThemeName | null): KitTheme =>
    theme ? KIT_THEME[theme] : 'light';
  const chrome =
    chromeTheme === 'inverse' ? kit(inverseTheme(round)) : chromeTheme;
  const want =
    mainTheme === 'page'
      ? kit(round)
      : mainTheme === 'inverse'
        ? kit(inverseTheme(round))
        : mainTheme;
  return want === chrome ? 'page' : want;
}

/** Main's surface and theme zone (inset, themed, or a plain box): the same elements in every theme, so main keeps its state. */
function Workspace({
  frame,
  theme,
  children,
}: {
  frame: AppShellFrame;
  theme: ZoneTheme;
  children: ReactNode;
}) {
  const inset = frame === 'inset';
  // A framed surface: what's in it is ghost and its containers rounded, unless given their own.
  const inner = (
    <AppShellWorkspaceContext.Provider value={inset}>
      <KitDefaults
        frame={inset ? 'ghost' : undefined}
        containerCorners={inset ? 'rounded' : undefined}>
        {children}
      </KitDefaults>
    </AppShellWorkspaceContext.Provider>
  );
  // The window a pushing SidePanel clips so the workspace's edge follows the panel's (`data-side-panel-window`).
  // Always a zone, `page` included: a theme that comes and goes with the page's keeps main mounted.
  return (
    <ThemeZone
      theme={theme}
      className="cds-app-shell__workspace"
      data-frame={frame}
      data-side-panel-window="">
      {inner}
    </ThemeZone>
  );
}

const bezier = (name: keyof typeof motionTokens.easing) => easingCss(name);

/** A page workspace's gutter and corner radius, px (app-shell.scss: `$spacing-05`, `corners.$over`). */
const WORKSPACE_GUTTER_PX = 16;
const WORKSPACE_RADIUS_PX = 16;

/** The page's scroller: under the bar; on an inset workspace, inside it, a corner's radius short of each end. */
function pageScrollerInsets(bar: boolean, inset: boolean) {
  const top = bar ? APP_HEADER_HEIGHT : 0;
  if (!inset) return { top };
  const end = WORKSPACE_GUTTER_PX + WORKSPACE_RADIUS_PX;
  return {
    top: bar ? `calc(${APP_HEADER_HEIGHT} + ${end}px)` : end,
    bottom: end,
    right: WORKSPACE_GUTTER_PX,
  };
}

/** Back to top on a page's inset workspace (JumpTo's Top, the window's): two views down, centered on it, in its theme. */
function WorkspaceTop({
  mainColId,
  bar,
  mainTheme,
  timeScale,
}: {
  mainColId: string;
  bar: boolean;
  mainTheme: ZoneTheme;
  timeScale: number;
}) {
  const [theme, setTheme] = useState<CarbonThemeName | null>(null);
  const [views, setViews] = useState(0);
  // This shell's pill, found by its own class once its host is there.
  const mark = `cds-app-shell__top-${useId().replace(/[^\w-]/g, '')}`;
  useLayoutEffect(() => {
    const col = document.getElementById(mainColId);
    if (!col) return;
    const ws = col.querySelector(':scope > .cds-app-shell__workspace');
    const root = document.documentElement;
    const host = () =>
      document.querySelector<HTMLElement>(`.${mark}`)?.parentElement ?? null;
    // On the pill's host, not the root: a custom property changed on the root
    // restyles the whole document, every frame the column moves. The root has
    // it only until the host is there.
    const place = () => {
      const r = col.getBoundingClientRect();
      const on = host();
      if (on && root.style.getPropertyValue('--cds-app-shell-workspace-mid')) {
        root.style.removeProperty('--cds-app-shell-workspace-mid');
      }
      (on ?? root).style.setProperty(
        '--cds-app-shell-workspace-mid',
        `${r.left + r.width / 2}px`
      );
    };
    const measure = () => {
      place();
      setTheme(themeZoneAt(ws));
      setViews(window.innerHeight * 2);
    };
    measure();
    const ro = new ResizeObserver(place);
    ro.observe(col);
    window.addEventListener('resize', measure);
    // A theme changed round it (the page's): its zone's theme again.
    const offTheme = ws
      ? onThemeChange(ws, () => setTheme(themeZoneAt(ws)))
      : () => {};
    return () => {
      offTheme();
      ro.disconnect();
      window.removeEventListener('resize', measure);
      root.style.removeProperty('--cds-app-shell-workspace-mid');
      host()?.style.removeProperty('--cds-app-shell-workspace-mid');
    };
  }, [mainColId, mainTheme, mark]);
  if (typeof document === 'undefined' || !views) return null;
  return (
    <JumpTo
      container={document.scrollingElement as HTMLElement}
      preset="top"
      threshold={views}
      timeScale={timeScale}
      className={[
        'cds-app-shell__top',
        mark,
        bar && 'cds-app-shell__top--under-bar',
        zoneClass(theme),
      ]
        .filter(Boolean)
        .join(' ')}
    />
  );
}

/** The strip a hidden nav leaves (`foldTo="hide"`): the toggle (48) and its equal insets (5 a side, the toggle
 *  on the rows' icon line at md), up to the workspace (app-shell.scss, the strip). */
const NAV_STRIP_PX = 58;

/** The fold's progress on the column, 0 open to 1 folded, on the fold's own clock (app-shell.scss registers it). */
const FOLD_VAR = '--cds-nav-fold';

/** A data attribute set to `value`, or removed for null; untouched when it already is. */
function setData(el: HTMLElement, key: string, value: string | null) {
  if ((el.dataset[key] ?? null) === value) {
    return;
  }
  if (value == null) {
    delete el.dataset[key];
  } else {
    el.dataset[key] = value;
  }
}

/** The column's content held at the width it has open, so the moving edge passes over it (app-shell.scss, "Folding"). */
function holdContent(col: HTMLElement, width: number) {
  col.style.setProperty('--cds-fold-hold', `${width}px`);
  col.setAttribute('data-folding', '');
}
function releaseContent(col: HTMLElement) {
  col.style.removeProperty('--cds-fold-hold');
  col.removeAttribute('data-folding');
}

/** The column's clock: the step for its width's travel; shrinking, one step faster. */
function foldClock(px: number, phase: 'in' | 'out') {
  const step = durationStepForDistance(px) as DurationToken;
  const name = phase === 'in' ? step : (stepDown(step) as DurationToken);
  return motionTokens.duration[name];
}

/** The panel's surface as the shell placed it: in its zone, in the body. */
const panelOf = (root: HTMLElement) =>
  root.querySelector<HTMLElement>(
    ':scope > .cds-app-shell__body > .cds-app-shell__panel-zone > .cds-app-shell__panel'
  );

interface PanelRoomProps {
  root: RefObject<HTMLDivElement | null>;
  mainColId: string;
  contained: boolean;
  open: boolean;
  /** The class's panel makes room beside main. */
  push: boolean;
  /** It does so held. */
  held: boolean;
  panel: Partial<SidePanelProps>;
  frame: NonNullable<SidePanelProps['frame']>;
  /** The motion level at an element, read as each move starts. */
  levelAt: (el: Element) => MotionLevel;
  timeScale: number;
}

/**
 * What the page does as its room for the panel changes: the person's place
 * kept (keepPlace.ts) and, held, the room itself (heldPush.ts). A class for
 * `getSnapshotBeforeUpdate`, the one read before the commit changes the page;
 * it renders nothing, after the shell, so the shell's refs are set and the
 * panel's own effects have run when it updates.
 */
class PanelRoom extends Component<PanelRoomProps> {
  private keeper: PlaceKeeper = createPlaceKeeper(() => {
    const col = this.col();
    const main = col?.querySelector<HTMLElement>('.cds-app-shell__main');
    if (!col || !main) return null;
    const own = this.props.contained
      ? col.querySelector<HTMLElement>('.cds-app-shell__main-viewport')
      : null;
    return {
      main,
      scroller: own ?? (document.documentElement as HTMLElement),
    };
  });
  private room: HeldPush = createHeldPush();
  private sizes: ResizeObserver | null = null;
  private frame = 0;
  private off: (() => void) | null = null;
  /** The side a class edge's room is on: the shell wrote it, not SidePanel's push. */
  private given: 'marginInlineStart' | 'marginInlineEnd' | null = null;

  componentDidMount() {
    const root = this.props.root.current;
    if (!root) return;
    const note = (e: Event) => this.keeper.note(e.target);
    // SidePanel's push: its room is about to change, and then is laid out.
    const pushing = (e: Event) => {
      if (e.target !== this.col()) return;
      this.keeper.check();
      (e as CustomEvent<{ after?: () => void }>).detail.after = () =>
        this.keeper.keep(this.moving);
    };
    root.addEventListener('click', note, true);
    root.addEventListener('focusin', note, true);
    root.addEventListener('cds-side-panel-room', pushing);
    this.off = () => {
      root.removeEventListener('click', note, true);
      root.removeEventListener('focusin', note, true);
      root.removeEventListener('cds-side-panel-room', pushing);
    };
    if (this.props.open && this.props.held) this.hold(true);
    this.watch();
  }

  getSnapshotBeforeUpdate(was: PanelRoomProps) {
    if (
      (was.open !== this.props.open && (was.push || this.props.push)) ||
      this.resized(was)
    ) {
      this.keeper.record();
    }
    return null;
  }

  componentDidUpdate(was: PanelRoomProps) {
    const { open, push, held } = this.props;
    // A class edge's room goes as its panel closes or is taken away. A closing
    // push has cleared it by now (the panel's effects ran first); there is
    // none where the panel floats, no longer pushes or renders nothing.
    const col = this.col();
    if (!open && this.given && col) {
      col.style[this.given] = '';
      this.given = null;
    }
    if (was.open !== open && (push || was.push)) {
      this.keeper.check();
      // Closed as the class left the held push: the room goes with it.
      if (held) this.hold(true);
      else if (was.held) this.room.clear();
      this.keeper.keep(this.moving);
    } else if (this.resized(was)) {
      // Now, and two frames on, where the new width first moves (its first
      // frame is its start): the observer hears of that frame once it's drawn.
      this.refit();
      this.frame = requestAnimationFrame(this.follow);
    }
    if (was.open !== open || was.held !== held) this.watch();
  }

  componentWillUnmount() {
    this.off?.();
    this.unwatch();
    this.keeper.release();
    this.room.clear();
  }

  private col() {
    return document.getElementById(this.props.mainColId);
  }

  private moving = () =>
    this.room.moving() ||
    !!this.col()
      ?.querySelector<HTMLElement>(':scope > [data-side-panel-window]')
      ?.getAnimations?.()
      .some((a) => a.playState === 'running');

  /** A new `size` on an open, landed held panel. */
  private resized(was: PanelRoomProps) {
    const { open, held, panel } = this.props;
    return (
      was.open &&
      open &&
      was.held &&
      held &&
      was.panel.size !== panel.size &&
      !this.room.moving()
    );
  }

  /** Held: the room as the panel and the column are now, the person's place kept across it. */
  private refit = () => {
    if (this.room.moving()) return;
    this.keeper.check();
    this.hold(false);
    this.keeper.keep(this.moving);
  };

  /** Refits in the next frame, whose animations are sampled before its callbacks run. */
  private follow = () => {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(this.refit);
  };

  /** Held: the room for the panel as it is now. */
  hold(animate: boolean) {
    const col = this.col();
    const root = this.props.root.current;
    if (!col || !root) return;
    const { open, panel, frame, levelAt, timeScale } = this.props;
    this.room.set(
      { col, panel: panelOf(root) },
      {
        open,
        props: panel,
        frame,
        // At the shell: a wrapper's `data-motion-level` lowers it.
        level: levelAt(root),
        timeScale: panel.timeScale ?? timeScale,
        animate,
      }
    );
  }

  /** Lets go of the room it has: another way of placing the panel has taken over. */
  letGo() {
    this.room.clear();
    this.given = null;
  }

  /** A class edge's room for a panel already open: its width and gap, on `side`. */
  give(
    col: HTMLElement,
    side: 'marginInlineStart' | 'marginInlineEnd',
    px: number
  ) {
    col.style[side] = `${px}px`;
    this.given = side;
  }

  private unwatch() {
    cancelAnimationFrame(this.frame);
    this.sizes?.disconnect();
    this.sizes = null;
  }

  /** Held and open: the room follows the panel's size and the column's. */
  private watch() {
    this.unwatch();
    const col = this.col();
    const root = this.props.root.current;
    const surface = root && panelOf(root);
    if (
      !this.props.open ||
      !this.props.held ||
      !col ||
      !surface ||
      typeof ResizeObserver === 'undefined'
    ) {
      return;
    }
    // Never from in here: a column resized inside the observer is the
    // browser's "ResizeObserver loop" error.
    this.sizes = new ResizeObserver(this.follow);
    this.sizes.observe(surface);
    this.sizes.observe(col);
  }

  render() {
    return null;
  }
}

/** What the nav's render function is given. */
export interface AppShellNavRenderProps {
  /** The nav's mode. */
  mode: AppShellNavMode;
  /** Pass to the SideNav: it can fold to a rail (not in the overlay). */
  collapsible: boolean;
  /** Pass to the SideNav: folded to the rail. */
  collapsed: boolean;
  /** Pass to the SideNav: its toggle row asks to fold or unfold (until the size class changes). */
  onCollapsedChange: (collapsed: boolean) => void;
  /** Pass to the SideNav: `foldTo="float"`, the rail floats open on hover and its pin docks it. */
  pinnable: boolean;
  /** Closes the overlay (a link that navigates without a click, say). */
  close: () => void;
}

export interface AppShellProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  'children'
> {
  /** The kit's Header. */
  header?: ReactNode;
  /**
   * The nav: a SideNav. A function is given the mode and `collapsed` to pass
   * on, so the nav folds to a rail at medium (every top-level row needs an
   * icon for that). A node is shown as it is in every mode.
   */
  nav?: ReactNode | ((nav: AppShellNavRenderProps) => ReactNode);
  /** The overlay nav's accessible name (NavOverlay's `navLabel`). Default "Navigation". */
  navLabel?: string;
  /** Main. */
  children?: ReactNode;
  /** A SidePanel. The shell sets where it goes (`scope`, `slideIn`, `includeOverlay`); its `open` is the caller's. */
  panel?: ReactElement<SidePanelProps>;
  /** Where the shell lives: `page` (default) or `container`, as SidePanel's and NavOverlay's `scope`. */
  scope?: AppShellScope;
  /** Force a size class (a fixture); default: the shell's own width's. */
  sizeClass?: SizeClass;
  /** Called when the size class changes. */
  onSizeClassChange?: (sizeClass: SizeClass) => void;
  /** Main's element's props (an id, a label). */
  mainProps?: HTMLAttributes<HTMLElement>;
  // @carbon-proposal api: frame-prop — What a component stands on is one `frame` prop (ghost, inset, flush, floating or line), so structure is never said by a kind or a color. TBD
  /**
   * What main stands on: `flush` (default), the page; `inset`, the workspace: its own rounded surface
   * standing in from the page, the nav ghost beside it. Inset from medium up, flush at compact (`APP_SHELL_LAYOUT`).
   */
  frame?: AppShellFrame;
  /**
   * Where the header goes: `bar` (default), across the top; `nav`, the nav column's top row (ghost), its
   * actions at the column's foot. A bar again at compact.
   */
  headerPlacement?: AppShellHeaderPlacement;
  /** Main's theme, and the panel's: `light`, `dark`, `page` (default) or `inverse` (the opposite of the page's). */
  mainTheme?: ZoneTheme;
  /** The chrome's theme (the header, the nav column, the page round an inset workspace): `dark` (default), `light`,
   *  `page` or `inverse`. */
  chromeTheme?: ZoneTheme;
  /** The fold toggle: `header` (the nav column's top row), `foot` (its foot, the shell's lower start) or `nav` (the
   *  SideNav's row). Default `header` with the header in the nav, else `foot`; for a nav function, medium up.
   *  `header` with the header in the bar is the column's top row with `foldTo="hide"`, else the SideNav's. */
  foldToggle?: AppShellFoldPlacement;
  /** A class's layout changed from `APP_SHELL_LAYOUT`'s: `{ medium: { nav: 'overlay' } }` for a nav with no
   *  icons (nothing to show on a rail). */
  layout?: Partial<Record<SizeClass, Partial<AppShellLayout>>>;
  /** Folding: `rail` (default), the SideNav's icons; `overlay`, the nav opens from the menu button; `hide`, the
   *  column narrows to a strip with the toggle at its foot (`foldToggle="header"`: its top), no menu button;
   *  `float`, the rail floats open over the page on hover or focus and the pin in its head docks it (a pinnable
   *  SideNav, given `pinnable`: the nav draws its own head, so the header stays a bar and the shell draws no toggle). */
  foldTo?: 'rail' | 'overlay' | 'hide' | 'float';
  /** `foldTo="hide"`: what the strip shows at its top, given `unfold` (a search button that opens the filter). */
  navStrip?: (strip: { unfold: () => void }) => ReactNode;
  /** The fold, controlled (with `onNavCollapsedChange`). Default: the shell's own, kept until the size class changes. */
  navCollapsed?: boolean;
  /** Called when the fold toggle asks to fold or unfold. */
  onNavCollapsedChange?: (collapsed: boolean) => void;
  /** Focused when the overlay nav opens from the menu button (a selector in the nav); default its first tab stop. */
  navFocus?: string;
  /** The kit's WindowScroller for a `page` shell. Default true; false for a page that brings its own. */
  windowScroller?: boolean;
  /** Slow motion for the overlay nav and the panel (the nav's own is the SideNav's prop). Default 1. */
  timeScale?: number;
  /**
   * A pushing panel's room: `reveal` (default) or `held`.
   *
   * `reveal` is SidePanel's push, the panel revealed as the page moves. `held`, the panel plays its own
   * opening and the page, laid out once at its final width, holds still while its edge moves on the panel's
   * clock. A class whose panel is `over` or `sheet` makes no room either way.
   */
  panelPush?: 'reveal' | 'held';
}

/** The fold toggle's tooltip side right to left. */
const FOLD_ALIGN_RTL = {
  'bottom-start': 'bottom-end',
  'top-start': 'top-end',
  right: 'left',
} as const;

const cssId = (id: string) => id.replace(/[^a-zA-Z0-9_-]/g, '');

/**
 * The shell's chrome (the header and the nav column) stands beside or over a
 * workspace on another surface, where a tooltip's fill alone can sink into
 * what it lies on: its tooltips are outlined, unless a `TooltipMotion` above
 * sets the outline.
 */
function ChromeTooltips({ children }: { children: ReactNode }) {
  const ctx = useContext(TooltipMotionContext);
  const value = useMemo(
    () => (ctx.outline === undefined ? { ...ctx, outline: true } : ctx),
    [ctx]
  );
  return (
    <TooltipMotionContext.Provider value={value}>
      {children}
    </TooltipMotionContext.Provider>
  );
}

export function AppShell({
  header,
  nav,
  navLabel = 'Navigation',
  children,
  panel,
  scope = 'page',
  sizeClass: sizeClassProp,
  onSizeClassChange,
  mainProps,
  frame = 'flush',
  headerPlacement = 'bar',
  mainTheme = 'page',
  chromeTheme = 'dark',
  foldToggle: foldToggleProp,
  layout: layoutProp,
  foldTo = 'rail',
  navStrip,
  navCollapsed: navCollapsedProp,
  onNavCollapsedChange,
  navFocus,
  windowScroller = true,
  timeScale = 1,
  panelPush = 'reveal',
  className,
  style,
  ...rest
}: AppShellProps) {
  const levelAt = useMotionLevelAt();
  const roomRef = useRef<PanelRoom>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  // The overlay's actions row, while it's there: the header's overflow goes in it.
  const [actionsSlot, setActionsSlot] = useState<HTMLDivElement | null>(null);
  const measured = useSizeClass(rootRef);
  const round = useThemeRound(rootRef);
  const wsTheme = workspaceTheme(mainTheme, chromeTheme, round);
  const sizeClass = sizeClassProp ?? measured;
  const layout = { ...APP_SHELL_LAYOUT[sizeClass], ...layoutProp?.[sizeClass] };
  // The fold the toggle asks for (or the caller's), for the class's mode it belongs to.
  const [fold, setFold] = useState<{
    mode: AppShellNavMode;
    collapsed: boolean;
  } | null>(null);
  const folded =
    layout.nav === 'overlay'
      ? false
      : (navCollapsedProp ??
        (fold?.mode === layout.nav
          ? fold.collapsed
          : (foldTo === 'rail' || foldTo === 'float') &&
            layout.nav === 'rail'));
  // Folded to the overlay: the column goes, the nav is the overlay.
  const foldedAway = foldTo === 'overlay' && folded;
  // Folded away: no column and no overlay; the toggle alone brings it back.
  const hiddenAway = foldTo === 'hide' && folded;
  // What the SideNav is given: a rail's fold only (a floating rail's too).
  const railFold = foldTo === 'rail' || foldTo === 'float';
  const floats = foldTo === 'float' && layout.nav !== 'overlay';
  const collapsed = railFold && folded;
  // The nav's mode is what it is now, not only the class's: a rail when it is
  // folded to one (at expanded too), a panel when a rail is unfolded (at
  // medium), the overlay when folded away. The header and the column follow it.
  const navMode: AppShellNavMode = foldedAway
    ? 'overlay'
    : layout.nav !== 'overlay' && railFold
      ? collapsed
        ? 'rail'
        : 'panel'
      : layout.nav;
  const panelMode = layout.panel;
  // Pushing, held: the shell makes the room, not the panel.
  const heldRoom = panelMode === 'push' && panelPush === 'held';
  // An inset shell's main at this class; the header in the nav column where there is one.
  const mainFrame: AppShellFrame = frame === 'inset' ? layout.main : 'flush';
  const headerAt: AppShellHeaderPlacement =
    headerPlacement === 'nav' && nav != null && foldTo !== 'float'
      ? layout.header
      : 'bar';
  // The nav column's foot, while the header is in the column: its actions go there.
  const [footSlot, setFootSlot] = useState<HTMLDivElement | null>(null);

  const uid = cssId(useId());
  const navId = `cds-app-shell-${uid}-nav`;
  const mainColId = `cds-app-shell-${uid}-main`;

  const onSizeClass = useLatest(onSizeClassChange);
  const seen = useRef(sizeClass);
  useEffect(() => {
    if (seen.current === sizeClass) return;
    seen.current = sizeClass;
    onSizeClass.current?.(sizeClass);
  }, [sizeClass, onSizeClass]);

  // The overlay's open state for the mode it belongs to, and how it opened
  // (`openNav`'s options).
  const [open, setOpen] = useState<{
    mode: AppShellNavMode;
    open: boolean;
    how?: AppShellOpenNavOptions;
  }>({
    mode: navMode,
    open: false,
  });
  const navOpen = open.mode === navMode && navMode === 'overlay' && open.open;

  const openNav = useCallback(
    (how?: AppShellOpenNavOptions) =>
      setOpen({ mode: 'overlay', open: true, how }),
    []
  );
  const closeNav = useCallback(
    () => setOpen((o) => (o.open ? { ...o, open: false } : o)),
    []
  );
  const toggleNav = useCallback(
    // A close keeps how it opened (where focus goes back).
    () =>
      setOpen((o) =>
        o.mode === 'overlay' && o.open
          ? { ...o, open: false }
          : { mode: 'overlay', open: true }
      ),
    []
  );
  const onFold = useLatest(onNavCollapsedChange);
  const baseMode = layout.nav;
  const onCollapsedChange = useCallback(
    (c: boolean) => {
      setFold({ mode: baseMode, collapsed: c });
      onFold.current?.(c);
    },
    [baseMode, onFold]
  );

  const state = useMemo<AppShellState>(
    () => ({
      sizeClass,
      navMode,
      panelMode,
      mainFrame,
      headerPlacement: headerAt,
      scope,
      navOpen,
      openNav,
      closeNav,
      toggleNav,
      navId,
    }),
    [
      sizeClass,
      navMode,
      panelMode,
      mainFrame,
      headerAt,
      scope,
      navOpen,
      openNav,
      closeNav,
      toggleNav,
      navId,
    ]
  );

  // The fold toggle the shell draws: in the header's row (the header in the column), else at the
  // column's foot, the shell's lower start, outside the nav's own container.
  const foldAsked = foldToggleProp ?? (headerAt === 'nav' ? 'header' : 'foot');
  // Floating, the nav's own pin is the toggle.
  const foldAt: AppShellFoldPlacement =
    foldTo === 'float' ||
    (foldAsked === 'header' && headerAt !== 'nav' && foldTo !== 'hide')
      ? 'nav'
      : foldAsked;
  const foldToggle =
    foldAt !== 'nav' && typeof nav === 'function' && navMode !== 'overlay';
  const inHead = foldToggle && foldAt === 'header';
  const atFoot = foldToggle && foldAt === 'foot';
  // Folded to the overlay: the toggle stays at the shell's lower start, the column's foot's place.
  const docked = foldAt !== 'nav' && typeof nav === 'function' && foldedAway;

  // The fold tooltip's side follows the direction (its align is physical): read on each render and
  // whenever a `dir` changes, before a hover can open it.
  const [rtl, setRtl] = useState(false);
  const readRtl = useCallback(
    () =>
      setRtl(
        !!rootRef.current &&
          getComputedStyle(rootRef.current).direction === 'rtl'
      ),
    []
  );
  useLayoutEffect(readRtl);
  useEffect(() => {
    const mo = new MutationObserver(readRtl);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['dir'],
      subtree: true,
    });
    return () => mo.disconnect();
  }, [readRtl]);

  // `hide`: one motion, the column's width to the strip's and back, main following its edge (the gap held), the
  // content at its open width; the strip swaps in when it lands. A turn goes on from the width drawn. Reduced: at once.
  const reducedFold = useReducedGetter();
  const foldRun = useRef<{ anim: Animation; to: 'strip' | 'open' } | null>(
    null
  );
  const openWidth = useRef(0);
  const growing = useRef(false);
  /** The fold that landed on the strip, held at its end until the column is the strip. */
  const landed = useRef<Animation | null>(null);
  const colEl = () =>
    rootRef.current?.querySelector<HTMLElement>(
      ':scope > .cds-app-shell__body > .cds-app-shell__nav-col'
    );
  /** The column's width folded: the strip's room less main's gap beside an open column (the strip has none). */
  const stripWidth = () => {
    const mainCol = rootRef.current?.querySelector<HTMLElement>(
      ':scope > .cds-app-shell__body > .cds-app-shell__main-col'
    );
    const gap = mainCol
      ? parseFloat(getComputedStyle(mainCol).paddingInlineStart) || 0
      : 0;
    return NAV_STRIP_PX - gap;
  };
  /** The fold's progress at a width: 0 open, 1 folded. */
  const progressAt = (width: number) => {
    const travel = openWidth.current - stripWidth();
    return travel > 0
      ? Math.min(1, Math.max(0, (openWidth.current - width) / travel))
      : 1;
  };
  /** The column's width from `from` to `to` px, on the fold's clock for the distance (shrinking, a step faster).
   *  Its progress (`--cds-nav-fold`) rides the same clock, so what's in it can move with the fold. */
  const moveColumn = (col: HTMLElement, from: number, to: number) => {
    const shrinking = to < from;
    const anim = col.animate(
      [
        { inlineSize: `${from}px`, [FOLD_VAR]: progressAt(from) },
        { inlineSize: `${to}px`, [FOLD_VAR]: shrinking ? 1 : 0 },
      ],
      {
        duration:
          foldClock(Math.abs(from - to), shrinking ? 'out' : 'in') * timeScale,
        easing: bezier(shrinking ? 'exit-productive' : 'entrance-productive'),
        fill: 'forwards',
      }
    );
    foldRun.current = { anim, to: shrinking ? 'strip' : 'open' };
    return anim;
  };
  /** Opens the column from `from` px to its open width, then lets its content go. */
  const openColumn = (col: HTMLElement, from: number) => {
    holdContent(col, openWidth.current);
    const anim = moveColumn(col, from, openWidth.current);
    anim.finished.then(
      () => {
        if (foldRun.current?.anim !== anim) return;
        foldRun.current = null;
        anim.cancel();
        releaseContent(col);
      },
      () => {}
    );
  };
  /** Folds the column from `from` px to the strip, then puts the strip in its place. */
  const foldColumn = (col: HTMLElement, from: number) => {
    if (!foldRun.current) openWidth.current = col.offsetWidth;
    holdContent(col, openWidth.current);
    const anim = moveColumn(col, from, stripWidth());
    anim.finished.then(
      () => {
        if (foldRun.current?.anim !== anim || !col.isConnected) return;
        foldRun.current = null;
        landed.current = anim;
        onCollapsedChange(true);
        // A parent that keeps the nav open (`navCollapsed`): no strip comes, so the column opens back up.
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            if (
              col.isConnected &&
              !foldRun.current &&
              col.hasAttribute('data-folding')
            )
              openColumn(col, stripWidth());
          })
        );
      },
      () => {}
    );
  };
  const setFolded = useStableCallback((next: boolean) => {
    const col = colEl();
    if (foldTo !== 'hide' || reducedFold(col)) return onCollapsedChange(next);
    const run = foldRun.current;
    // A turn: from the width as drawn, toward where it's going now.
    if (run && col && col.isConnected) {
      if ((run.to === 'strip') === next) return;
      const now = col.getBoundingClientRect().width;
      run.anim.cancel();
      foldRun.current = null;
      return next ? foldColumn(col, now) : openColumn(col, now);
    }
    if (next === folded) return;
    if (!next) {
      growing.current = true;
      return onCollapsedChange(false);
    }
    if (!col) return onCollapsedChange(true);
    foldColumn(col, col.offsetWidth);
  });
  // Unmounted mid-fold: the run stops, so it never calls back.
  useEffect(
    () => () => {
      foldRun.current?.anim.cancel();
      foldRun.current = null;
    },
    []
  );
  // Painted once: from here what stands where a fold puts it travels there (the header under the fold
  // toggle), where on the first paint it is just there. On the element: no render of its own.
  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() =>
        rootRef.current?.setAttribute('data-nav-settled', '')
      );
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  const unfold = useStableCallback(() => setFolded(false));
  const refocusFold = useRef(false);
  useLayoutEffect(() => {
    if (!refocusFold.current) return;
    refocusFold.current = false;
    const toggle = rootRef.current?.querySelector<HTMLElement>(
      ':scope > .cds-app-shell__body > :is(.cds-app-shell__nav-col, .cds-app-shell__fold-dock) .cds-app-shell__fold'
    );
    if (toggle && document.activeElement !== toggle)
      toggle.focus({ preventScroll: true });
  }, [folded]);
  // What the nav in the column is, for the column's rules: its size (the
  // rail's line the fold toggle stands on) and whether it folds (one that
  // doesn't takes the column's width). Read from the nav after each commit
  // and written on the column as attributes: a `:has()` on the column would
  // restyle the whole page on every change inside the nav. Before the open
  // width is read below.
  useLayoutEffect(() => {
    const body = rootRef.current?.querySelector(
      ':scope > .cds-app-shell__body'
    );
    if (!body) {
      return;
    }
    for (const col of body.querySelectorAll<HTMLElement>(
      ':scope > .cds-app-shell__nav-col'
    )) {
      // The strip keeps its own width (the default rail's line), its nav out of view.
      const nav = col.classList.contains('cds-app-shell__nav-strip')
        ? null
        : col.querySelector('.sidenav');
      setData(
        col,
        'navSize',
        nav?.classList.contains('sidenav--sm')
          ? 'sm'
          : nav?.classList.contains('sidenav--lg')
            ? 'lg'
            : null
      );
    }
    for (const scroller of body.querySelectorAll<HTMLElement>(
      ':scope > .cds-app-shell__nav, :scope > .cds-app-shell__nav-col > .cds-app-shell__nav'
    )) {
      setData(
        scroller,
        'navFolds',
        scroller.querySelector('.sidenav[data-collapsible]') ? '' : null
      );
    }
  });
  useLayoutEffect(() => {
    const col = colEl();
    // The column is the strip, its nav kept out of view and reach: the fold that brought it lets go.
    const scroller = col?.querySelector<HTMLElement>(
      ':scope > .cds-app-shell__nav'
    );
    if (scroller) scroller.inert = hiddenAway;
    if (hiddenAway) {
      landed.current?.cancel();
      landed.current = null;
      if (col) releaseContent(col);
    }
    // Unfolded: the column is back at its open width; it grows to it from the strip, before the first paint
    // (from the strip's width as main's gap beside the column has it now).
    const grow = growing.current;
    growing.current = false;
    if (!grow || hiddenAway || !col) return;
    openWidth.current = col.offsetWidth;
    openColumn(col, stripWidth());
    // Only when the fold changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hiddenAway]);

  const navGiven =
    typeof nav === 'function'
      ? nav({
          mode: navMode,
          collapsible: railFold && navMode !== 'overlay',
          collapsed,
          onCollapsedChange,
          pinnable: floats,
          close: closeNav,
        })
      : nav;
  // Round the nav alone: a SideNav elsewhere in the shell has a fold of its own.
  const navNode =
    navGiven == null ? (
      navGiven
    ) : (
      <AppShellFoldHeldContext.Provider
        value={
          navCollapsedProp !== undefined && onNavCollapsedChange === undefined
        }>
        {navGiven}
      </AppShellFoldHeldContext.Provider>
    );

  const contained = scope === 'container';
  const modalPage =
    scope === 'page' ? { 'data-cds-modal-page': '' } : undefined;
  // The header on the page is the app's fixed chrome: a modal dims and blurs
  // it, and its page scale leaves it be (modal/backdrop.ts, "The chrome").
  const modalChrome =
    scope === 'page' ? { [MODAL_CHROME_ATTR]: '' } : undefined;

  // The panel's modality (the sheet's overlay, its trap and the page's lock)
  // is the opening's: SidePanel takes it as it opens and lets go once it has
  // left, so it's kept until then, whatever the class does meanwhile.
  const panelOpen = isValidElement<SidePanelProps>(panel) && panel.props.open;
  const [opening, setOpening] = useState({
    open: panelOpen,
    sheet: panelMode === 'sheet',
  });
  if (opening.open !== panelOpen)
    setOpening({
      open: panelOpen,
      sheet: panelOpen ? panelMode === 'sheet' : opening.sheet,
    });
  const sheetOverlay = opening.sheet;

  // The panel's frame: its own, else inset on an inset shell (SidePanel's default, flush, on a flush one).
  const panelFrame =
    isValidElement<SidePanelProps>(panel) && panel.props.frame
      ? panel.props.frame
      : mainFrame === 'inset'
        ? 'inset'
        : 'flush';
  // Over the page: nothing makes room for it.
  const floating = panelFrame === 'floating';

  // A class edge crossed while the panel is open re-places it at once: one
  // panel throughout (no new entrance, its content and focus kept), main's
  // room given or taken back here. SidePanel pushes only as it opens and
  // closes; its close later eases main back from wherever it is. An open
  // panel that starts or stops floating is re-placed the same way.
  const placed = useRef({
    mode: panelMode,
    held: heldRoom,
    open: panelOpen,
    floating,
  });
  useLayoutEffect(() => {
    const was = placed.current;
    placed.current = {
      mode: panelMode,
      held: heldRoom,
      open: panelOpen,
      floating,
    };
    const edge =
      was.mode !== panelMode ||
      was.held !== heldRoom ||
      (was.open && was.floating !== floating);
    if (!edge || !panelOpen) return;
    const mainCol = document.getElementById(mainColId);
    const surface = rootRef.current && panelOf(rootRef.current);
    if (!mainCol) return;
    roomRef.current?.letGo();
    const side =
      isValidElement<SidePanelProps>(panel) && panel.props.placement === 'start'
        ? 'marginInlineStart'
        : 'marginInlineEnd';
    mainCol.getAnimations().forEach((a) => a.cancel());
    mainCol.style[side] = '';
    // A push in flight lets go of its window: its clip and its hold.
    const win = mainCol.querySelector<HTMLElement>('[data-side-panel-window]');
    if (win) {
      win.getAnimations().forEach((a) => a.cancel());
      win.style.paddingInlineStart = '';
      win.style.paddingInlineEnd = '';
    }
    if (heldRoom) {
      roomRef.current?.hold(false);
    } else if (panelMode === 'push' && surface && !floating) {
      // Its room, as SidePanel's push: its width and the gap the page keeps from it.
      const gap =
        parseFloat(
          getComputedStyle(surface).getPropertyValue(
            '--cds-side-panel-push-gap'
          )
        ) || 0;
      const base = parseFloat(getComputedStyle(mainCol)[side]) || 0;
      roomRef.current?.give(mainCol, side, base + surface.offsetWidth + gap);
    }
    // Acts on a class edge, or an open panel floating or not; `panelOpen` only
    // keeps `placed` to the last commit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panelMode, heldRoom, floating, panelOpen]);

  const main = (
    <main
      {...mainProps}
      className={['cds-app-shell__main', mainProps?.className]
        .filter(Boolean)
        .join(' ')}>
      {children}
    </main>
  );

  // The nav in its column: ghost (the chrome is what it stands on), unless given its own frame.
  const navInColumn = <KitDefaults frame="ghost">{navNode}</KitDefaults>;
  const navScroller = (
    <Scroller
      className="cds-app-shell__nav"
      viewportClassName="cds-app-shell__nav-viewport"
      data-nav-mode={navMode}
      timeScale={timeScale}
      {...(headerAt === 'nav' ? undefined : modalPage)}>
      {navInColumn}
    </Scroller>
  );
  const foldButton = (align: 'bottom-start' | 'top-start' | 'right') => (
    <IconButton
      frame="ghost"
      size="lg"
      corners="full"
      align={rtl ? FOLD_ALIGN_RTL[align] : align}
      label={folded ? 'Expand navigation' : 'Collapse navigation'}
      outline
      aria-expanded={!folded}
      className="cds-app-shell__fold"
      timeScale={timeScale}
      onClick={(e) => {
        // The column, strip and dock each draw their own toggle: focus follows it to the new one.
        refocusFold.current = document.activeElement === e.currentTarget;
        // Mid-fold, a press turns it round: away from where it's going.
        const run = foldRun.current;
        setFolded(run ? run.to !== 'strip' : !folded);
      }}>
      <SidePanelOpenToggle
        size={20}
        value={folded ? 'open' : 'close'}
        disableToggle
        aria-hidden="true"
      />
    </IconButton>
  );
  // The column's shape: a head (the header, or the fold toggle) or a foot (the fold toggle) round the nav.
  const colShape = headerAt === 'nav' || atFoot || inHead;
  const navColumn =
    navNode == null || navMode === 'overlay' ? null : floats ? (
      // Floating: the nav is its own scroller (its head and bottom group held), and its panel floats over main.
      <div
        key="float"
        className="cds-app-shell__nav-col cds-app-shell__nav-col--float"
        data-nav-mode={navMode}
        {...modalPage}>
        {navInColumn}
      </div>
    ) : hiddenAway || colShape ? (
      // The column: the header as its top row (ghost: the column is the page) when it's there, the nav, then
      // the foot: the fold toggle at its start when it's there, and the header's actions (portalled in).
      // Hidden (`foldTo="hide"`): the same column is the strip it leaves, what the caller puts at its top and
      // the toggle at its foot (or above it); the nav stays mounted in it, out of view and reach, so an unfold
      // only moves the column.
      <div
        key="col"
        className={
          hiddenAway
            ? 'cds-app-shell__nav-col cds-app-shell__nav-strip'
            : 'cds-app-shell__nav-col'
        }
        data-nav-mode={hiddenAway ? 'strip' : navMode}
        // Folded to a rail (a rail's class isn't enough: `hide` keeps its nav a panel there).
        data-nav-railed={collapsed || undefined}
        {...modalPage}>
        {hiddenAway
          ? inHead && (
              <div className="cds-app-shell__nav-head" data-fold-toggle>
                {foldButton('right')}
              </div>
            )
          : ((header != null && headerAt === 'nav') || inHead) && (
              <div
                className="cds-app-shell__nav-head"
                data-fold-toggle={inHead || undefined}>
                {inHead &&
                  foldButton(headerAt === 'nav' ? 'bottom-start' : 'right')}
                {header != null && headerAt === 'nav' && (
                  <AppShellHeaderSlotContext.Provider value="nav">
                    {header}
                  </AppShellHeaderSlotContext.Provider>
                )}
              </div>
            )}
        {hiddenAway && (
          <div className="cds-app-shell__nav-strip-head">
            {navStrip?.({ unfold })}
          </div>
        )}
        {colShape && navScroller}
        <div
          ref={hiddenAway ? undefined : setFootSlot}
          className="cds-app-shell__nav-foot"
          data-fold-toggle={atFoot || undefined}>
          {atFoot &&
            foldButton(
              hiddenAway || navMode === 'rail' ? 'right' : 'top-start'
            )}
        </div>
      </div>
    ) : (
      navScroller
    );

  // A start panel beside a nav column stands after it, in the workspace's row (app-shell.scss).
  const afterNav =
    isValidElement<SidePanelProps>(panel) &&
    panel.props.placement === 'start' &&
    navColumn != null &&
    panelMode !== 'sheet';
  const placedPanel =
    panel && isValidElement<SidePanelProps>(panel)
      ? cloneElement(panel, {
          // On an inset shell, a second inset surface beside the workspace (its gutter and corners: app-shell.scss).
          frame: panelFrame,
          scope: contained ? 'container' : 'page',
          slideIn: panelMode === 'push' && !heldRoom,
          selectorPageContent:
            panelMode === 'push' && !heldRoom ? `#${mainColId}` : undefined,
          includeOverlay: sheetOverlay ? true : panel.props.includeOverlay,
          timeScale: panel.props.timeScale ?? timeScale,
          className: [
            panel.props.className,
            'cds-app-shell__panel',
            // The shell's gutter and corners follow the panel's frame: a flush panel stays attached to the edge.
            mainFrame === 'inset' &&
              panelFrame !== 'flush' &&
              'cds-app-shell__panel--inset',
            mainFrame === 'inset' && 'cds-app-shell__panel--workspace',
            afterNav && 'cds-app-shell__panel--after-nav',
            panelMode === 'push' && 'cds-app-shell__panel--push',
            panelMode === 'sheet' && 'cds-app-shell__sheet',
          ]
            .filter(Boolean)
            .join(' '),
        })
      : panel;

  // A start panel stands after the nav's column, and its share sizes (xl,
  // 2xl) are of the rest: the column's end, from the start of what the panel
  // is placed in, for the panel's CSS (`--cds-app-shell-nav-end`), followed
  // as the column folds and the shell resizes.
  const hasPanel = panel != null;
  const hasNavColumn = navColumn != null;
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) {
      return;
    }
    if (!hasPanel) {
      el.style.removeProperty('--cds-app-shell-nav-end');
      return;
    }
    const body = el.querySelector<HTMLElement>(':scope > .cds-app-shell__body');
    const col = hasNavColumn
      ? body?.querySelector<HTMLElement>(
          ':scope > .cds-app-shell__nav-col, :scope > .cds-app-shell__nav'
        )
      : null;
    const measure = () => {
      let end = 0;
      if (col && body) {
        const c = col.getBoundingClientRect();
        // In a container its body places the panel; on the page, the window.
        const box = contained
          ? body.getBoundingClientRect()
          : { left: 0, right: document.documentElement.clientWidth };
        end = rtl ? box.right - c.left : c.right - box.left;
      }
      el.style.setProperty('--cds-app-shell-nav-end', `${Math.max(0, end)}px`);
    };
    measure();
    if (!col || typeof ResizeObserver === 'undefined') {
      return;
    }
    const ro = new ResizeObserver(measure);
    ro.observe(col);
    if (body) {
      ro.observe(body);
    }
    return () => ro.disconnect();
  }, [
    hasPanel,
    hasNavColumn,
    navMode,
    floats,
    hiddenAway,
    colShape,
    contained,
    rtl,
  ]);

  const scrolled = contained ? (
    <Scroller
      className="cds-app-shell__main-scroller"
      viewportClassName="cds-app-shell__main-viewport"
      timeScale={timeScale}>
      {main}
    </Scroller>
  ) : (
    main
  );

  return (
    <AppShellContext.Provider value={state}>
      <AppShellMenuButtonContext.Provider value={menuButtonRef}>
        <AppShellActionsSlotContext.Provider value={actionsSlot}>
          <AppShellFootSlotContext.Provider
            value={headerAt === 'nav' ? footSlot : null}>
            <AppShellFoldToggleContext.Provider value={foldToggle || docked}>
              <ThemeZone
                {...rest}
                ref={rootRef}
                theme={chromeTheme}
                className={[
                  'cds-app-shell',
                  `cds-app-shell--${scope}`,
                  className,
                ]
                  .filter(Boolean)
                  .join(' ')}
                style={style}
                data-size-class={sizeClass}
                data-nav-mode={navMode}
                data-panel-mode={panelMode}
                data-main-frame={mainFrame}
                data-header-placement={headerAt}>
                {header != null && headerAt === 'bar' && (
                  <div className="cds-app-shell__header" {...modalChrome}>
                    <AppShellHeaderSlotContext.Provider value="bar">
                      <ChromeTooltips>{header}</ChromeTooltips>
                    </AppShellHeaderSlotContext.Provider>
                  </div>
                )}
                <div
                  className="cds-app-shell__body"
                  data-nav-strip={
                    navColumn != null && hiddenAway && !floats ? '' : undefined
                  }>
                  <ChromeTooltips>{navColumn}</ChromeTooltips>
                  {navNode != null && navMode === 'overlay' && (
                    <NavOverlay
                      id={navId}
                      open={navOpen}
                      onRequestClose={closeNav}
                      launcherButtonRef={
                        open.how?.returnFocus === 'previous'
                          ? undefined
                          : menuButtonRef
                      }
                      selectorPrimaryFocus={open.how?.focus ?? navFocus}
                      menuButtonRef={menuButtonRef}
                      actionsRef={setActionsSlot}
                      navLabel={navLabel}
                      scope={contained ? 'container' : 'page'}
                      timeScale={timeScale}>
                      <ChromeTooltips>
                        <KitDefaults frame="ghost">{navNode}</KitDefaults>
                      </ChromeTooltips>
                    </NavOverlay>
                  )}
                  <div
                    id={mainColId}
                    className="cds-app-shell__main-col"
                    data-beside-nav={navColumn != null || undefined}
                    // On the page, inset, its `::before` draws the workspace's corners: a push moves it too.
                    data-side-panel-mat={
                      (scope === 'page' && mainFrame === 'inset') || undefined
                    }
                    {...modalPage}>
                    {/* The shell's fold toggle is the nav's: a SideNav in main (a lab's) keeps its own. */}
                    <AppShellFoldToggleContext.Provider value={false}>
                      <Workspace frame={mainFrame} theme={wsTheme}>
                        {scrolled}
                      </Workspace>
                    </AppShellFoldToggleContext.Provider>
                  </div>
                  <AppShellFoldToggleContext.Provider value={false}>
                    {/* Always in its zone, `page` included, so a theme switch keeps the panel mounted. */}
                    {placedPanel && (
                      <ThemeZone
                        theme={wsTheme}
                        className="cds-app-shell__panel-zone">
                        {placedPanel}
                      </ThemeZone>
                    )}
                  </AppShellFoldToggleContext.Provider>
                  {docked && (
                    <div className="cds-app-shell__fold-dock" {...modalChrome}>
                      {foldButton('top-start')}
                    </div>
                  )}
                </div>
                {!contained && mainFrame === 'inset' && (
                  <WorkspaceTop
                    mainColId={mainColId}
                    bar={headerAt === 'bar'}
                    mainTheme={wsTheme}
                    timeScale={timeScale}
                  />
                )}
                {!contained && windowScroller && (
                  <WindowScroller
                    insets={pageScrollerInsets(
                      headerAt === 'bar',
                      mainFrame === 'inset'
                    )}
                    timeScale={timeScale}
                  />
                )}
              </ThemeZone>
              <PanelRoom
                ref={roomRef}
                root={rootRef}
                mainColId={mainColId}
                contained={contained}
                open={panelOpen}
                push={panelMode === 'push'}
                held={heldRoom}
                panel={isValidElement<SidePanelProps>(panel) ? panel.props : {}}
                frame={panelFrame}
                levelAt={levelAt}
                timeScale={timeScale}
              />
            </AppShellFoldToggleContext.Provider>
          </AppShellFootSlotContext.Provider>
        </AppShellActionsSlotContext.Provider>
      </AppShellMenuButtonContext.Provider>
    </AppShellContext.Provider>
  );
}
