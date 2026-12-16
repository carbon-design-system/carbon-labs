# @carbon-labs/v12-motion

The one place v12 components get motion from. It re-exports carbon-motion's
tokens, reduced-motion helpers, primitives and motion layer, and a Sass module
with Carbon's motion names at carbon-motion's values.

carbon-motion comes from npm, as four packages in this package's `dependencies`:
`@carbon-labs/motion-core` and `@carbon-labs/motion-react` behind the root
entry, and `@carbon-labs/motion-charts` and `@carbon-labs/motion-gpu`, each
behind an entry of its own. The package is `private` and `draft`, so it is never
published.

## Rule

v12 components import motion from this package only, never from
`@carbon-labs/motion-*`, `@carbon/motion` or `@carbon/styles/scss/motion`, and
never write a duration, an easing or a transition value.

## JavaScript

```ts
import {
  motionTokens,
  usePrefersReducedMotion,
  attachRollover,
} from '@carbon-labs/v12-motion';
```

`src/index.ts` lists every export with its source. The list grows with each
component that is carried over.

One value is the lane's own, not carbon-motion's: `MULTI_BODY_CAP`
(`src/caps.ts`), the slowest step a motion of more than one body takes, on
carbon-motion's tokens. Disclosure and the charts both time by it.

`@carbon-labs/v12-motion/selection` is carbon-motion's selection layer whole
(`src/selection.ts`), for a component that re-exports it with `export *`; from
the root that would re-export the whole seam.

## The motion signal

A script animation (`element.animate`) raises no event, so something placed from
an element, such as a menu on its trigger, can't see it start. The seam adds a
signal for it (`src/motion-signal.ts`, this package's own):

```ts
import { signalMotion, watchMotion } from '@carbon-labs/v12-motion';

// An element starts moving or resizing until `settled`:
signalMotion(el, animation.finished);

// Each element that starts moving under `document`, until `stop()`:
const stop = watchMotion(document, (moving, settled) => {});
```

- `signalMotion` dispatches a bubbling `cds-motion-signal` event
  (`MOTION_SIGNAL`, detail `{ settled }`) on the moving element.
- `watchMotion` captures it at the root, and also reads carbon-motion's
  `layouttransactionstart` as the same signal, so every layout transaction
  (`beginLayout`, `animateLayout`, a reflow, the disclosure) counts.
- The seam's `playContentSwap`, `playPaneContent` and `attachStack` are
  carbon-motion's, sending the signal for the elements they move. A stack
  signals its root when an arrival, a leave or a reflow starts its items moving,
  its own reflows included, and only while something watches: with no watcher it
  adds no observer.
- Every signal settles: a helper's waits on running animations only (a paused
  one never finishes), at most twice the longest one's time left, and a
  watcher's copy settles within a fixed cap whatever it was sent with.
- carbon-motion's `layouttransactionstart` isn't composed: a transaction inside
  a shadow root isn't seen from outside it.
- The floating surfaces (Popover, Menu, the Dropdown list, DatePickerV2's
  calendar) watch only while open, and read their anchor once a frame until the
  motion settles when the moving element holds the anchor or comes before it in
  the document.

## Chart motion

```ts
import {
  createFillLayer,
  revealSchedule,
} from '@carbon-labs/v12-motion/charts';
import { createBandFill, createCpuBandFill } from '@carbon-labs/v12-motion/gpu';
```

`@carbon-labs/v12-motion/charts` is carbon-motion's chart motion whole
(`src/charts.ts`): the chart binding, the reveal's schedule, the fill layer, the
frame driver and the chart's motion level. `@carbon-labs/v12-motion/gpu` is its
fill surfaces whole (`src/gpu.ts`): the textured fill on WebGL and on a 2D
canvas, and the shapes both take.

The chart entry loads ECharts, which this package takes as an optional peer
(`echarts` and `zrender`, 6.1.x): a package that imports either entry lists both
as its own peers, so a page holds one copy and one registry. The root entry
imports neither entry, and a test walks its import graph to prove it, so a
component that isn't a chart never loads ECharts.

## Sass

```scss
// before
@use '@carbon/styles/scss/motion' as *;
// after
@use '@carbon-labs/v12-motion/scss' as *;
```

The module gives `$duration-*`, `$easings`, `motion($name, $mode)` and
`surface($map)` with the same names as Carbon's, at carbon-motion's values. A
component that switches is retimed: each changed value is reviewed.

`@carbon-labs/v12-motion/scss/tokens` gives carbon-motion's generated tokens
under their own names, for shared styles (`@carbon-labs/v12-styles`).

## CSS

`@carbon-labs/v12-motion/tokens.css` is carbon-motion's runtime token layer:
every `--cds-motion-*` property the v12 stylesheets read. A page that shows v12
components loads it once; the v12 Storybook does, through the workbench.

## Scripts

- `yarn build`: type-checks the seam, emits `es/` (with `tokens.css`) and copies
  the Sass modules to `scss/`.
- `yarn test`: checks that the exports resolve, that the root entry loads no
  chart package, and that the Sass module compiles to carbon-motion's values.

## Known gaps

- The Sass module forwards `@carbon-labs/motion-core/scss/carbon-names` and
  `generated/tokens` by their file paths in the package, because Sass load paths
  do not read package `exports`.
