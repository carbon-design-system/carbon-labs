/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  useImperativeHandle,
  type HTMLAttributes,
  type Ref,
} from 'react';
import { Layer as CarbonLayer } from '@carbon/react';
import {
  distanceTokens,
  durationStepForDistance,
  SNAP,
  CONTENT_SWAP,
  motionTokens,
  SNAP_FRAME,
  snapAxisClock,
  snapEaseBezier,
  stepDown,
  type DurationToken,
  type SnapEase,
  type SnapOrigin,
  type SnapProfile,
  cubicBezier,
} from '@carbon-labs/v12-motion';
import {
  animateLayout,
  lightnessColors,
  lightnessStep,
  parseColor,
  playContentSwap,
  useMotionLevelOn,
  useSnapSurface,
} from '@carbon-labs/v12-motion';
import type { SurfaceShadowOption } from '@carbon-labs/v12-motion';
import { useSurfaceShadow } from '@carbon-labs/react-kit-defaults';
import type { FeedbackKind } from '@carbon-labs/react-feedback';
import {
  contrastRatio,
  cssHex,
  solveStatusColor,
  surfaceOf,
  type SolvedStatus,
} from '@carbon-labs/react-slider';
import { RollText } from '@carbon-labs/react-roll-text';
import { ghostSteps } from '@carbon-labs/react-selection-kit';
import { holdScrollAnchoring, onThemeChange } from '@carbon-labs/react-util';
import {
  KIT_THEME,
  inverseTheme,
  isV12Theme,
  themeOf,
  themeZoneAt,
  writeZone,
  type KitTheme,
} from '@carbon-labs/react-theme-zone';
import { snapEntranceContentMs } from '@carbon-labs/react-side-panel';
import { AppShellWorkspaceContext } from '@carbon-labs/react-app-shell';
import { inertProps, keepRollover } from '@carbon-labs/react-util';
import './contextual-bar.scss';

/* ============================================================================
 * ContextualBar — a bar that appears over the page while something is true
 * (a draft, a selection, unsaved changes) and goes when it isn't: a
 * component behavior of its own.
 *
 *   one ease  no fades for the bar itself, and the exit travels from one
 *            edge, not both: the bar's edges, the room it opens in the layout and the
 *            mask round it move on ONE clock and ONE curve
 *            (`contextualBarTiming`: the travel's step in, a step shorter
 *            out, the Standard curve — the bar's moving edge is the layout's
 *            edge, so it moves as layout does) and land on the same frame
 *   in       it grows from its edge nearest the pointer (carbon-motion's
 *            principle 6, origin): the bar's top or bottom
 *            edge, whichever is nearer the press, holds still and the other
 *            travels away from it — docked at the top of a list and pressed on
 *            a row below, its bottom edge holds and its top edge rises; pressed
 *            above it, or docked at the bottom of a list, its top edge holds
 *            and its bottom edge travels down. The kit's snap: its width
 *            from 20% (`FROM_X`) and its height from nothing (`FROM_Y`) about the point right
 *            across from the press on that edge, on the fade standard (`originBand` 0.5:
 *            anywhere along that edge, a smaller band keeps it nearer the
 *            middle). From a key, the key's target (the checkbox, the button)
 *            stands in for the press, at its center; with neither, its top
 *            edge's middle, the line it's docked to (`causePoint`, `originOf`).
 *            Inline and at rest in the flow, pressed below it, its scroll
 *            takes up its room as it opens, so the rows hold still
 *            under the pointer and it grows from its bottom edge (`takeUp`);
 *            when the scroll can't take it all, or pressed above it, its room
 *            pushes the rows down and it grows from its top edge (`pushes`).
 *            Carried over content (scrolled, stuck) the rows hold still under
 *            it, and it grows from the pointer's edge
 *   content  moves with the opening, on the snap entrance's content clock:
 *            in, it starts 8px back (`distance-sm`, against the way
 *            the bar grows: up while it unfolds down, down while it rises) on
 *            the entrance's first frame, no wait, and moves into place over
 *            just after the bar's clock
 *            (`snapEntranceContentMs`) on entrance-productive; the snap's soft
 *            edge at the moving edge, `min(16px, h, H − h)`, reveals it. Out,
 *            it holds still where it is and the soft edge closes over it as the
 *            far edge returns; it goes back to its starting place only once the
 *            bar has gone. A turn (reopened as it folds away) goes on from
 *            where it stopped, on the same clock. Two layers: the snap's
 *            content layer (`__content`, held still, the soft edge's mask) and
 *            the row in it that moves (`__row`), so the mask stays on the clip
 *            while the content travels under it
 *   out      the snap's exit, the content holding still under a soft edge: back
 *            to nothing in height (`FROM_Y`), its width held, at the edge it grew from, fading
 *            over its end on the fade standard — inline
 *            at rest, its room closing on the same clock, taking the rows up
 *            with it (or, taken up by the scroll, given back on the same
 *            clock, the scroll returning in step). A step faster than it came. What it last showed, not what the change that closed it
 *            would show (a count dropping to 0, a label changing width), so
 *            nothing shifts under the clip
 *   dock     sticky under the header (`--cds-contextual-bar-top`, 3rem), 8px
 *            clear of it. Carried over content, what's around it fades out
 *            like the soft edge, to 0% opacity (the cast shadow reads as a
 *            glow, so it's off unless asked for, `shadow`):
 *            its container is masked, nothing above the bar (what has passed
 *            behind it), the bar, then `--cds-motion-soft-edge` below it from
 *            nothing to all. No fill over anything, so its container's own
 *            lines stay. The mask comes on over the first soft edge of travel
 *            (nothing at rest), its strength moves on the bar's clock, and
 *            while the bar moves the mask follows its moving edge (rising, the
 *            soft edge rides above its top edge too, `min(16px, h, H − h)`).
 *            A mask holds still with a stuck bar only on a container that is
 *            its scroll (a Scroller's viewport). In one that moves with its
 *            scroll (the page's, an app shell's main), the scroll runs on its
 *            own frame and a mask there lags the bar by one, cutting it or
 *            showing what passed behind it; there, between snaps, the dock
 *            paints the same shape in its backdrop instead (`back`), moving
 *            with the bar on every frame, its soft edge below coming in on
 *            the scroll's own timeline. Its side of the scroll has no edge:
 *            the Scroller's (`softEdge.ts`) or the app shell's (`data-stuck`)
 *   parts     `children`, what it says, then `actions` at its end (on a
 *            line of their own, from the start edge, where the row is too
 *            narrow).
 *            `inset="flush"` puts it across its container
 *   placement inline, it moves the layout smoothly; on top, it never pushes
 *            it; either way it never breaks the layout.
 *            `inline` (default): in the flow. Its room opens and closes on
 *            the bar's clock and curve, and changes on it when its content
 *            wraps onto another line or back, so the content below glides
 *            rather than jumping; one layout transaction (`animateLayout`) on
 *            its parent, so what's inside holds its own geometry and settles
 *            once. Gone after. The curve is the Standard one, not entrance or
 *            exit, and the bar's edge takes it too.
 *            In a container out of the flow (absolute or fixed: a bar laid
 *            over a toolbar row, as the Resource index's batch region and
 *            the data table's are) nothing follows it, so it opens no room
 *            (`roomless`); the snap is the whole move
 *            `overlay`: floats over the content at the same place, sticky
 *            too, and never takes room: the layout never changes. A pill by
 *            default (a floating thing, not a band of the page)
 *            `toolbar`: in a toolbar row's place, a table's
 *            batch actions. Over its positioned container's first line
 *            (`--cds-contextual-bar-line`), not sticky, no room, no mask; the
 *            row's other children hidden while it's there, so only its one
 *            surface shows. It grows from its base (its bottom edge) on the
 *            side of the press (`baseOrigin`) and folds back down into it
 *   variant  `tonal` (default): the side nav's quiet fill and
 *            hairline. `inverse`: dark on a light page and light on a dark
 *            one — the page's opposite theme, read where it opens. `kind`
 *            colors the outline as a notification's does (its status), on
 *            either
 *   content  changes animate smoothly between states.
 *            `ContextualBar.Count`: a number that rolls, the kit's
 *            RollText — up as it rises, down as it falls. Its label changes
 *            at once (1 item → 2 items: the "s" is just there, nothing slides).
 *            `ContextualBar.Swap`: content that changes as a whole (one
 *            item's actions, then many items'), keyed by `swapKey`: the
 *            content swap, out then in, never overlapping, fading in place
 *            (no travel unless `axis` asks for it), while its width glides
 *            from the old to the new, so what follows it glides sideways
 *   corners  the filled and outlined controls in it step their
 *            corners down from the bar's, concentric: its 8px less the 8px
 *            inset, floored at the kit's 2px (the overlay's pill: pills). A
 *            ghost control has no surface of its own: its hover is full round,
 *            the hovers rule
 *   fade     the surface takes the fade standard in and out, no fade of its own: the snap picks
 *            it by each direction's clock as played (`snapFadeFor`: `fast-00`, 40ms, for 220ms
 *            or less, `fast-01`, 80ms, for longer), so a bar of the usual size fades in over
 *            80ms and out over 40ms, on its opacity, while its height starts and ends at
 *            nothing (`FROM_Y`): it grows from and folds into the edge it docks to, and
 *            dissolves over its first and last frames. It takes no sliver guard: the fade
 *            softens the band the last frame can still show. Its contents take the fade standard over content (`showContent`,
 *            `hideContent`); either way
 *            they wait, unseen, until its start edge has passed them (`clearOfStart`).
 *            Under a still pointer nothing it comes over or uncovers lights its hover until
 *            the pointer moves (the rollover's own stillness, labels included)
 *   layer    the bar is a surface: what's in it steps up one of
 *            Carbon's layers (a Carbon `Layer`), as on a card or a filled
 *            toolbar, so a selection track or a field in it reads on the
 *            quiet fill (on the fill's own color, a toolbar's alignment
 *            group loses its track in the bar)
 *   reduced  the snap's reduced path: the bar fades in place on the reduced clock, by the
 *            fade standard (no fade of its own: `fast-00` on its clocks), its room
 *            and its content there or gone at once, the content after it held still on screen
 *            (the scroll takes up the room, so the scroller's pill shows); counts swap in
 *            place; swaps snap
 *   slow     `timeScale` reaches its Count and Swap too (through context), so
 *            a lab's slow motion slows the roll and the swap with the snap
 * ========================================================================== */

export type ContextualBarPlacement = 'inline' | 'overlay' | 'toolbar';
export type ContextualBarVariant = 'tonal' | 'inverse';

export interface ContextualBarProps {
  /** Shown while true; snaps out when it turns false. */
  open: boolean;
  children: ReactNode;
  /** The bar's actions, after what it says, at its end. Held, as `children` are, while it folds away. */
  actions?: ReactNode;
  /**
   * `default`: in from its container's sides by the rows' own inset (`spacing-05`, or
   * `--cds-contextual-bar-inset-inline`). `flush`: across its container, for a padded card or a
   * toolbar row that has the inset already.
   */
  inset?: ContextualBarInset;
  /** Its region's name. */
  label: string;
  /**
   * `inline` (default): in the flow; its room opens and closes smoothly, the content below gliding.
   * `overlay`: over the content, never taking room — the layout never changes.
   * `toolbar`: in a toolbar row's place (a table's batch actions): laid over the row's first line in
   * its positioned container, not sticky, taking no room; what else is in the row is hidden while the
   * bar is there. It grows from its base (its bottom edge, the row's line over the rows it acts on) on
   * the side of the press that opened it, and folds back down into that line.
   */
  placement?: ContextualBarPlacement;
  /** How far along its nearest edge it may grow from, either side of the middle: 0.5 (default) anywhere, right across from the press. */
  originBand?: number;
  // @carbon-proposal api: variant-prop — The color treatment is one `variant` prop (inverse, tonal, outlined, hero, neutral or filled), so color is never said by a role or a structure. TBD
  /** `tonal`: the quiet fill and hairline. `inverse`: the opposite theme. Default tonal, inverse in an inset workspace. */
  variant?: ContextualBarVariant;
  /** A status: on tonal its outline, on inverse its fill (solved for the text). Default: tonal `info`, inverse none; `null`, none. */
  kind?: FeedbackKind | null;
  /** The floating surfaces' cast shadow: `true` (`floating`), an elevation, or `false`. Default: the kit's (`KitDefaults shadow`, none: the soft edge instead). */
  shadow?: SurfaceShadowOption;
  /** A lab's slow motion: the snap and the room at 1 / timeScale. Default 1. */
  timeScale?: number;
  className?: string;
  /** Attributes and handlers for the bar's root element, which is there only while the bar is. */
  rootProps?: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'className'>;
  /** The bar's root element; null while the bar is gone. */
  rootRef?: Ref<HTMLDivElement>;
}

/** How far in from its container's sides the bar sits. */
export type ContextualBarInset = 'default' | 'flush';

type Pt = { x: number; y: number };

/** The bar's slow motion, for its Count and Swap. */
const BarTimeScale = createContext(1);

const bezier = (e: SnapEase) => cubicBezier(snapEaseBezier(e));

/** The bar's one curve: its edges, its room and its mask. */
const EASE: SnapEase = 'standard-productive';
/**
 * The bar's own snap start, 20% of its width, smaller than the snap's standard 75% (a band
 * across the page, not a card): its width on its first frame in, about the point on its edge
 * across from the press. Its height starts and ends at `FROM_Y`.
 */
const FROM_X = 0.2;
/**
 * Its height on its first frame in and its last frame out: nothing. It grows from and folds back
 * into the edge it docks to, and the fade standard dissolves it over its first and last frames,
 * so no band of a few pixels shows or goes in one frame.
 */
const FROM_Y = 0;
/** Its contents' fade over content: the snap's fade token for a clock over 220ms, 80ms. */
const FADE: DurationToken = 'fast-01';

/** The bar's one clock: in and out, as tokens and ms, and its curve as CSS. */
export interface ContextualBarTiming {
  /** The farthest any of its edges (or, inline, its room) travels, px. */
  travel: number;
  in: DurationToken;
  out: DurationToken;
  inMs: number;
  outMs: number;
  easing: string;
}

/**
 * The bar's total clock, by its travel (duration by travel, the shared steps), as Axial's
 * default rule takes it: the farther of its width's (from `FROM_X`) and its moving edge's (its
 * height; inline, the room's, its height and its margins). Out a step shorter. Axial plays the
 * height, the axis it grows along, on the whole of it and finishes the width at 50% of it
 * (`AXIAL.default.leadShare`).
 */
export function contextualBarTiming(
  bar: HTMLElement,
  originX = bar.offsetWidth / 2
): ContextualBarTiming {
  const w = bar.offsetWidth;
  const dock = bar.parentElement;
  const inline =
    !!dock && dock.classList.contains('cds-contextual-bar--inline');
  const margin = dock
    ? parseFloat(getComputedStyle(dock).marginBlockStart) || 0
    : 0;
  void originX;
  const sides = w * (1 - FROM_X);
  // An overlay's dock is a line (no height): its moving edge travels the snap's share of the
  // bar's height, counted from `FROM_X`, so the clock is the one the bar's width and room set.
  const room = inline
    ? (dock?.offsetHeight ?? bar.offsetHeight) +
      2 * margin +
      columnGapRoom(dock)
    : bar.offsetHeight * (1 - FROM_X);
  const travel = Math.max(sides, room);
  const tin = durationStepForDistance(travel);
  const tout = stepDown(tin);
  return {
    travel,
    in: tin,
    out: tout,
    inMs: motionTokens.duration[tin],
    outMs: motionTokens.duration[tout],
    easing: bezier(EASE),
  };
}

/**
 * The bar's snap, the kit's snap entrance and exit, on Axial (`timing: 'axial'`, the default
 * rule): from the point on the edge its origin is on (`originOf`: top or bottom, held), its width
 * from 20% (`FROM_X`) and its height from nothing (`FROM_Y`), the height (the axis it grows along)
 * on the whole clock and the width finished at 50% of it, each on Axial's curve, on the fade
 * standard in and out (`fadeIn` and `fadeOut` unset: the snap's fade token by each direction's
 * clock as played, as a floating side panel's; no sliver guard). In a toolbar
 * row its origin is a corner (`baseOrigin`), so the long travel, the width, takes the whole clock
 * and the height half. Out, the far
 * edge collapses back into the edge it grew from (`exitMode: 'collapse'` on y), the width held,
 * to nothing (`FROM_Y`), fading over its last 40ms or 80ms; it never drifts toward the press. Reduced, the
 * snap's own reduced path (`SNAP.surface.blinkOff`: a fade on the reduced clock, by the fade
 * standard). Its content
 * layer is held still (`contentOffset` 0) under the soft edge, at the standard's 16px
 * (`softEdgeCap` 1); the row in it arrives on its own (`arrive`). Whether it covers content (an
 * overlay, or inline carried over the rows by the scroll) decides its contents' own fade
 * (`covers`, `showContent`, `hideContent`).
 */
export function barProfile(
  bar: HTMLElement | null,
  originX: number | undefined,
  originBand: number
): SnapProfile {
  const t = bar ? contextualBarTiming(bar, originX) : null;
  return {
    from: FROM_X,
    fromX: FROM_X,
    fromY: FROM_Y,
    toOut: FROM_Y,
    in: t?.in ?? 'moderate-02',
    out: t?.out ?? 'moderate-01',
    ease: EASE,
    exitEase: EASE,
    timing: 'axial',
    // No sliver guard, and no fadeIn / fadeOut: the fade standard (the snap's, by each direction's
    // clock as played) dissolves it over its first and last frames, as it grows from and folds
    // into the edge it docks to, so no band shows or goes in one frame.
    blinkOff: SNAP.surface.blinkOff,
    exitMode: 'collapse',
    collapseAxis: 'y',
    contentAxis: 'y',
    contentOffset: 0,
    softEdgeCap: 1,
    originBand,
  };
}

/** The curve's progress at `t` (0–1 of its clock): the cubic Bézier solved on x. */
function easeAt(e: SnapEase, t: number): number {
  const [x1, y1, x2, y2] = snapEaseBezier(e);
  const at = (a: number, b: number, s: number) =>
    3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (at(x1, x2, mid) < t) lo = mid;
    else hi = mid;
  }
  return at(y1, y2, (lo + hi) / 2);
}

/**
 * When its contents may show, as a share of its width's clock in (Axial's, on `ease`), so a count is never clipped at its
 * start edge as the bar grows: the surface widens from `FROM_X` about `originX`, so its
 * start edge comes in from `(1 − FROM_X) × originX` (the end's, RTL); the contents, held still,
 * wait until that edge has passed their start — the first thing in it (the count, its label) is
 * never drawn cut, only softened by the snap's soft edge as that edge goes by. A press near its
 * start (a row's checkbox) clears at once; far along it, later in the clock. Its end edge is the
 * reveal's.
 */
function clearOfStart(
  bar: HTMLElement,
  row: HTMLElement,
  originX: number,
  ease: SnapEase
): number {
  const w = bar.offsetWidth;
  const rtl = getComputedStyle(bar).direction === 'rtl';
  const first = row.firstElementChild ?? row;
  const r = bar.getBoundingClientRect();
  const f = first.getBoundingClientRect();
  const k = r.width > 0 ? w / r.width : 1;
  // Its contents' start, from its own start edge (layout px).
  const gap = (rtl ? r.right - f.right : f.left - r.left) * k;
  const from = (1 - FROM_X) * (rtl ? w - originX : originX);
  const clear = (e: number) => from * (1 - e) <= gap;
  if (clear(0)) return 0;
  for (let i = 1; i <= 100; i++)
    if (clear(easeAt(ease, i / 100))) return i / 100;
  return 1;
}

/**
 * Where it grows from (principle 6, origin): its long edge nearest the cause — the bottom when
 * the cause is below its middle, else the top — right across from the cause, no further from the
 * middle than `band` of its width. No cause: its top edge's middle, the line it's docked to.
 * `docked`: its top edge whatever the cause (inline, while its room pushes what's below it).
 * Never a side edge: then both long edges would travel.
 */
function originOf(
  bar: HTMLElement,
  at: Pt | null,
  band: number,
  docked: boolean
): SnapOrigin {
  const r = bar.getBoundingClientRect();
  if (bar.parentElement?.classList.contains('cds-contextual-bar--toolbar'))
    return baseOrigin(bar, r, at);
  // In the snap's own box, layout px: the screen may be drawn scaled (a lab's frame).
  const w = bar.offsetWidth;
  const k = r.width > 0 ? w / r.width : 1;
  const mid = w / 2;
  if (!at) return { x: mid, y: 0 };
  const b = Math.max(0, band) * w;
  const x = Math.min(mid + b, Math.max(mid - b, (at.x - r.left) * k));
  return {
    x,
    y: !docked && at.y > r.top + r.height / 2 ? bar.offsetHeight : 0,
  };
}

/**
 * In a toolbar row's place (`placement="toolbar"`): its base, the bottom edge (the row's line, over
 * the rows it acts on), at the end of it on the side of the cause: a row's checkbox at the
 * table's start, its start corner. No cause: the start. Layout px (the snap's own box; the screen may
 * be drawn scaled).
 */
function baseOrigin(bar: HTMLElement, r: DOMRect, at: Pt | null): SnapOrigin {
  const rtl = getComputedStyle(bar).direction === 'rtl';
  const left = at ? at.x - r.left < r.width / 2 : !rtl;
  return { x: left ? 0 : bar.offsetWidth, y: bar.offsetHeight };
}

/**
 * Where it folds back to as it closes: the origin it opened from (the snap keeps it), so
 * nothing is passed. Shown open from the start, it has none: then the edge it would have grown
 * from with no cause (`originOf`: its top edge's middle, or its base in a toolbar row's place),
 * so its far edge folds back to it and the other holds, as after a snap in. Without this the
 * snap closes it toward its own middle, both long edges traveling.
 */
export function closeOrigin(
  bar: HTMLElement,
  opened: SnapOrigin | null,
  band: number
): SnapOrigin | undefined {
  return opened ? undefined : originOf(bar, null, band, false);
}

/** What last could have opened it: a press (where), or a key (on what). */
type Cause = { press: Pt } | { key: Element };

/** The last cause, for every bar, from one set of window listeners while any is mounted. */
const input: { cause: Cause | null } = { cause: null };
let tracking = 0;
const onPress = (e: PointerEvent) => {
  input.cause = { press: { x: e.clientX, y: e.clientY } };
};
const onKey = (e: KeyboardEvent) => {
  if (e.target instanceof Element) input.cause = { key: e.target };
};
function trackInput(): () => void {
  if (!tracking++) {
    window.addEventListener('pointerdown', onPress, true);
    window.addEventListener('keydown', onKey, true);
  }
  return () => {
    if (--tracking) return;
    // The last bar gone: a later one starts from no cause, not an old press or a detached key target.
    input.cause = null;
    window.removeEventListener('pointerdown', onPress, true);
    window.removeEventListener('keydown', onKey, true);
  };
}

/**
 * The cause as a point, client px: a press, where it landed; a key, its target's center (a
 * checkbox's, a button's — principle 6: without a pointer, the trigger's center). None, or a key
 * on nothing in particular (the page, the bar itself, something gone): `null`.
 */
function causePoint(cause: Cause | null, bar: HTMLElement): Pt | null {
  if (!cause) return null;
  if ('press' in cause) return cause.press;
  const t = cause.key;
  if (
    !t.isConnected ||
    bar.contains(t) ||
    t === document.body ||
    t === document.documentElement
  )
    return null;
  const r = t.getBoundingClientRect();
  if (r.width < 1 && r.height < 1) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/** Inverse: the opposite of the zone where the bar opens (theme-zone: the one place a zone's class is written). */
function invert(bar: HTMLElement, variant: ContextualBarVariant) {
  const theme =
    variant === 'inverse' ? inverseTheme(themeZoneAt(bar.parentElement)) : null;
  writeZone(bar, theme);
  const side = theme ? KIT_THEME[theme] : undefined;
  if (side) bar.dataset.inverse = side;
  else delete bar.dataset.inverse;
}

const SUPPORT: Record<FeedbackKind, SolvedStatus> = {
  error: 'error',
  success: 'success',
  warning: 'warning',
  'warning-alt': 'warning',
  info: 'info',
  'info-square': 'info',
};
/** AA for the bar's text (and its icons, which take the text's color) on a toned fill. */
const TEXT_CONTRAST = 4.5;
/** Below this against the inverse text, a status takes the other theme's text (see `tone`). */
const FLIP_BELOW = 2;
const TONE_PROPS = [
  '--cds-contextual-bar-fill',
  '--cds-contextual-bar-edge',
  '--cds-link-primary',
  '--cds-link-primary-hover',
];

/**
 * A status, solved for the bar it's on (the slider's method, `statusColor.ts`: the theme's
 * support color moved in L*, hue kept, the fewest steps that reach the contrast):
 *   inverse  the fill takes the status, so it reads on inverse: the page's support color, stepped away
 *            from the bar's text until the text holds AA on it; the outline is the fill. A
 *            status far too light for the inverse text (under 2:1: warning's yellow on a dark
 *            bar) takes the other theme's text instead, keeping its own color. A link in it
 *            reads in the text's color (the link blue doesn't hold on a status fill)
 *   tonal    the fill one step off its backdrop (`tonalFill`); the outline the support
 *            color stepped off that fill to 3:1 (warning's yellow on a light fill too)
 * Read where the bar is, so it follows the theme it opens in (and the inverse one). Each color is
 * read in whatever space the theme writes it (hex, rgb(), oklch(), lab(), color(display-p3 …) and
 * the rest the seam's color parser reads), as its sRGB color.
 */
function tone(
  bar: HTMLElement,
  variant: ContextualBarVariant,
  kind: FeedbackKind | undefined
) {
  for (const p of TONE_PROPS) bar.style.removeProperty(p);
  const fill = variant === 'tonal' ? tonalFill(bar) : null;
  if (fill) bar.style.setProperty('--cds-contextual-bar-fill', fill);
  if (!kind) return;
  const token = `--cds-support-${SUPPORT[kind]}`;
  if (variant === 'inverse') {
    // The page's support color: made for the opposite of the bar's theme, so it holds the bar's
    // text as it is, or nearly (the bar's own, made for its own fill, mostly doesn't).
    const support = cssHex(
      getComputedStyle(bar.parentElement ?? bar).getPropertyValue(token)
    );
    let text = cssHex(getComputedStyle(bar).color);
    if (!support || !text) return;
    // A status far too light (or dark) for the inverse text — warning's yellow under light
    // text — takes the other text instead, so it keeps its own color rather than going muddy.
    if (contrastRatio(support, text) < FLIP_BELOW) {
      const was = bar.dataset.inverse === 'light' ? 'light' : 'dark';
      // A v12 zone's class is its theme (no rule over it, contextual-bar.scss): it flips too.
      const zone = themeZoneAt(bar);
      const flip = (side: KitTheme) => {
        bar.dataset.inverse = side;
        if (isV12Theme(zone)) writeZone(bar, themeOf(side, zone));
      };
      flip(was === 'dark' ? 'light' : 'dark');
      const other = cssHex(getComputedStyle(bar).color);
      if (other && contrastRatio(support, other) >= TEXT_CONTRAST) text = other;
      else flip(was);
    }
    const fill = solveStatusColor(support, text, TEXT_CONTRAST);
    bar.style.setProperty('--cds-contextual-bar-fill', fill);
    bar.style.setProperty('--cds-contextual-bar-edge', fill);
    bar.style.setProperty('--cds-link-primary', text);
    bar.style.setProperty('--cds-link-primary-hover', text);
    return;
  }
  const support = cssHex(getComputedStyle(bar).getPropertyValue(token));
  if (!support) return;
  const frame = bar.querySelector<HTMLElement>('.cds-contextual-bar__frame');
  const surface =
    fill ??
    (frame && cssHex(getComputedStyle(frame).backgroundColor)) ??
    surfaceOf(bar);
  if (surface)
    bar.style.setProperty(
      '--cds-contextual-bar-edge',
      solveStatusColor(support, surface)
    );
}

/** A row's size for the step: the ghost group's, not the bar's own (a wide surface would soften it). */
const FILL_STEP_SIZE = 40;

/** The tonal fill: one matched-lightness step off the first opaque surface behind the bar (read by the seam's color parser). */
function tonalFill(bar: HTMLElement): string | null {
  const back = surfaceOf(bar);
  const page = back ? parseColor(back) : null;
  if (!page) return null;
  const steps = ghostSteps();
  const [r, g, b] = lightnessColors(
    [0, 0, 0, 0],
    page,
    lightnessStep(page, FILL_STEP_SIZE, steps),
    steps
  ).hover;
  return `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`;
}

/** The nearest scroll container (none: the viewport). */
function scrollerOf(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if (o !== 'visible' && o !== 'clip') return p;
  }
  return null;
}

/**
 * Reduced motion, inline: its room opened or closed at once, moving what follows it by `d` px.
 * Its scroll container (or the page) scrolls by the same, so what follows holds still on screen;
 * the scroll is activity, so the scroller's pill shows. Clamped at the top: closed from a scroll
 * shorter than its room, the rest of the change shows.
 */
function holdInPlace(el: HTMLElement, d: number): void {
  const sc =
    scrollerOf(el) ?? (document.scrollingElement as HTMLElement | null);
  if (sc) sc.scrollTop += d;
}

/** Whether the cause is below the bar's middle: it then grows from its bottom edge. */
function pressedBelow(bar: HTMLElement, at: Pt): boolean {
  const r = bar.getBoundingClientRect();
  return at.y > r.top + r.height / 2;
}

/**
 * Whether the scroll round `dock` can take up its room whole: with the room in, the scroll has at
 * least the room left to move by. Read with the room in whatever margin the dock holds now (just
 * mounted, it is in already; reopened, it may still be folded). Content that runs past its view
 * by less than the room, or only reaches it, can't move by all of it: the room pushes what
 * follows instead, rather than the scroll stopping short and the rest jumping.
 */
export function canTakeUp(dock: HTMLElement | null): boolean {
  if (!dock) return false;
  const sc =
    scrollerOf(dock) ?? (document.scrollingElement as HTMLElement | null);
  if (!sc) {
    return false;
  }
  const held = dock.style.marginBlockEnd;
  dock.style.marginBlockEnd = '';
  const cs = getComputedStyle(dock);
  const room =
    dock.offsetHeight +
    (parseFloat(cs.marginBlockStart) || 0) +
    (parseFloat(cs.marginBlockEnd) || 0) +
    columnGapRoom(dock);
  const left = sc.scrollHeight - sc.clientHeight - sc.scrollTop;
  dock.style.marginBlockEnd = held;
  return room > 0 && left >= room - 0.5;
}

/** Where a sticky element sits in the flow: its top with its stickiness off. */
function unstuckTop(el: HTMLElement): number {
  el.style.position = 'static';
  const top = el.getBoundingClientRect().top;
  el.style.position = '';
  return top;
}

/**
 * The soft edge's mask on its container round the bar, `carried` px over content
 * (contextual-bar.scss). Above it, what has passed behind it, in over the first soft edge of
 * travel; below it, the soft edge — likewise inline, always for an overlay (it always floats
 * over content).
 */
function fade(
  root: HTMLElement,
  bar: HTMLElement,
  carried: number,
  overlay: boolean
) {
  const edge =
    parseFloat(
      getComputedStyle(root).getPropertyValue('--cds-motion-soft-edge')
    ) || 16;
  const above = Math.min(1, Math.max(0, carried) / edge);
  root.dataset.cdsContextualBarFade = '';
  root.style.setProperty('--cds-contextual-bar-fade-above', String(above));
  root.style.setProperty(
    '--cds-contextual-bar-fade-below',
    String(overlay ? 1 : above)
  );
  // An overlay's surface and the soft edge below it at full strength from its first frame to its
  // last: they open and close with the surface itself (`-soft`, `outline`), so the rows it covers
  // come back in step with the fold. What is above it (scrolled behind) moves on the strength.
  root.style.setProperty('--cds-contextual-bar-fade-held', overlay ? '1' : '');
  root.style.setProperty(
    '--cds-contextual-bar-fade-keep',
    `${root.clientTop}px`
  );
  // Its box gone, and the bar added back as it is: nothing beside its corners (a pill's round
  // ends), at any strength. The box's top and bottom and the soft edges at them: `outline`.
  const r = root.getBoundingClientRect();
  const b = bar.getBoundingClientRect();
  root.style.setProperty('--cds-contextual-bar-fade-x', `${b.left - r.left}px`);
  root.style.setProperty('--cds-contextual-bar-fade-w', `${b.width}px`);
  outline(root, bar);
}

/**
 * The bar as it is now, to its rounded outline: its surface (the snap's frame), so while it
 * unfolds or folds away only the bar shows where it is, never what's under the part it hasn't
 * reached. Its box is taken out across its width between the surface's top and bottom edges,
 * the soft edge below the bottom one: as an edge travels, what's past it shows (the rows riding
 * it, or the content a rising bar comes up over) and nothing beside the surface does. Rising
 * (its top edge traveling), the soft edge rides above that edge too, `min(16px, h, H − h)`
 * (`-rise`): it grows over the first 16px of travel and closes over the last, so it's gone at
 * rest. Unfolding down, the top edge is the box's and `-rise` is 0.
 */
function outline(root: HTMLElement, bar: HTMLElement) {
  const frame =
    bar.querySelector<HTMLElement>('.cds-contextual-bar__frame') ?? bar;
  const r = root.getBoundingClientRect();
  const b = bar.getBoundingClientRect();
  // Its surface's edges on whole device pixels, outward: the mask's box and shape then never cut
  // a sliver of the surface's own edge, and the edge that holds still (the one it grows from)
  // stays on one pixel row on every frame instead of buzzing as the other edge moves.
  const f = devicePixels(frame.getBoundingClientRect());
  const edge =
    parseFloat(
      getComputedStyle(root).getPropertyValue('--cds-motion-soft-edge')
    ) || 16;
  const rise =
    f.top > b.top + 0.5
      ? Math.max(0, Math.min(edge, f.height, b.height - f.height))
      : 0;
  root.style.setProperty('--cds-contextual-bar-fade-top', `${f.top - r.top}px`);
  // Where its box starts: above it, what has passed behind it (`-above`); between there and its
  // surface's top edge (rising, or folding down into its bottom edge), what it is coming over or
  // has just uncovered — there, as it is, up to the soft edge riding that edge, so
  // the rows it uncovers never come back at mixed opacity.
  root.style.setProperty('--cds-contextual-bar-fade-box', `${b.top - r.top}px`);
  root.style.setProperty('--cds-contextual-bar-fade-rise', `${rise}px`);
  // Below it, the soft edge no deeper than the surface is tall: it opens with the surface's first
  // 16px and closes with its last, so the rows it covers come back in step with the fold, never
  // round a line drawn through them.
  root.style.setProperty(
    '--cds-contextual-bar-fade-soft',
    `${Math.max(0, Math.min(edge, f.height))}px`
  );
  root.style.setProperty('--cds-contextual-bar-fade-y', `${f.top - r.top}px`);
  root.style.setProperty(
    '--cds-contextual-bar-fade-h',
    `${Math.max(0, f.bottom - f.top)}px`
  );
  root.style.setProperty(
    '--cds-contextual-bar-fade-bottom',
    `${f.bottom - r.top}px`
  );
  const w = Math.max(0, f.width);
  const h = Math.max(0, f.height);
  const rx = Math.min(
    parseFloat(getComputedStyle(frame).borderTopLeftRadius) || 0,
    h / 2,
    w / 2
  );
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${rx}"/></svg>`;
  root.style.setProperty(
    '--cds-contextual-bar-fade-shape',
    `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
  );
  root.style.setProperty(
    '--cds-contextual-bar-fade-sx',
    `${f.left - r.left}px`
  );
  root.style.setProperty('--cds-contextual-bar-fade-sy', `${f.top - r.top}px`);
  root.style.setProperty('--cds-contextual-bar-fade-sw', `${w}px`);
  root.style.setProperty('--cds-contextual-bar-fade-sh', `${h}px`);
}

/** A rect on whole device pixels, its edges moved outward. */
function devicePixels(r: DOMRect) {
  const k = window.devicePixelRatio || 1;
  const top = Math.floor(r.top * k + 0.01) / k;
  const left = Math.floor(r.left * k + 0.01) / k;
  const bottom = Math.ceil(r.bottom * k - 0.01) / k;
  const right = Math.ceil(r.right * k - 0.01) / k;
  return {
    top,
    left,
    bottom,
    right,
    width: right - left,
    height: bottom - top,
  };
}

/**
 * Inline, its corner concentric with the rounded container it sits in: the container's less the
 * bar's inset from it, 2px at least, never more than its own 8px. No rounded container within reach
 * (the page): its own. Its controls step down from it again (contextual-bar.scss).
 */
function nest(bar: HTMLElement) {
  const b = bar.getBoundingClientRect();
  for (
    let p = bar.parentElement, i = 0;
    p && p !== document.body && i < 6;
    p = p.parentElement, i++
  ) {
    const radius = parseFloat(getComputedStyle(p).borderTopLeftRadius) || 0;
    if (!radius) continue;
    const c = p.getBoundingClientRect();
    const inset = Math.min(b.left - c.left, c.right - b.right);
    if (inset > 24) break;
    bar.style.setProperty(
      '--cds-contextual-bar-radius',
      `${Math.max(2, Math.min(8, radius - inset))}px`
    );
    return;
  }
  bar.style.removeProperty('--cds-contextual-bar-radius');
}

/** The row's offset on y now, px (its `translate`, which only its arrival sets). */
function rowOffset(el: HTMLElement): number {
  const t = getComputedStyle(el).translate;
  if (!t || t === 'none') return 0;
  return parseFloat(t.split(/\s+/)[1] ?? '0') || 0;
}

/**
 * Inline in a container out of the flow (absolute or fixed: a bar laid over a toolbar row, as the
 * Resource index's batch region and the data table's are): nothing follows its container, so it has
 * no room to open or close, and none is animated (an open room there only resized that container).
 */
function roomless(dock: HTMLElement): boolean {
  if (!dock.classList.contains('cds-contextual-bar--inline')) return true;
  const root = dock.parentElement;
  if (!root) return true;
  const pos = getComputedStyle(root).position;
  return pos === 'absolute' || pos === 'fixed';
}

/**
 * The gap a flex column puts between the dock and its neighbors, px: the one a dock in it adds
 * to the layout whatever its margins are (with a neighbor either side, the two gaps replace the
 * one that was between them). The room counts it with its box and margins, so its negative
 * margin, which the flex column lets go below nothing, takes the gap in too: opening or closing
 * it moves what follows by the whole of what it adds, on the bar's clock, never by the gap in
 * one frame. 0 where it is not a flex column with a gap; in a grid too, whose tracks cannot be
 * smaller than nothing, so there the gap shows at once (put the bar in a flex column), alone in
 * its container, and where the gap is a percentage.
 */
export function columnGapRoom(dock: HTMLElement | null): number {
  const root = dock?.parentElement;
  if (!dock || !root) return 0;
  const cs = getComputedStyle(root);
  const flex = cs.display === 'flex' || cs.display === 'inline-flex';
  if (!flex || !cs.flexDirection.startsWith('column')) return 0;
  const gap = cs.rowGap.endsWith('%') ? 0 : parseFloat(cs.rowGap) || 0;
  if (gap <= 0) return 0;
  for (const n of Array.from(root.children)) {
    if (n === dock) continue;
    const ns = getComputedStyle(n);
    if (
      ns.display !== 'none' &&
      ns.position !== 'absolute' &&
      ns.position !== 'fixed'
    )
      return gap;
  }
  return 0;
}

/** The soft edge's mask off its container (`data-cds-contextual-bar-fade`, contextual-bar.scss). */
function unfade(root: HTMLElement) {
  delete root.dataset.cdsContextualBarFade;
  for (const p of [
    'above',
    'below',
    'held',
    'keep',
    'box',
    'top',
    'rise',
    'soft',
    'bottom',
    'shape',
    'x',
    'y',
    'w',
    'h',
    'sx',
    'sy',
    'sw',
    'sh',
  ])
    root.style.removeProperty(`--cds-contextual-bar-fade-${p}`);
}

/**
 * Stuck to its scroll's top (`data-stuck`): `page` for the document's scroll, `scroller` for an
 * element's, so a frame round the page (an app shell's workspace) drops its own top soft edge
 * only for a bar stuck to the page's scroll.
 */
function stick(dock: HTMLElement, to: 'page' | 'scroller' | null) {
  if (to) {
    if (dock.dataset.stuck !== to) dock.dataset.stuck = to;
  } else if (dock.dataset.stuck != null) delete dock.dataset.stuck;
}

/** What the backing is painted in: the nearest opaque surface behind the bar, else the page's. */
function backdrop(dock: HTMLElement) {
  const c = surfaceOf(dock);
  if (c) dock.style.setProperty('--cds-contextual-bar-backdrop', c);
  else dock.style.removeProperty('--cds-contextual-bar-backdrop');
}

/**
 * The backing (`data-backed`, contextual-bar.scss): what's round the bar painted in its backdrop
 * by the dock, so it moves with the bar on the scroll's own frame. A mask on a container
 * that moves with the scroll is drawn where the container was when the page last laid out, a
 * frame behind a bar held still on the scroll's frame: there it cut the bar, or showed what had
 * passed behind it. Its gap above the bar (its own margin at rest) and the bar's box at full
 * strength; the soft edge below it at `below` (0–1).
 */
function back(
  dock: HTMLElement,
  bar: HTMLElement,
  below: number,
  from: number
) {
  if (dock.dataset.backed == null) {
    backdrop(dock);
    dock.dataset.backed = '';
  }
  set(dock, '--cds-contextual-bar-h', `${bar.offsetHeight}px`);
  set(
    dock,
    '--cds-contextual-bar-carried',
    String(Math.round(below * 1000) / 1000)
  );
  // Where along its scroll it sticks: the soft edge below comes in from there on the scroll's
  // own timeline (contextual-bar.scss), so it is never a frame late.
  set(dock, '--cds-contextual-bar-from', `${Math.round(from)}px`);
}

/** A custom property, written only when it changes. */
function set(el: HTMLElement, name: string, v: string) {
  if (el.style.getPropertyValue(name) !== v) el.style.setProperty(name, v);
}

/** The backing off. */
function unback(dock: HTMLElement) {
  if (dock.dataset.backed == null) return;
  delete dock.dataset.backed;
  dock.style.removeProperty('--cds-contextual-bar-backdrop');
  dock.style.removeProperty('--cds-contextual-bar-carried');
  dock.style.removeProperty('--cds-contextual-bar-h');
  dock.style.removeProperty('--cds-contextual-bar-from');
}

function ContextualBarRoot({
  open,
  children,
  actions,
  inset = 'default',
  label,
  placement = 'inline',
  originBand = 0.5,
  variant: variantProp,
  kind: kindProp,
  shadow,
  timeScale = 1,
  className,
  rootProps,
  rootRef,
}: ContextualBarProps) {
  // Tonal on the page; in an inset workspace (v12's App Shell), inverse: the dark fill reads on the theme-color workspace.
  const inWorkspace = useContext(AppShellWorkspaceContext);
  const variant: ContextualBarVariant =
    variantProp ?? (inWorkspace ? 'inverse' : 'tonal');
  // A tonal bar is Info unless told otherwise.
  const kind =
    kindProp === undefined
      ? variant === 'tonal'
        ? 'info'
        : undefined
      : (kindProp ?? undefined);
  // In the flow while open, and while it snaps out (`leaving`).
  const [prevOpen, setPrevOpen] = useState(open);
  const [leaving, setLeaving] = useState(false);
  if (open !== prevOpen) {
    setPrevOpen(open);
    setLeaving(!open);
  }
  // What it last showed while open: held while it leaves.
  const [held, setHeld] = useState<ReactNode>(children);
  if (open && held !== children) setHeld(children);
  const [heldActions, setHeldActions] = useState<ReactNode>(actions);
  if (open && heldActions !== actions) {
    setHeldActions(actions);
  }
  const shownActions = open ? actions : heldActions;
  const hasActions =
    shownActions != null && shownActions !== false && shownActions !== '';

  const dock = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  // The level at the bar itself, which a wrapper's `data-motion-level` lowers. The bar mounts
  // as it opens, so each move reads it as it starts.
  const motion = useMotionLevelOn(bar);
  const { level } = motion;
  const still = () => motion.read() !== 'full';
  // Closed from inside (its Cancel, a Delete): the pressed control keeps its
  // hover as the bar folds away, on the bar's clock, not its own.
  useLayoutEffect(() => {
    if (!open && leaving) keepRollover(bar.current);
  }, [open, leaving]);
  // Where along its edge it grows from (box px), read for its clock.
  const originX = useRef<number | undefined>(undefined);
  // Whether it grows up from its bottom edge (its content then comes up from below).
  const rises = useRef(false);
  // Over content (an overlay; inline, carried over the rows): its contents take the fade standard
  // (`showContent`, `hideContent`); the surface takes the fade standard either way. Read as it opens and as it closes.
  const covers = useRef(placement === 'overlay');
  const elevation = useSurfaceShadow(shadow);
  // Closed while it still grows: its exit holds the width it has reached (`holdWidth`).
  const exitHeld = useRef<Partial<SnapProfile> | null>(null);
  const surface = useSnapSurface(bar, {
    profile: () => ({
      ...barProfile(bar.current, originX.current, originBand),
      ...exitHeld.current,
    }),
    get level() {
      return motion.read();
    },
    timeScale,
    shadow: elevation,
    show: (el) => (el.style.visibility = ''),
    hide: (el) => (el.style.visibility = 'hidden'),
  });
  const inline = placement === 'inline';
  // An axis's clock and curve as the snap plays it on Axial (`snapAxisClock`), slowed with it:
  // the height's (`y`) for its room, its mask and its content, so they move with its moving
  // edge and land on the same frame; the width's (`x`) for when its contents may show.
  const axisClock = (axis: 'x' | 'y', phase: 'in' | 'out') => {
    const el = bar.current;
    if (!el) return { ms: 0, ease: EASE, easing: bezier(EASE) };
    const c = snapAxisClock(
      barProfile(el, originX.current, originBand),
      el,
      surface.origin() ?? undefined,
      axis,
      phase,
      { curve: 'surface' }
    );
    return { ms: c.ms * timeScale, ease: c.ease, easing: c.easing };
  };
  const clockOf = (phase: 'in' | 'out') => axisClock('y', phase);
  /**
   * Closed while its width is still growing (an entrance cut short): the collapse would carry the
   * width on to full while the far edge comes down, so its sides would travel out as it went.
   * Its exit instead holds the width where it is, the far edge collapsing on the height's own out
   * clock and curve: the same exit, on the snap's scale mode, the width's scale held at the one
   * it reached (its insets came from scaling about the same origin, so they hold). Fully open:
   * none, the profile's collapse.
   */
  const holdWidth = (el: HTMLElement): Partial<SnapProfile> | null => {
    const w = el.offsetWidth;
    const r = el.getBoundingClientRect();
    const k = r.width > 0 ? w / r.width : 1;
    const m = /inset\(([^)]*)\)/.exec(getComputedStyle(el).clipPath);
    if (!m || w <= 0) return null;
    const px = m[1]
      .split('round')[0]
      .trim()
      .split(/\s+/)
      .map((v) => parseFloat(v) || 0);
    const [, right = px[0], , left = right] = px;
    const sx = (w - (left + right) * k) / w;
    if (sx >= 0.999) return null;
    const { ms, ease } = clockOf('out');
    const outMs = ms / timeScale;
    return {
      timing: 'own',
      exitMode: 'scale',
      toOutX: sx,
      toOutY: FROM_Y,
      out: outMs,
      outX: outMs,
      outY: outMs,
      exitEase: ease,
      exitEaseX: ease,
      exitEaseY: ease,
    };
  };

  // What the person last did, a press (where) or a key (on what): the change that opens it came
  // from there (`causePoint`), read from `input`.

  useEffect(() => {
    const off = trackInput();
    return off;
  }, []);

  /**
   * The content moves with the opening (the snap entrance's content clock): the
   * row (`__row`) starts 8px back against the way the bar grows (up while it unfolds down, down
   * while it rises) on the entrance's first frame, no wait, and moves into place, landing just after
   * the bar's clock (`snapEntranceContentMs`), under the snap's content layer,
   * which holds still and carries the soft edge. A turn (reopened as it folds away): from where it
   * stopped, on the same clock. Reduced: none.
   */
  const row = useRef<HTMLDivElement>(null);
  const arrival = useRef<Animation | null>(null);
  const arrive = (turn: boolean) => {
    const el = row.current;
    const b = bar.current;
    const was = arrival.current;
    arrival.current = null;
    const live = el && was ? rowOffset(el) : null;
    was?.cancel();
    if (!el || !b || still()) return;
    const inMs = clockOf('in').ms / timeScale;
    const from = turn
      ? (live ?? 0)
      : rises.current
        ? distanceTokens.sm
        : -distanceTokens.sm;
    // Held in place through the fold: it's there already.
    if (Math.abs(from) < 0.01) return;
    arrival.current = el.animate(
      [{ translate: `0 ${from}px` }, { translate: '0 0' }],
      {
        duration: snapEntranceContentMs(inMs) * timeScale,
        easing: bezier('entrance-productive'),
        fill: 'backwards',
      }
    );
  };
  // Shutting: it holds still where it is (waiting, moving or in place); the soft edge closes over it.
  const holdRow = () => arrival.current?.pause();
  // Gone: back to its waiting place (the next opening starts it there).
  const resetRow = () => {
    arrival.current?.cancel();
    arrival.current = null;
    contentFade.current?.cancel();
    contentFade.current = null;
  };

  /**
   * Its contents' fade (the bar's `FADE`, 80ms, never longer than its clock). Over content
   * (`covers`) this is the contents' own fade, with the surface's: up over it as it opens, out over its last part as it folds away. Either way the contents wait, unseen, until
   * the surface's start edge has passed their start (`clearOfStart`), so nothing in them is drawn
   * cut. A turn: back up from where they are, at the same rate. Reduced: none (there, or gone).
   */
  const content = useRef<HTMLDivElement>(null);
  const contentFade = useRef<Animation | null>(null);
  const fadeMs = (phase: 'in' | 'out') => {
    const ms = clockOf(phase).ms / timeScale;
    return Math.min(motionTokens.duration[FADE], ms) * timeScale;
  };
  const showContent = (turn: boolean) => {
    const el = content.current;
    const b = bar.current;
    const was = contentFade.current;
    const o = el && was ? parseFloat(getComputedStyle(el).opacity) : 1;
    was?.cancel();
    contentFade.current = null;
    if (!el || !b || still()) return;
    const ms = fadeMs('in');
    if (turn) {
      if (o < 0.999)
        contentFade.current = el.animate([{ opacity: o }, { opacity: 1 }], {
          duration: ms * (1 - o),
          easing: 'linear',
        });
      return;
    }
    const r = row.current;
    const across = axisClock('x', 'in');
    const wait = r
      ? clearOfStart(b, r, originX.current ?? b.offsetWidth / 2, across.ease) *
        across.ms
      : 0;
    // Not over content, the surface's fade is its contents' too.
    if (!covers.current && wait <= 0) return;
    contentFade.current = el.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: ms,
      delay: wait,
      easing: 'linear',
      fill: 'backwards',
    });
  };
  const hideContent = () => {
    const el = content.current;
    if (!el || still()) return;
    const was = contentFade.current;
    if (!covers.current) {
      // The surface's fade covers it: its contents hold where they are (waiting, or partway up).
      was?.pause();
      return;
    }
    const o = was ? parseFloat(getComputedStyle(el).opacity) : 1;
    was?.cancel();
    const ms = clockOf('out').ms;
    const tail = Math.min(ms, fadeMs('out') * o);
    const hold = ms > 0 ? 1 - tail / ms : 0;
    contentFade.current = el.animate(
      hold > 0
        ? [
            { opacity: o, offset: 0 },
            { opacity: o, offset: hold },
            { opacity: 0, offset: 1 },
          ]
        : [{ opacity: o }, { opacity: 0 }],
      { duration: ms, easing: 'linear', fill: 'forwards' }
    );
  };

  /**
   * Inline, its room in the flow: opening (from none) or closing (to none), from wherever it is,
   * on the bar's clock. The margin below it carries the change — the bar's own box never
   * resizes, so its content doesn't reflow — and is left at the end value, so the last frame
   * is the layout that follows (closed: none, until the bar is gone).
   */
  const space = useRef<Animation | null>(null);
  const glideSpace = (
    to: 'open' | 'closed',
    first: boolean,
    inPlace = false
  ): Promise<void> => {
    const el = dock.current;
    const root = el?.parentElement;
    if (!el || !root || roomless(el)) return Promise.resolve();
    const running = space.current?.playState === 'running';
    const live = parseFloat(getComputedStyle(el).marginBlockEnd) || 0;
    space.current?.cancel();
    el.style.marginBlockEnd = '';
    const cs = getComputedStyle(el);
    const rest = parseFloat(cs.marginBlockEnd) || 0;
    // Everything it takes in the flow: its box, its two margins (the top one pulls it up) and,
    // in a column with a gap, the gap it adds.
    const room =
      el.offsetHeight +
      (parseFloat(cs.marginBlockStart) || 0) +
      rest +
      columnGapRoom(el);
    const none = rest - room;
    const end = to === 'open' ? rest : none;
    const from = running ? live : first && to === 'open' ? none : live;
    el.style.marginBlockEnd = `${end}px`;
    const clock = clockOf(to === 'open' ? 'in' : 'out');
    // Reduced: there, or gone, with the bar, on the same frame — and the content after it held
    // in place on screen: its scroll takes up the room, and the scroller's pill shows for
    // it, so the rows below never jump.
    // `inPlace` (pressed below it, `takesUp`): the same, with motion on.
    if (still() || inPlace) {
      if (Math.abs(end - from) >= 0.5) holdInPlace(el, end - from);
      return Promise.resolve();
    }
    if (Math.abs(end - from) < 0.5) return Promise.resolve();
    // Interrupted, it turns round on the whole clock from where it is, as the snap does, so the
    // two still land together.
    const { animation } = animateLayout(
      root,
      el,
      [{ marginBlockEnd: `${from}px` }, { marginBlockEnd: `${end}px` }],
      {
        ms: clock.ms,
        easing: clock.easing,
        reason: 'contextual-bar',
        level: motion.read(),
      }
    );
    space.current = animation;
    return animation.finished.then(
      () => undefined,
      () => undefined
    );
  };

  /**
   * Its room and its scroll moved together, from `from` to `end` (its margin below), in step with
   * the bar's height as its snap plays (from and to `FROM_Y` of it: what is above stays just
   * clear of its moving edge, pushed away as it grows and back as it folds), or on its `phase`
   * clock where nothing is snapping: on whole device pixels, the scroll first and the room by what the scroll moved, so the two
   * always cancel and what is below never steps a pixel and back between frames. The bar holds
   * `at` (its top on screen) meanwhile, and after the end too when `keep` (its exit: the fold's
   * last faint frames stay where it folds, not dropped to its place in the flow). Scroll
   * anchoring is off while it runs, so the browser doesn't move the scroll too. Interrupted, it
   * stops where it is. Its first frame is set before this returns, so the bar is read at `at`
   * straight away.
   */
  const glideRoomWithScroll = (
    el: HTMLElement,
    sc: HTMLElement,
    from: number,
    end: number,
    at: number,
    phase: 'in' | 'out',
    keep = false
  ): Promise<void> => {
    const { ms, ease } = clockOf(phase);
    const top = sc.scrollTop;
    const letGo = holdScrollAnchoring(sc);
    let raf = 0;
    let state: AnimationPlayState = 'running';
    return new Promise<void>((done) => {
      const finish = () => {
        cancelAnimationFrame(raf);
        if (!keep || state !== 'finished') el.style.removeProperty('translate');
        letGo();
        if (space.current === handle) space.current = null;
        done();
      };
      const handle = {
        get playState() {
          return state;
        },
        cancel() {
          if (state !== 'running') return;
          state = 'idle';
          finish();
        },
      } as unknown as Animation;
      space.current = handle;
      const frame = bar.current?.querySelector<HTMLElement>(
        '.cds-contextual-bar__frame'
      );
      const full = bar.current?.offsetHeight ?? 0;
      const snapping = !!frame
        ?.getAnimations()
        .some((a) => a.playState === 'running' || a.pending);
      // How far the snap's height has come, read off the frame; done when its snap is.
      const followed = (): number => {
        if (
          !frame
            ?.getAnimations()
            .some((a) => a.playState === 'running' || a.pending)
        )
          return 1;
        const f = frame.getBoundingClientRect().height / full;
        const p = phase === 'in' ? f - FROM_Y : 1 - f;
        return Math.min(1, Math.max(0, p / (1 - FROM_Y)));
      };
      // On the clock, timed from its first frame, as the snap's own animations are, not from
      // the call: the work before that frame would otherwise come off its clock as a jump.
      let t0: number | null = null;
      const step = (now?: number) => {
        if (state !== 'running') return;
        if (now !== undefined && t0 === null) t0 = now;
        const t =
          t0 === null || now === undefined
            ? 0
            : ms > 0
              ? Math.min(1, (now - t0) / ms)
              : 1;
        const p =
          now === undefined
            ? 0
            : snapping && full > 0
              ? followed()
              : // The end by the clock: the curve's solve stops a hair short of 1.
                t >= 1
                ? 1
                : easeAt(ease, t);
        const k = window.devicePixelRatio || 1;
        const want = Math.round((end - from) * p * k) / k;
        sc.scrollTop = top + want;
        const moved = p < 1 ? sc.scrollTop - top : end - from;
        el.style.marginBlockEnd = `${from + moved}px`;
        el.style.removeProperty('translate');
        const off = at - el.getBoundingClientRect().top;
        el.style.translate = `0 ${Math.round(off * k) / k}px`;
        if (p < 1) {
          raf = requestAnimationFrame(step);
          return;
        }
        state = 'finished';
        finish();
      };
      step();
    });
  };

  /**
   * Its room taken up by the scroll as it opens (pressed below it, `takeUp`): the room opens and
   * its scroll moves by the same amount on every frame, on the bar's entrance clock and curve,
   * so what is below holds still under the pointer and what is above glides away under the bar
   * as it grows, never cut away in one frame. The bar holds the place it rests in once its room
   * is in, from now (so its origin is read there); the glide starts when the returned function
   * is called, once the snap has its origin, on the clock the snap plays. Reduced: at once
   * (`glideSpace`'s `inPlace`).
   */
  const takeUpRoom = (first: boolean): (() => void) | null => {
    const el = dock.current;
    if (!el || roomless(el)) return null;
    const sc =
      scrollerOf(el) ?? (document.scrollingElement as HTMLElement | null);
    if (!sc) {
      void glideSpace('open', first, true);
      return null;
    }
    const running = space.current?.playState === 'running';
    const live = parseFloat(getComputedStyle(el).marginBlockEnd) || 0;
    space.current?.cancel();
    el.style.marginBlockEnd = '';
    const cs = getComputedStyle(el);
    const rest = parseFloat(cs.marginBlockEnd) || 0;
    const room =
      el.offsetHeight +
      (parseFloat(cs.marginBlockStart) || 0) +
      rest +
      columnGapRoom(el);
    const from = running ? live : first ? rest - room : live;
    if (Math.abs(rest - from) < 0.5) {
      el.style.marginBlockEnd = `${rest}px`;
      return null;
    }
    // Where it rests once the room is in and the scroll has taken it up: read, then put back.
    const top = sc.scrollTop;
    const letGo = holdScrollAnchoring(sc);
    el.style.marginBlockEnd = `${rest}px`;
    sc.scrollTop = top + (rest - from);
    const at = el.getBoundingClientRect().top;
    el.style.marginBlockEnd = `${from}px`;
    sc.scrollTop = top;
    letGo();
    const k = window.devicePixelRatio || 1;
    el.style.translate = `0 ${Math.round((at - el.getBoundingClientRect().top) * k) / k}px`;
    return () => void glideRoomWithScroll(el, sc, from, rest, at, 'in');
  };

  /**
   * Its room given back as it was taken (opened with the scroll taking it up, `tookUp`): the
   * room closes and its scroll returns by the same amount on every frame, on the bar's exit
   * clock and curve, so what is below holds still on screen and what is above (scrolled away as
   * it opened) glides back in step with the exit. The bar holds its place on screen meanwhile.
   */
  const giveBackRoom = (): Promise<void> => {
    const el = dock.current;
    if (!el || roomless(el)) return Promise.resolve();
    const sc =
      scrollerOf(el) ?? (document.scrollingElement as HTMLElement | null);
    if (!sc) return glideSpace('closed', false, true);
    space.current?.cancel();
    const from = parseFloat(getComputedStyle(el).marginBlockEnd) || 0;
    el.style.marginBlockEnd = '';
    const cs = getComputedStyle(el);
    const rest = parseFloat(cs.marginBlockEnd) || 0;
    const end =
      rest -
      (el.offsetHeight +
        (parseFloat(cs.marginBlockStart) || 0) +
        rest +
        columnGapRoom(el));
    el.style.marginBlockEnd = `${from}px`;
    // The bar holds its place on screen while the scroll returns: stuck, it would otherwise
    // ride the content back down as it folds and fold away off the line it grew from.
    const at = el.getBoundingClientRect().top;
    return glideRoomWithScroll(el, sc, from, end, at, 'out', true);
  };

  // Inline and open, a change in its own height (its content wrapping onto a second line, or
  // back) glides too: the room below it takes up the difference and lets it go on the bar's
  // clock, so the content below never jumps. Read after layout, before paint.
  useEffect(() => {
    const el = dock.current;
    if (!inline || !open || !el || roomless(el)) return;
    let h = el.offsetHeight;
    const ro = new ResizeObserver(() => {
      const h1 = el.offsetHeight;
      const dh = h1 - h;
      h = h1;
      if (
        Math.abs(dh) < 0.5 ||
        space.current?.playState === 'running' ||
        !el.parentElement
      )
        return;
      const rest = parseFloat(el.style.marginBlockEnd) || 0;
      const clock = clockOf('in');
      space.current = animateLayout(
        el.parentElement,
        el,
        [{ marginBlockEnd: `${rest - dh}px` }, { marginBlockEnd: `${rest}px` }],
        {
          ms: clock.ms,
          easing: clock.easing,
          reason: 'contextual-bar',
          level: motion.read(),
        }
      ).animation;
    });
    ro.observe(el);
    return () => ro.disconnect();
    // clockOf reads refs, read when it runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inline, open, level]);

  /**
   * The soft edge: carried over content (stuck, or pushed on by its container's end), its
   * container is masked round the bar — its own top edge kept (a line), nothing from there to
   * the bar, the bar, then the soft edge below it. How far it has been carried, up to the soft
   * edge's width, brings the mask in (`-ramp`), so nothing changes at rest or pops as it sticks.
   * Where it sits in the flow is read as it is when it isn't stuck, else with its stickiness off.
   */
  const natural = useRef<number | null>(null);
  const faded = useRef<HTMLElement | null>(null);
  // Leaving, the mask holds where it is and goes with the strength (its room closing can move
  // the scroll under it, and a dropped mask would blink off).
  const closing = useRef(false);
  // Inline, while it snaps in or folds away and its room opens or closes, the rows gliding under
  // it are masked out of its box even at rest in the flow: what it opens over (a row just
  // checked, at the top of its list) never flashes beside the part of the bar not drawn yet.
  const moving = useRef(false);
  // How far it has been carried past where it sits in the flow, px (0 or less: at rest there).
  const carriedNow = (
    d: HTMLElement,
    root: HTMLElement,
    sc = scrollerOf(d)
  ): number => {
    const line =
      (sc ? sc.getBoundingClientRect().top + sc.clientTop : 0) +
      (parseFloat(getComputedStyle(d).top) || 0);
    const r = root.getBoundingClientRect();
    const scrolled = sc === root ? root.scrollTop : 0;
    const top = d.getBoundingClientRect().top;
    if (top > line + 0.5 || natural.current == null)
      natural.current =
        (top > line + 0.5 ? top : unstuckTop(d)) - r.top + scrolled;
    return line - (r.top + natural.current - scrolled);
  };
  // In a toolbar row's place nothing is beside it or under it (the row's tools are hidden while it's
  // there): no mask.
  const masked = placement !== 'toolbar';
  const syncFade = () => {
    if (closing.current || !masked) return;
    const d = dock.current;
    const b = bar.current;
    const root = d?.parentElement;
    if (!d || !b || !root) return;
    faded.current = root;
    const sc = scrollerOf(d);
    const carried = carriedNow(d, root, sc);
    stick(d, carried > 0.5 ? (sc ? 'scroller' : 'page') : null);
    // At rest between snaps, in a container that moves with its scroll (the page's, or a box in a
    // Scroller): the backing, which moves with the bar. Inline, from rest on (at rest its gap is
    // its own margin and its soft edge is off), so nothing waits on this write as it sticks; an
    // overlay, which rests over content, only once carried. A container that is its scroll holds
    // still with a stuck bar: its mask stays.
    if (!moving.current && sc !== root && (inline || carried > 0.5)) {
      unfade(root);
      const edge =
        parseFloat(
          getComputedStyle(root).getPropertyValue('--cds-motion-soft-edge')
        ) || 16;
      const scrolled = (sc ?? document.scrollingElement)?.scrollTop ?? 0;
      return back(
        d,
        b,
        inline ? Math.min(1, Math.max(0, carried) / edge) : 1,
        scrolled - carried
      );
    }
    unback(d);
    if (inline && carried <= 0.5 && !moving.current) return unfade(root);
    fade(root, b, carried, !inline);
  };
  /**
   * Inline and at rest in the flow, with content after it in the flow: its room opening pushes
   * that content down, so its bottom edge has to travel with it (it grows from its top edge,
   * `originOf`'s `docked`). Carried over content, the scroll keeps what's under it in place (the
   * browser's scroll anchoring), and alone in its container (a slot, the data table's toolbar
   * row) nothing moves: there it grows from the pointer's edge.
   */
  // Over content: an overlay always; inline, while carried over the rows (stuck, scrolled).
  const coversNow = (): boolean => {
    if (placement === 'overlay') return true;
    const d = dock.current;
    const root = d?.parentElement;
    return inline && !!d && !!root && carriedNow(d, root) > 0.5;
  };
  const pushes = (): boolean => {
    const d = dock.current;
    const root = d?.parentElement;
    if (!inline || !d || !root || carriedNow(d, root) > 0.5) return false;
    for (let n = d.nextElementSibling; n; n = n.nextElementSibling) {
      const pos = getComputedStyle(n).position;
      if (
        pos !== 'absolute' &&
        pos !== 'fixed' &&
        (n as HTMLElement).offsetHeight > 0
      )
        return true;
    }
    return false;
  };
  // Once the snap and the room have both come to rest, the mask goes back to what the scroll
  // says (none, at rest in the flow).
  const settling = useRef(0);
  const settle = () => {
    cancelAnimationFrame(settling.current);
    const step = () => {
      const frame = bar.current?.querySelector('.cds-contextual-bar__frame');
      const snapping = frame
        ?.getAnimations()
        .some((a) => a.playState === 'running' || a.pending);
      if (snapping || space.current?.playState === 'running') {
        settling.current = requestAnimationFrame(step);
        return;
      }
      moving.current = false;
      syncFade();
    };
    settling.current = requestAnimationFrame(step);
  };
  // While it unfolds or folds away, the mask's outline follows its surface frame by frame —
  // only while the snap runs, so the surface reset under the hidden bar at its end is never
  // read.
  const tracing = useRef(0);
  const trace = () => {
    cancelAnimationFrame(tracing.current);
    const step = () => {
      const root = faded.current;
      const b = bar.current;
      if (!root || !b || !root.hasAttribute('data-cds-contextual-bar-fade'))
        return;
      const frame = b.querySelector('.cds-contextual-bar__frame');
      if (
        !frame
          ?.getAnimations()
          .some((a) => a.playState === 'running' || a.pending)
      )
        return;
      outline(root, b);
      tracing.current = requestAnimationFrame(step);
    };
    tracing.current = requestAnimationFrame(step);
  };
  // Its strength (`--cds-contextual-bar-fade`, 0–1) on the bar's clock and curve: up as it
  // opens, down as it leaves, from wherever it is; at once when reduced. (What's beside its
  // corners needs none: the box taken out follows its bottom edge, `outline`, so it goes with
  // the fold and no sliver of its soft edge blinks off.)
  const strength = useRef<Animation | null>(null);
  const fadeTo = (k: 0 | 1, now = false) => {
    const root = dock.current?.parentElement;
    if (!root || !masked) return;
    faded.current = root;
    const was =
      getComputedStyle(root)
        .getPropertyValue('--cds-contextual-bar-fade')
        .trim() || '0';
    strength.current?.cancel();
    strength.current = null;
    root.style.setProperty('--cds-contextual-bar-fade', String(k));
    if (now || still() || Number(was) === k) return;
    const clock = clockOf(k ? 'in' : 'out');
    strength.current = root.animate(
      [
        { '--cds-contextual-bar-fade': was },
        { '--cds-contextual-bar-fade': String(k) },
      ],
      { duration: clock.ms, easing: clock.easing }
    );
  };
  // Its container as it started.
  const release = () => {
    strength.current?.cancel();
    strength.current = null;
    const d = dock.current;
    if (d) {
      unback(d);
      stick(d, null);
    }
    const root = faded.current;
    if (!root) return;
    unfade(root);
    root.style.removeProperty('--cds-contextual-bar-fade');
  };
  useEffect(() => {
    if (!open && !leaving) return;
    let raf = 0;
    const schedule = () => {
      if (!raf)
        raf = requestAnimationFrame(() => {
          raf = 0;
          if (inline && bar.current) nest(bar.current);
          syncFade();
        });
    };
    syncFade();
    // Read in the scroll's own frame, so the mask moves with what it masks.
    window.addEventListener('scroll', syncFade, {
      capture: true,
      passive: true,
    });
    window.addEventListener('resize', schedule);
    const ro = new ResizeObserver(schedule);
    if (dock.current) ro.observe(dock.current);
    // An overlay's dock is a line: its bar's own size, for the backing.
    if (bar.current) ro.observe(bar.current);
    if (dock.current?.parentElement) ro.observe(dock.current.parentElement);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', syncFade, { capture: true });
      window.removeEventListener('resize', schedule);
      ro.disconnect();
    };
    // syncFade reads refs and the placement (a dependency here).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, leaving, inline]);
  // Gone (or unmounted): its container as it started.
  useLayoutEffect(() => {
    if (open || leaving) return;
    natural.current = null;
    moving.current = false;
    cancelAnimationFrame(settling.current);
    release();
    faded.current = null;
  }, [open, leaving]);
  useEffect(
    () => () => {
      cancelAnimationFrame(settling.current);
      release();
      resetRow();
    },
    []
  );

  useEffect(() => {
    if (!leaving) return;
    // Back into the line it unfolded from: its bottom edge rises to its top, and (inline) its
    // room closes with it, on the one clock. Inline, the rows closing up under it stay out of
    // its box above that edge while it folds away; either way the mask, which follows the fold,
    // takes over from the backing.
    cancelAnimationFrame(settling.current);
    moving.current = true;
    syncFade();
    covers.current = coversNow();
    closing.current = true;
    fadeTo(0);
    trace();
    holdRow();
    hideContent();
    let live = true;
    const el = bar.current;
    const to = el ? closeOrigin(el, surface.origin(), originBand) : undefined;
    exitHeld.current = el ? holdWidth(el) : null;
    const folding = surface.close(to ? { origin: to } : undefined);
    exitHeld.current = null;
    // Its room taken up by the scroll: given back the way it was taken, the scroll returning on
    // the bar's exit clock as the room closes (`giveBackRoom`), so what is below holds still
    // under the pointer and what is above glides back in step with the exit. Reduced: at once,
    // once its fade has ended, so it fades where it is and nothing moves while it shows.
    const giveBack = inline && tookUp.current;
    tookUp.current = false;
    const closeRoom = () =>
      !giveBack
        ? glideSpace('closed', false)
        : still()
          ? glideSpace('closed', false, true)
          : giveBackRoom();
    void Promise.all([
      folding,
      !inline
        ? null
        : still()
          ? folding.then((done) => (done && live ? closeRoom() : undefined))
          : closeRoom(),
    ]).then(([done]) => {
      if (!done || !live) return;
      // Hidden: its mask goes in the same task, before a frame can show it round nothing.
      release();
      resetRow();
      setLeaving(false);
    });
    return () => {
      live = false;
    };
    // glideSpace reads refs only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving, surface, inline]);
  // Inline, its corner nested in its container's, before it snaps or paints.
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    if (inline) nest(el);
    else el.style.removeProperty('--cds-contextual-bar-radius');
  }, [inline, open]);
  // Snap in when it opens (open with the page: just there).
  const opened = useRef(open);
  // Whether its scroll took up its room as it opened (`pressedBelow`): it gives it back the same way.
  const tookUp = useRef(false);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    if (!open) {
      opened.current = false;
      return;
    }
    // Reopened in the frame its room came back, before the unmount: no longer held.
    if (space.current?.playState !== 'running')
      dock.current?.style.removeProperty('translate');
    // Open with the page: its room, and its soft edge, are just there.
    if (opened.current) return fadeTo(1, true);
    opened.current = true;
    const el = bar.current;
    // Reopened as it folds away: a turn, toward the origin it had (the snap keeps it).
    const turn = surface.leaving();
    const cause = el ? causePoint(input.cause, el) : null;
    // Pressed below it, at rest in the flow, where its scroll can take up its room: the room
    // opens and the scroll takes it up on the bar's clock (`takeUpRoom`; reduced: at once), so
    // what is below holds still under the pointer and the bar grows from its bottom edge, nearer
    // the press.
    const pushing = pushes();
    const takeUp =
      !turn && pushing && !!el && !!cause && pressedBelow(el, cause);
    tookUp.current = takeUp && canTakeUp(dock.current);
    let startTakeUp = null as (() => void) | null;
    if (tookUp.current) {
      if (still()) void glideSpace('open', !space.current, true);
      else startTakeUp = takeUpRoom(!space.current);
    }
    // From its edge nearest the press (or the key's target), right across from it (its clock
    // reads where); its top edge while its room pushes the rows.
    const at = el
      ? originOf(el, cause, originBand, pushing && !tookUp.current)
      : undefined;
    if (!turn) {
      originX.current = at?.x;
      rises.current = !!at && at.y > 0;
      covers.current = coversNow();
    }
    surface.open({ origin: at });
    startTakeUp?.();
    arrive(turn);
    showContent(turn);
    closing.current = false;
    // While it snaps in, the mask (which follows the snap) rather than the backing.
    moving.current = true;
    syncFade();
    fadeTo(1);
    trace();
    if (inline && !tookUp.current) void glideSpace('open', !space.current);
    settle();
    // glideSpace reads refs only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, surface, inline]);
  // Inverse: the page's opposite theme, read where it is, before its first paint (and again on
  // a new variant).
  // Its status solved for that surface too, and both again when a theme changes round it.
  const shown = open || leaving;
  // Closed, it follows nothing: it reads again as it opens.
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    const read = () => {
      invert(el, variant);
      tone(el, variant, kind);
      const d = dock.current;
      if (d?.dataset.backed != null) backdrop(d);
    };
    read();
    if (!shown) return;
    let raf = 0;
    const off = onThemeChange(el, () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        read();
      });
    });
    return () => {
      off();
      cancelAnimationFrame(raf);
    };
  }, [variant, kind, shown]);
  // Gone: the next opening starts from no room.
  useLayoutEffect(() => {
    if (!open && !leaving) space.current = null;
  }, [open, leaving]);
  // In a toolbar row's place: the row says so while the dock is in it, and
  // its other content hides (contextual-bar.scss). Marked here rather than
  // matched with a `:has()` on the row, which restyled the whole page on
  // every hover.
  const docked = open || leaving;
  // Read when the bar has gone, as the row's fields come back.
  const settled = useRef({ reduced: level !== 'full', timeScale });
  settled.current = { reduced: level !== 'full', timeScale };
  useLayoutEffect(() => {
    const row =
      placement === 'toolbar' && docked ? dock.current?.parentElement : null;
    if (!row) return;
    // Counted per row: two bars in one row, the first to leave keeps the mark for the other.
    const n = (toolbarDocks.get(row) ?? 0) + 1;
    toolbarDocks.set(row, n);
    row.setAttribute('data-cds-contextual-bar-toolbar', '');
    return () => {
      const left = (toolbarDocks.get(row) ?? 1) - 1;
      if (left > 0) return void toolbarDocks.set(row, left);
      toolbarDocks.delete(row);
      row.removeAttribute('data-cds-contextual-bar-toolbar');
      // The row's own fields come back as the in half of a content swap, out then in: once the
      // bar's exit has finished (the mark goes only then), they fade in on the swap's in token
      // (`CONTENT_SWAP.in`, fast-02, entrance-productive). Reduced: at once.
      const { reduced: still, timeScale: k } = settled.current;
      if (still) return;
      for (const child of Array.from(row.children)) {
        if (child.classList.contains('cds-contextual-bar')) continue;
        (child as HTMLElement).animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: motionTokens.duration[CONTENT_SWAP.in.duration] * k,
          easing: bezier(CONTENT_SWAP.in.easing),
        });
      }
    };
  }, [placement, docked]);

  // Beside the bar's own ref, which stays put whatever the caller's does.
  useImperativeHandle(
    rootRef,
    () => (docked ? dock.current : null) as HTMLDivElement,
    [docked]
  );

  if (!open && !leaving) return null;

  return (
    <div
      {...rootProps}
      ref={dock}
      className={`cds-contextual-bar cds-contextual-bar--${placement}${inset === 'flush' ? ' cds-contextual-bar--flush' : ''}${className ? ` ${className}` : ''}`}>
      <CarbonLayer
        as="div"
        ref={bar}
        className="cds-contextual-bar__bar"
        data-variant={variant}
        data-kind={kind}
        role="region"
        aria-label={label}
        {...inertProps(!open)}>
        <span className="cds-contextual-bar__frame" {...SNAP_FRAME} />
        {/* The snap's content layer, held still under the soft edge; the row in it moves. */}
        <div ref={content} className="cds-contextual-bar__content">
          <div
            ref={row}
            className="cds-contextual-bar__row"
            data-actions={hasActions || undefined}>
            <BarTimeScale.Provider value={timeScale}>
              {open ? children : held}
              {hasActions ? (
                <div className="cds-contextual-bar__actions">
                  {shownActions}
                </div>
              ) : null}
            </BarTimeScale.Provider>
          </div>
        </div>
      </CarbonLayer>
    </div>
  );
}

/* ── Count: a number that rolls ───────────────────────────────────────── */

export interface ContextualBarCountProps {
  /** The count. A rise rolls up, a fall rolls down. */
  value: number;
  /** What it counts, after the number ("selected", or a function of the count for a plural); it changes at once, without motion. */
  label?: string | ((value: number) => string);
  /** The number as shown. Default `String`. */
  format?: (value: number) => string;
  className?: string;
}

function ContextualBarCount({
  value,
  label,
  format = String,
  className,
}: ContextualBarCountProps) {
  const timeScale = useContext(BarTimeScale);
  const text = typeof label === 'function' ? label(value) : label;
  return (
    <span
      className={`cds-contextual-bar__count${className ? ` ${className}` : ''}`}>
      <RollText text={format(value)} order={value} timeScale={timeScale} />
      {/* The label changes at once: a plural's letter comes or goes, nothing slides. */}
      {text ? (
        <span className="cds-contextual-bar__count-label"> {text}</span>
      ) : null}
    </span>
  );
}

/* ── Swap: content that changes as a whole, out then in ───────────────── */

export interface ContextualBarSwapProps {
  /** What the content is; a new key swaps it (out, then in). The same key updates it in place. */
  swapKey: string | number;
  children: ReactNode;
  /** The swap's axis, if its content travels. Default none: it fades in place, only its width gliding. */
  axis?: 'x' | 'y';
  /** +1 (default): the new content comes from below (or the end side); −1: from above (or the start). */
  direction?: number;
  className?: string;
}

interface Layer {
  id: number;
  key: string | number;
  node: ReactNode;
}

let nextLayer = 1;

function ContextualBarSwap({
  swapKey,
  children,
  axis,
  direction = 1,
  className,
}: ContextualBarSwapProps) {
  const [current, setCurrent] = useState<Layer>(() => ({
    id: nextLayer++,
    key: swapKey,
    node: children,
  }));
  const [leaving, setLeaving] = useState<Layer[]>([]);
  if (swapKey !== current.key) {
    setLeaving((l) => [...l, current]);
    setCurrent({ id: nextLayer++, key: swapKey, node: children });
  } else if (children !== current.node) {
    setCurrent({ ...current, node: children });
  }

  const box = useRef<HTMLSpanElement>(null);
  const lastW = useRef<number | null>(null);
  const shown = useRef(current.id);
  const { level } = useMotionLevelOn(box);
  const reduced = level !== 'full';
  const timeScale = useContext(BarTimeScale);

  useLayoutEffect(() => {
    const el = box.current;
    const layer = (id: number) =>
      el?.querySelector<HTMLElement>(`:scope > [data-layer="${id}"]`) ?? null;
    const inEl = layer(current.id);
    if (!el || !inEl) return;
    const was = shown.current;
    shown.current = current.id;
    if (was === current.id) {
      if (!el.getAnimations().length) lastW.current = el.offsetWidth;
      return;
    }
    const outEl = layer(was);
    // A control pressed in the old content keeps its hover as that content fades.
    keepRollover(outEl);
    const swap = playContentSwap({
      out: outEl,
      in: inEl,
      // No axis: no travel, the fade alone (on the same clocks), so nothing in it moves vertically.
      axis: axis ?? 'x',
      distance: axis ? CONTENT_SWAP.distance : 0,
      direction,
      level,
      timeScale,
    });
    // While it swaps, the box is a window: the arriving content, laid out at its own width
    // under a box still at the old one, never reaches past it (no sideways overflow).
    el.dataset.swapping = '';
    const settle = () => {
      if (!el.getAnimations().length && !inEl.getAnimations().length)
        delete el.dataset.swapping;
    };
    void swap.inAnimation.finished.then(settle, () => undefined);
    // The old layer goes once its out ends, finished or canceled (the reduced path, or a swap
    // interrupting it): it is leaving either way, and a layer kept would pile up, hidden.
    const drop = () => setLeaving((l) => l.filter((x) => x.id !== was));
    if (swap.outAnimation) void swap.outAnimation.finished.then(drop, drop);
    else drop();

    // The width: held through the out, then gliding to the new content's with the in.
    const running = el.getAnimations();
    const w0 = running.length
      ? el.getBoundingClientRect().width
      : (lastW.current ?? el.offsetWidth);
    running.forEach((a) => a.cancel());
    const w1 = el.offsetWidth;
    lastW.current = w1;
    if (reduced || Math.abs(w1 - w0) < 0.5) return;
    const glide = el.animate([{ width: `${w0}px` }, { width: `${w1}px` }], {
      duration: swap.inMs,
      delay: swap.wait,
      easing: bezier('standard-productive'),
      fill: 'backwards',
    });
    void glide.finished.then(settle, () => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current.id]);

  return (
    <span
      ref={box}
      className={`cds-contextual-bar__swap${className ? ` ${className}` : ''}`}>
      {leaving.map((l) => (
        <span
          key={l.id}
          data-layer={l.id}
          className="cds-contextual-bar__layer cds-contextual-bar__layer--out"
          aria-hidden="true"
          {...inertProps(true)}>
          {l.node}
        </span>
      ))}
      <span
        key={current.id}
        data-layer={current.id}
        className="cds-contextual-bar__layer">
        {current.node}
      </span>
    </span>
  );
}

/** The contextual bar, with its parts: `ContextualBar.Count` (a rolling count) and `ContextualBar.Swap` (content swapped out then in). */
/** The toolbar-placed bars docked in each row, so the row's mark outlives all but the last. */
const toolbarDocks = new WeakMap<Element, number>();

export const ContextualBar = Object.assign(ContextualBarRoot, {
  Count: ContextualBarCount,
  Swap: ContextualBarSwap,
});
