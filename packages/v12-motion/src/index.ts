/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The one place v12 components get motion from. Components import this
// package, never `@carbon-labs/motion-*`, `@carbon/motion` or
// `@carbon/styles/scss/motion` directly. Each line names its source.
//
// The list grows with each import: the full set is the union of the motion
// the carried components reach.
//
// Chart motion is two entries of its own, `./charts` and `./gpu`
// (`charts.ts`, `gpu.ts`), so this entry never loads ECharts or the fill
// surfaces.

// Tokens
export { motionTokens, DURATION_FLOOR_MS } from '@carbon-labs/motion-core';
export type {
  DurationToken,
  EasingToken,
  CubicBezier,
} from '@carbon-labs/motion-core';

// Reduced motion: the page's level and the clock it sets
export { usePrefersReducedMotion } from '@carbon-labs/motion-react';
export {
  levelAt,
  levelClock,
  levelFor,
  levelFrom,
  watchLevel,
} from '@carbon-labs/motion-core';

// The boolean `reduced`, kept for callers written before `level` (`./reduced-compat`):
// each is carbon-motion's, also taking the `reduced` it used to take.
export {
  FeedbackMotion,
  TooltipMotion,
  animateLayout,
  attachRollover,
  beginLayout,
  useFeedbackMotion,
} from './reduced-compat';
export type { FeedbackMotionCompat } from './reduced-compat';

// Primitives
export {
  staggerSteps,
  staggerMsForSize,
  durationStepForDistance,
} from '@carbon-labs/motion-core';

// What the chat components need
export {
  CONTENT_SWAP,
  SKELETON_WAVE,
  LOADING_MOTION,
  stepDown,
  toEasing,
} from '@carbon-labs/motion-core';

// The motion signal (this package's own, `./motion-signal`): an element starting to
// move or resize under a script animation tells what is placed from it. The
// three helpers here are carbon-motion's, sending the signal for what they
// move.
export {
  MOTION_SIGNAL,
  signalMotion,
  watchMotion,
  attachStack,
  playContentSwap,
  playPaneContent,
} from './motion-signal';
export type { MotionSignal } from './motion-signal';

// The motion layer
export * as placement from '@carbon-labs/motion-react/motion/placement';
export * as shadow from '@carbon-labs/motion-react/motion/shadow';
export * as selection from '@carbon-labs/motion-react/motion/selection';

// What the workbench needs (tools/v12-workbench): the provider that forces a
// motion level, the draft layer its clock scales the durations with, and the
// token registry its Motion panel reads.
export { MotionProvider, useMotionPreference } from '@carbon-labs/motion-react';
export type { MotionLevel } from '@carbon-labs/motion-react';

// The level at an element, which a wrapper's `data-motion-level` lowers where
// no provider sets one: the page's, a reader for any element, and the hook for
// a component's own (`./level-on`).
export { useMotionLevel } from '@carbon-labs/motion-react';
export { useMotionLevelAt, useMotionLevelOn } from './level-on';
export type { MotionLevelOn, MotionLevelTarget } from './level-on';
export { tokens, applyDraft, getDraft } from '@carbon-labs/motion-core';
export type { Draft } from '@carbon-labs/motion-core';

// What the imported kit components need, one block per carbon-motion module
// (each public in its package's status.json). Flat names: the import tool
// maps every motion import to this package's root.

// core primitives/axial
export { axialPlan, withAxial } from '@carbon-labs/motion-core';

// core primitives/backdrop: the dim behind an overlay, on the enter and exit
// roles; its `surfaceExitMs` option keeps the dim until the surface has left.
export { attachBackdrop } from '@carbon-labs/motion-core';
export type { Backdrop, BackdropOptions } from '@carbon-labs/motion-core';

// core primitives/stack
export { STACK_MOTION } from '@carbon-labs/motion-core';
export type {
  Stack,
  StackOptions,
  StackSource,
  StackSwap,
  StackSwipe,
} from '@carbon-labs/motion-core';

// core primitives/bento-reflow
export { createReflow, playSoftEdge } from '@carbon-labs/motion-core';
export type { ReflowEntry, ReflowPiece } from '@carbon-labs/motion-core';

// core primitives/cast-shadow
export {
  attachCastShadow,
  centerCastShadow,
  contrastRatio,
  deriveCastShadowColor,
  lightCastShadow,
  registerCastShadow,
} from '@carbon-labs/motion-core';
export type { CastElevation } from '@carbon-labs/motion-core';

// core primitives/cast-shadow-floating
export { attachFloatingCastShadow } from '@carbon-labs/motion-core';
export type { FloatingCastShadow } from '@carbon-labs/motion-core';

// core primitives/content-swap
export { contentSwapClocks } from '@carbon-labs/motion-core';
export type { ContentSwap } from '@carbon-labs/motion-core';

// core primitives/cue
export { playCue } from '@carbon-labs/motion-core';
export type { CueSeverity } from '@carbon-labs/motion-core';

// core primitives/loading
export {
  SKELETON_WAVE_ATTR,
  attachSkeletonFallback,
  attachSkeletonWaveRoot,
  createArrivalGroup,
  playSkeletonHandoff,
  screenfulCount,
} from '@carbon-labs/motion-core';
export type {
  ArrivalGroup,
  ScreenfulOptions,
  SkeletonHandoff,
} from '@carbon-labs/motion-core';

// core primitives/pane-move
export { paneMove } from '@carbon-labs/motion-core';

// core primitives/pointer-geometry
export { clamp01 } from '@carbon-labs/motion-core';

// core primitives/pointer-origin
export { originCause } from '@carbon-labs/motion-core';

// core primitives/reduced-motion
export { REDUCED_MOTION } from '@carbon-labs/motion-core';

// core primitives/reflow-timing
export {
  CONTENT_SLIDE_PX,
  RELAYOUT,
  reflowFadeTiming,
  reflowTiming,
} from '@carbon-labs/motion-core';
export type { ReflowTiming } from '@carbon-labs/motion-core';

// core primitives/rollover
export {
  BACKDROP,
  LIGHTNESS_STEPS,
  deriveLightnessColors,
  lightnessColors,
  lightnessStep,
  parseColor,
  rolloverVisibleReach,
} from '@carbon-labs/motion-core';
export type { LightnessSteps, RGBA } from '@carbon-labs/motion-core';

// core primitives/scroller
export { attachScroller } from '@carbon-labs/motion-core';
export type {
  Scroller,
  ScrollerOptions,
  ScrollerTrackInfo,
} from '@carbon-labs/motion-core';

// core primitives/selection
export {
  SELECTION_ARRIVAL,
  SELECTION_LANDED_PX,
  arrivalRect,
  attachSelection,
  bezierEase,
  selectionDuration,
} from '@carbon-labs/motion-core';
export type {
  Selection,
  SelectionMoveInfo,
  SelectionRect,
} from '@carbon-labs/motion-core';

// core primitives/skeleton
export type {
  SkeletonContrast,
  SkeletonWaveOptions,
} from '@carbon-labs/motion-core';

// core primitives/snap
export {
  SNAP,
  SNAP_EXIT_FADE_ATTR,
  SNAP_FADE_SHORT,
  SNAP_FRAME,
  SNAP_PIN,
  SNAP_PROPOSED_EASE,
  SNAP_SLIVER_PX,
  snapAnimations,
  snapAxisClock,
  snapClocks,
  snapCollapseAxis,
  snapContentMove,
  snapDurationMs,
  snapEaseAt,
  snapEaseBezier,
  snapEaseCss,
  snapFadeFor,
  snapFades,
  snapIn,
  snapProfileOn,
  snapSliverTimes,
  snapSliverWindow,
} from '@carbon-labs/motion-core';
export type {
  SnapEase,
  SnapLive,
  SnapOrigin,
  SnapProfile,
} from '@carbon-labs/motion-core';

// core primitives/snap-profiles
export {
  SNAP_COMPONENTS,
  snapFloating,
  snapProfileFor,
  snapSidePanel,
} from '@carbon-labs/motion-core';

// core primitives/stagger
export { STAGGER, easedStaggerAt } from '@carbon-labs/motion-core';

// The lane's own clock rules (src/caps.ts)
export { MULTI_BODY_CAP } from './caps';

// core primitives/stillness
export { createStillness } from '@carbon-labs/motion-core';
export type { StillnessMember } from '@carbon-labs/motion-core';

// core primitives/tonal
export { watchTonal } from '@carbon-labs/motion-core';

// core primitives/transaction
export {
  afterLayout,
  followLayout,
  holdLayout,
  inLayout,
  onLayout,
} from '@carbon-labs/motion-core';
export type { LayoutTransaction } from '@carbon-labs/motion-core';

// core primitives/view-sweep
export {
  VIEW_SWEEP,
  attachViewSweepWarmup,
  planViewSweep,
  playViewSweep,
  warmViewSweep,
} from '@carbon-labs/motion-core';
export type {
  ViewSweepCause,
  ViewSweepOptions,
  ViewSweepPlan,
} from '@carbon-labs/motion-core';

// core primitives/morph
export {
  MORPH_FRAME,
  morphIn,
  morphOut,
  morphStop,
} from '@carbon-labs/motion-core';
export type { Morph, MorphOptions } from '@carbon-labs/motion-core';

// core primitives/page-change
export {
  PAGE_CHANGE,
  pageChangeWay,
  playPageChange,
} from '@carbon-labs/motion-core';
export type {
  PageChangePlay,
  PageChangePlayOptions,
  PageChangeTravel,
  PageChangeWay,
} from '@carbon-labs/motion-core';

// core registry
export {
  cubicBezier,
  easingCss,
  evaluateCurve,
} from '@carbon-labs/motion-core';

// core tokens/tokens
export {
  DEPTH,
  chartRevealTokens,
  contentAfterMs,
  distanceTokens,
  reduceTokens,
  softEdgeToken,
} from '@carbon-labs/motion-core';
export type {
  DistanceToken,
  EasingRef,
  MotionMode,
  StaggerStep,
} from '@carbon-labs/motion-core';

// react primitives/snap-surface
export { useSnapSurface } from '@carbon-labs/motion-react';
export type { SnapSurface } from '@carbon-labs/motion-react';

// react primitives/useLayoutTransaction
export { useLayoutTransaction } from '@carbon-labs/motion-react';

// react primitives/useStagger
export { useStagger } from '@carbon-labs/motion-react';

// react primitives/usePageChange
export { usePageChange } from '@carbon-labs/motion-react';
export type {
  PageChangeSlot,
  UsePageChangeOptions,
} from '@carbon-labs/motion-react';

// react primitives/useViewSweep
export { useViewSweep } from '@carbon-labs/motion-react';
export type { UseViewSweepOptions } from '@carbon-labs/motion-react';

// react motion/FeedbackMotion: `FeedbackMotion` and `useFeedbackMotion` are above

// react motion/dotField
export {
  DOT_BEHAVIORS,
  DOT_PHYSICS,
  createDotField,
} from '@carbon-labs/motion-react/motion/dotField';
export type {
  DotBehaviors,
  DotField,
  DotFieldOptions,
  DotPhysics,
} from '@carbon-labs/motion-react/motion/dotField';

// react motion/fieldStatus
export {
  FIELD_TIMING,
  counterAnnouncement,
  fieldAria,
  hasText,
  normalizeFieldProps,
  useLateStatus,
} from '@carbon-labs/motion-react/motion/fieldStatus';
export type {
  FieldStatus,
  LateStatusOptions,
  NormalizedFieldProps,
} from '@carbon-labs/motion-react/motion/fieldStatus';

// react motion/menuTrigger
export { useMenuTrigger } from '@carbon-labs/motion-react/motion/menuTrigger';

// react motion/placement
export {
  EDGE,
  GAP,
  anchorInset,
  placeAtPoint,
  placeBesideRow,
  placeOnAnchor,
  range,
  themeOf,
} from '@carbon-labs/motion-react/motion/placement';
export type {
  Placement,
  Range,
  SurfaceAlignment,
} from '@carbon-labs/motion-react/motion/placement';

// react motion/selection/hooks
export {
  recentArrowDirection,
  setSelectionFont,
  useLatest,
  useSelectionEngine,
} from '@carbon-labs/motion-react/motion/selection';

// react motion/selection/lengthMotion
export {
  pitchAt,
  reachForLength,
  stretchForLength,
} from '@carbon-labs/motion-react/motion/selection';

// react motion/selection/style
export { resolveSelectionStyle } from '@carbon-labs/motion-react/motion/selection';
export type {
  ResolvedSelectionStyle,
  SelectionMotion,
  SelectionStyleProps,
} from '@carbon-labs/motion-react/motion/selection';

// react motion/selection/twins
export { registerTwin } from '@carbon-labs/motion-react/motion/selection';

// react motion/shadow
export type { SurfaceShadowOption } from '@carbon-labs/motion-react/motion/shadow';

// react motion/sideNavLeads
export { createLeads } from '@carbon-labs/motion-react/motion/sideNavLeads';
export type { Leads } from '@carbon-labs/motion-react/motion/sideNavLeads';

// react motion/toggleGesture
export { useStepGesture } from '@carbon-labs/motion-react/motion/toggleGesture';

// react motion/useTooltipTrigger
export {
  TooltipGroupContext,
  TooltipMotionContext,
  chain,
  mergeRefs,
  useTooltipLevel,
  useTooltipSurface,
  useTooltipTrigger,
} from '@carbon-labs/motion-react/motion/useTooltipTrigger';
export type {
  TooltipGroupValue,
  TooltipMotionValue,
  TooltipTriggerOptions,
  TooltipTriggerProps,
} from '@carbon-labs/motion-react/motion/useTooltipTrigger';
