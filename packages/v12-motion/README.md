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
carbon-motion's tokens. The charts time by it.

`@carbon-labs/v12-motion/selection` is carbon-motion's selection layer whole
(`src/selection.ts`), for a component that re-exports it with `export *`; from
the root that would re-export the whole seam.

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
(`echarts` and `zrender`, 6.1.x): a package that imports the chart entry lists
both as its own peers, so a page holds one copy and one registry. The gpu entry
needs neither. The root entry imports neither entry, and a test walks its import
graph to prove it, so a component that isn't a chart never loads ECharts.

Both entries depend on `@carbon-labs/motion-core` `^0.1.3`, which installs
nested under them while the root keeps 0.1.1. The two copies each hold their own
draft state, so `applyDraft` and `getDraft` from the root do not retune the
chart entries' durations. The motion level reaches both through the document.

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
