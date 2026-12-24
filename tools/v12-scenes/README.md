# v12 scenes

Three tiers on the built v12 Storybook, in Playwright's bundled Chromium:

- **load**: every story of the components a change touches loads with no console
  or page error, each `Matrix` story renders in v12 light and v12 dark, and the
  components' accessibility checks pass.
- **behaviors**: components driven in realistic hosts while every frame is
  sampled, then checked against the house motion rules.
- **budgets**: runtime counts for every story at rest and for a set of
  interactions, against the limits in `budgets.json` (a full run by hand).

Build the Storybook first
(`yarn workspace @carbon-labs/react storybook:build:v12`) and install the
browser once
(`yarn workspace @carbon-labs/v12-scenes playwright install chromium`; when that
build is missing, the behavior tier takes the newest Chromium Playwright has
installed).

## The accessibility checks

`src/a11y.js` lists them, per component and story; the load tier runs a
component's with its stories. Each runs on its story in the built Storybook, in
the Storybook's theme or in each of its `themes`:

```js
{
  id: 'keyboard-shortcut/default', // <component>/<what>
  component: 'KeyboardShortcut',   // the component's folder
  story: 'default',                // the story's id after `--`
  checks: [
    ['noViolations'],
    ['tabSkips', { selector: 'kbd.cds--keyboard-shortcut' }],
  ],
}
```

- `noViolations`: axe-core finds no WCAG 2.0 or 2.1 A or AA violation on the
  page. Text whose contrast axe-core can't decide (pseudo-element content,
  glyphs) is listed in the output and as an annotation, and does not fail:
  contrast is not covered by axe for that text, which is KeyboardShortcut's
  glyph keys.
- `ariaSnapshot`: an element's accessibility tree matches a snapshot.
- `attribute`, `visible`: an element has an attribute's value; it is visible.
- `selectionBarKeepsToRow`: a table's one-line selection bar, at each of
  `widths`, runs neither above its toolbar row nor over the column header row,
  and its actions sit clear of its outline. `args` opens the story with them,
  and `has` is what they draw.
- `tabFocuses`, `tabSkips`: the first Tab focuses an element; it focuses neither
  an element nor anything in it.
- `selectionBarFits`: with two rows of a table selected at each of `widths`, and
  again with the bar open while the page is resized through them, the selection
  bar covers no part of the column header row and leaves no gap over it, runs no
  higher than the toolbar row, none of its actions runs past its edge, a divider
  is hidden where the actions beside it are on different lines and only there,
  and cleared, the table is back where it was.

An element is a `role` with its accessible `name`, or a `selector`.

## The behavior tier

```
yarn v12:scenes --behaviors                      # every scenario
yarn v12:scenes --behaviors --components SidePanel,Modal
yarn v12:scenes --behaviors --rotate 4 --base origin/main --out <dir>
yarn v12:scenes --behaviors --list               # the runs, without running
```

`--rotate n` takes the next n components in turn (the place is kept in
`results/behaviors-rotation.json`, or `--rotation <file>`) and every component
the commits since `--base` touched. `--load` runs the load tier as well;
`--themes light,dark` runs every scenario in those themes; `--workers`
(default 2) sets how many runs go at once.

It writes `<out>/behaviors.json` (default `results/behaviors`):

```
{ ref, startedAt, ms,
  runs: [{ component, host, args, theme, reduced, dir, scenario, ms,
           status: 'pass' | 'fail' | 'known', known?,
           violations: [{ invariant, frame, detail, known?, paint? }],
           evidence: [paths relative to <out>] }] }
```

A failed run leaves `evidence/<run>/samples.json` (every frame's boxes, the
actions' marks, the long frames) and `sheet.png`, the frames that broke a rule.
`frame` is a sample's index, or, with `paint`, a compositor frame's. The command
exits 1 when a run fails; `known` runs do not fail it.

### How a run works

The hosts are the `V12/Scenes` stories (`packages/react/src/v12/scenes`): an app
shell with an inset workspace and a side nav, the same flush, a Scroller of long
content, and a page the window scrolls. Their arguments pick the component
(`subject`) and what it takes (`frame`, `size`, `placement`, `at`, `variant`,
`open`); `window.__scene.set()` changes its state in the same task. Right to
left is the `dir` global, the theme the theme global, reduced motion the
browser's.

Each run opens its scene at 1440 by 900, two device pixels to the pixel, starts
the sampler (`src/sampler.js`) and plays the actions. Every animation frame the
sampler records the tracked boxes (less an `inset()` clip), their opacity with
their ancestors', transform, clip and mask, the scroll and the time, with the
browser's long animation frames. A scenario with `paint` also records the
compositor's frames, which show a scroll before the page's script has run for
it.

### Adding a scenario

Add an entry to `src/scenarios.js`:

```js
{
  id: 'tabs/select',               // <component>/<what>
  component: 'Tabs',               // the lane folder
  host: 'page-scroll',             // inset-shell, flush-shell, in-scroller, page-scroll
  args: { subject: 'tabs' },
  track: { marker: '.sel__indicator', list: '[role=tablist]' },
  actions: [{ do: 'set', name: 'select', state: { index: 2 } }],
  checks: [
    ['staysInside', { el: 'marker', container: 'list' }],
    ['continuous', { el: 'marker', edge: 'start', maxStep: 'auto' }],
  ],
  reducedChecks: [['reducedPath', { el: 'marker' }]],
}
```

- **Actions** (`src/behaviors.js`): `set` (a scene state), `turn` (there, and
  back at `at` of the way there's measured clock, 0.45 by default), `repeat`
  (states a third of a clock apart), `wheel` (steps, over a tracked box),
  `theme`, `hover` (along a selector's matches), `click`, `wait`. `setup` steps
  run before sampling: `scrollTo`, `set`, `click`.
- **Invariants** (`src/invariants.js`, pure, unit-tested): `gapHolds`,
  `continuous`, `nothingAbove`, `notCollapsed`, `arriveTogether`, `staysInside`,
  `wholePixels`, `noLongFrames`, `reducedPath`, `still`, `scrollOneWay`,
  `flips`, `holdsPlace`. Edges take `start` and `end`. Any check takes `from`
  and `until` (action names). Every run also checks that each tracked name was
  found in some frame (`tracked`), since the invariants skip the frames a box is
  missing from. `noLongFrames` judges a frame's blocking work plus the 50ms each
  long task may take, not its length, so a loaded machine does not fail it, and
  leaves out frames that ended before the run began (the story's load).
  `reducedPath` takes `delayMs`, a documented wait before a change (a tooltip's
  leave delay), which is not counted as motion.
- **Known**: a behavior the lane does not have yet carries `known` (on the
  scenario, or on one check), in words that name the behavior. Its runs report
  `known` until they pass; then take the mark off. `known` covers only the
  rules: a run that did not run, did not load clean, did not settle or did not
  find a tracked element fails.
- A new subject goes in the scene stories' `subjects.tsx`, rendering from the
  scene's state.

## The budget tier

```
yarn v12:scenes --budgets                        # every story, every probe
yarn v12:scenes --budgets --components Modal,Tabs
yarn v12:scenes --behaviors --budgets            # both tiers on every story
```

This tier is run by hand. A scheduled run is not included.

Each story opens in a fresh page with counters added before it loads
(`src/budgets/instrument.js`). `--workers` (default 4 for this tier) sets how
many browsers run at once; each runs one page at a time. It writes
`<out>/budgets.json` (default `results/budgets`): the baseline, every check with
its value, limit and status, and the raw rows. It exits 1 when a count is over
its limit or a time is over its `fail` limit.

### What it measures

- **At rest** (every v12 story, after 1.5 s, over 2 s): the component's
  frame-loop (`requestAnimationFrame`) calls and the page's layouts per second,
  each the lowest of four half-second slices, so a one-off late effect does not
  count and a loop or an animation does; and, for the first story of each
  component, live ResizeObservers and MutationObservers over the lowest of the
  `baseline` stories. Page-level stories (`pageLevel`) have their own observer
  limits.
- **Probes** (`src/budgets/probes.js`): `hover` (component layout reads per
  pointer move; renders, for text-only lists), `typing` (component forced
  layouts per key, the lower of two runs, since a key forces a layout only when
  no frame lands between it and the read) and `overlay` (open, close, open,
  close: forced layouts, component reads and commits per open; window listeners
  while closed, over the baseline, with their event types in `detail`; the live
  observer and listener counts after the second close must equal the first).
- **Times** (overlays, one at a time after the rest): the first open's
  main-thread time; at 4x CPU, the open's longest frame script and how late its
  animations finish against their declared time. A time over its warning is
  measured once more on a fresh page and the lower value kept.

A read or forced layout is the component's unless one of its first four stack
frames is the Storybook preview's (its runtime, the addons, the a11y checker,
the workbench), found from the built Storybook's source maps. The preview reads
layout on every pointer move, so counting its reads would inflate hover counts
many times over.

### The budgets file

```
{ baseline: [story ids], pageLevel: [titles],
  rest: { settleMs, windowMs, slices },
  counts: { <metric>: limit | { component, page } },
  minimums: { <metric>: floor },
  times: { <metric>: { warn, fail? } },
  allowances: [{ target, metric, max, intermittent?, reason }] }
```

Counts are hard limits; times only warn unless they pass `fail`. An allowance
lets one story (its id) or probe (its id) go up to `max` for one count: the
value measured when it was added (a rate that runs every frame takes 61, the
frame rate and one frame of jitter). Its `reason` says what the component does
that costs it, in plain words. A new regression past `max` fails. When a count
falls within the budget again the run reports the allowance as stale; take it
out. An `intermittent` allowance, for a count that some runs measure at 0, is
not reported stale. To add a probe, add an entry to `src/budgets/probes.js`. An
overlay probe names the surface its open must show (`opened`, a selector for its
dialog, menu, listbox, tooltip or toast); `overlay.opened` is 1 when both opens
made more of it visible, and the `minimums` entry in the file makes 0 a failure.

A run fails, before measuring, when a probe's story is not in the built
Storybook (a full run only: with `--components`, a probe whose story is outside
the selection is left out) and when `--components` matches no story.

The run stops before measuring when the build has no `sb-preview/runtime.js`,
when fewer than a quarter of its chunks have usable source maps, or when the
a11y engine's (axe-core) chunk has none: the preview's calls would count as the
component's.

### Known limits

- The counters see a listener go when `removeEventListener` is called. One
  removed by `{ once: true }` after it fires, or by an `AbortSignal`, still
  counts as live.
- Chunks whose maps the minifier emptied count as the component's: the main
  chunk, which holds the workbench decorator, and the large vendor chunk, which
  holds the a11y addons' glue (the engine itself is mapped).
- Attribution has a depth: `OWNER_FRAMES = 4` in `src/budgets/owners.js`. A call
  whose first four stack frames include a preview frame is the preview's, so a
  component call routed through a preview-mapped helper (a wrapper in the
  Storybook runtime or an addon) is not counted against the component.
- Collected but not judged: document listeners at rest, window listeners at rest
  for stories that are not overlay probes (an overlay's are judged while
  closed), reads and commits while typing, commits on hover (hover judges reads
  per move, and renders for text-only lists), and `setTimeout` or `setInterval`
  loops, unless they force a layout (the rest check sees them only as layouts).
