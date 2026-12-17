# v12 browser matrix

Numeric probes for the places one browser engine, one accessibility setting or
one viewport shows a bug the default Chromium run does not: forced colors, the
motion level, a narrow phone, right to left, and the engines' feature gaps. It
runs against a v12 Storybook that is already serving. It never starts one,
installs no browser and is not part of any CI job: run it on demand.

```bash
yarn v12:matrix                          # every project whose browser is installed
yarn v12:matrix --project chromium-a11y  # one project (repeat the flag, or use commas)
yarn v12:matrix --list                   # the projects, and whether each can run here
yarn v12:matrix --verbose                # print known findings too
BASE_URL=http://localhost:6018 yarn v12:matrix
```

Other settings: `--workers <n>` (default 3), `MATRIX_TIMEOUT_MS` (a run that has
not finished in 20 minutes is stopped), `-- <playwright args>` (for example
`-- --grep v12-menu`; a partial run does not judge stale baseline entries).

`BASE_URL` defaults to `http://localhost:6018`, the v12 Storybook. When nothing
answers there, or the answer has no `v12-` stories, the run stops at once with a
message and exit code 2.

Results go to `tools/v12-browser-matrix/results/` (git-ignored): `report.json`
is the whole run (every finding, the new ones, the stale baseline pairs, run
time), `findings/` holds one file per story.

## What a probe is

Every probe reads a number: a computed border or outline, a duration, a rect, a
scroll width, a hue angle. None compares screenshots or hashes pixels. A probe
that fails reports the story, the context (theme, viewport, direction, ground),
the selector, the measured value and the threshold, as one line:

```text
chromium-a11y | v12-menu--default | forced-colors/edge-lost | v12-light 1440x900 ltr | span.cds-menu__frame | measured border 0px, outline none; default look draws a rgb(219, 220, 223) 0px 0px 0px 1px inset shadow | threshold a visible border or outline (>= 1px, not transparent)
```

Every story is opened with `data-motion-level="none"` on `<html>` and the
reduced-motion media query on before anything is measured, in v12 light and v12
dark only.

A finding is not a Playwright failure. The run collects them and judges the set
(next section). A test fails only when the harness cannot do its job: Storybook
shows its error screen for a story, a selector a story declares is missing.

## Projects

| Project         | Browser                                                                                                      | Context                                                                                                                     | Catches                                                                                           |
| --------------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `chromium-a11y` | Playwright's bundled Chromium (`channel: chromium`)                                                          | v12 light and dark; 1440x900 and 375x812; forced colors on; reduced motion on; left to right, and right to left at 1440x900 | forced-colors edges, motion-level leaks, narrow overflow, RTL, menus                              |
| `webkit`        | Playwright WebKit                                                                                            | v12 light and dark; 1440x900; left to right and right to left                                                               | layout, SVG and fallback gaps: `scroll-state()`, `round()`, stroke caps, clips                    |
| `firefox`       | Playwright Firefox, when a build is installed                                                                | the same as `webkit`                                                                                                        | the same; skipped with one line (and exit 0) when there is no build                               |
| `chrome-158`    | Real Google Chrome (`channel: chrome`); the version is printed, and a note says so when it is older than 158 | v12 light and dark; 1440x900; six grounds                                                                                   | a near-gray from a relative color or `color-mix` that loses its blue hue (Chrome 158's pink cast) |

### chromium-a11y: 24 stories, five probes

The sample is `A11Y_STORIES` in `src/stories.js`: AppShell (four stories),
TextArea, DataTable, Menu (opened), Button, Tabs, SideNav, Slider, Toggle,
ContentSwitcher, Card, ContainedList, TextInput, Select, NumberInput, JumpTo,
Notification, Modal and Tearsheet (opened).

| Probe                                   | Source                 | Measures                                                                                                                                                                                                  | Fails when                                                                                                                      |
| --------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `forced-colors/edge-lost`               | `src/forced-colors.js` | Every shown element's border sides, outline and hairline shadows with forced colors off, then on, in one page. A hairline shadow is a blur of at most 1px with a spread or offset of half a pixel or more | an element drew an edge in the default look and has no visible border or outline in forced colors (forced colors drops shadows) |
| `forced-colors/edge-covered`            | `src/forced-colors.js` | A hit test at three points along each forced border strip: which element is on top there                                                                                                                  | another painted layer (an opaque background) holds the point, its own box containing it by 0.75px or more                       |
| `forced-colors/edge-missing`            | `src/forced-colors.js` | A selector a story names in `edges` (for an edge a component paints only with a background color)                                                                                                         | the selector matches nothing, or has no visible border or outline                                                               |
| `motion-level/transition`, `/animation` | `src/motion-level.js`  | The computed `transition-duration` and `animation-duration` of every element and its `::before` and `::after`, hidden ones too                                                                            | a duration is over 1ms with `data-motion-level="none"` (the clock at `none` is 0; 1ms allows for rounding)                      |
| `overflow/horizontal`                   | `src/rtl-overflow.js`  | `scrollWidth` against `clientWidth` of the document, at 375 and in RTL                                                                                                                                    | the document scrolls sideways; the element reaching furthest is the selector                                                    |
| `overflow/covered`                      | `src/rtl-overflow.js`  | At the top of the page, a hit test at the center of every text block and control against each fixed or sticky bar anchored at the top and spanning most of the width                                      | the bar is on top of content that is not inside it                                                                              |
| `rtl/mirror`                            | `src/rtl-overflow.js`  | Up to 24 controls and headings (buttons, fields, tabs, headings, labels), their center left to right and right to left                                                                                    | a center is not at its mirror image about the viewport's middle, within 2px (a centered control is not judged)                  |
| `overlay/anchored`                      | `src/anchored.js`      | For a story that opens an overlay (Menu), the distance between the trigger's box and the panel's box                                                                                                      | the panel is more than 64px from its trigger                                                                                    |

Limits worth knowing: the forced-colors probe cannot see an edge a component
paints only with a background color (a 1px element used as a rule): name it in
`edges`. Its hit test cannot see a layer with `pointer-events: none`. The mirror
probe samples controls and headings, not every box.

### webkit and firefox: 12 stories, four probes

The sample is `ENGINE_STORIES` in `src/stories.js`: SideNav, JumpTo, TextArea,
Slider, AppShell (two rows), Tabs, Popover, Menu, Modal, Tearsheet, Notification
and Tooltip. Each is opened in v12 light and dark, left to right and right to
left, at 1440x900. The `firefox` project runs the same file; it needs a
Playwright Firefox build (a stock Firefox install does not work with Playwright)
and is skipped with a one-line message when there is none. Nothing is installed.

| Probe                  | Source                 | Measures                                                                                                                                                                                                   | Fails when                                                                                              |
| ---------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `engine/console-error` | `src/engine-probes.js` | Console and page errors from the story's load through its steps (a 404 for `/favicon.ico`, a stream cut off by navigation and a refused live-reload socket to `/storybook-server-channel` are not counted) | there is one                                                                                            |
| `engine/bounds`        | `src/engine-probes.js` | A declared element's rect against the viewport                                                                                                                                                             | it is missing, hidden, has no area, or lies outside the viewport (1px of rounding allowed)              |
| `engine/fallback`      | `src/engine-probes.js` | A declared computed value on an element or its pseudo-element                                                                                                                                              | it is `auto`, `none`, empty or transparent where a fallback sets one, or differs from the value it sets |
| `overflow/horizontal`  | `src/rtl-overflow.js`  | `scrollWidth` against `clientWidth`, in both directions                                                                                                                                                    | the page scrolls sideways                                                                               |
| `overlay/anchored`     | `src/anchored.js`      | Popover, Menu and Tooltip: the trigger's box to the panel's box                                                                                                                                            | the panel is more than 64px from its trigger                                                            |

What each row reads:

- SideNav, `@container scroll-state()` fallback: at 1440x420 the column
  overflows, so the foot is stuck, and `.sidenav__foot-edge` must compute
  `display: block` (by the container query where there is one, by SideNav's
  `data-stuck` attribute where there is not). The same row reads the `round()`
  marker's `inset-block-start` and `inset-inline-start`.
- JumpTo: the pill's `left` and `translate`, `round()` where known and a plain
  `calc()` before it elsewhere, must not compute `auto` or `none`.
- TextArea: the grip's strokes compute `stroke-linecap: round` and a stroke
  width.
- Slider: the line computes 2px high with a visible color.
- AppShell: row one is the workspace frame's rects. Row two is the page shell's
  mat clip. Every AppShell story is a container shell, and the mat belongs to
  the page shell, so row two switches the root's class from
  `cds-app-shell--container` to `cds-app-shell--page` in the page and reads the
  mat's `clip-path`, `box-shadow` and `content`. It checks that the engine
  parses those declarations, not the layout (the layout is not measured after
  the switch).
- Tabs, Popover, Menu, Modal, Tearsheet, Notification, Tooltip: rects against
  the viewport and no console error; the overlays also the anchored probe.

The report's notes list each engine's version and which CSS features it has
(`round()`, `scroll-state`, relative color, `color-mix`, anchor positioning).

### chrome-158: 12 stories, one probe on six grounds

In Chrome 158 a relative color that reads `h` off an origin that is not an
`oklch()` color, or a `color-mix` in a polar space, loses the hue of a
near-gray: the hue is missing and computes as 0 degrees, a pink. The v12 neutral
is the cool family (hue 262, chroma 0.004), so a fill that should be #eaebee
comes out as #eeeaeb (`docs/v12/grounds.md` has the measurements and the rule:
step in OKLab, mix in OKLab).

The sample is `HUE_STORIES` in `src/stories.js`: Field (TextInput), Button,
Slider, Toggle, ContentSwitcher, ShimmerText, AppShell, DataTable, Card, Modal
(opened), Tearsheet with its influencer (opened) and ContainedList with its
search band. Each is read in v12 light and dark, as it is (`native`) and on each
of the six grounds.

| Probe                             | Source             | Measures                                                                                                                                                                                                   | Fails when                                                                                                                   |
| --------------------------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `hue/pink-cast`, `hue/off-family` | `src/hue-check.js` | The computed color of every shown element and its `::before` and `::after`: background, text, borders, outline, SVG fill and stroke, box-shadow colors and gradient stops, as OKLCH, read from the browser | a near-gray (chroma 0.0008 to under 0.03) has a hue outside 255 to 275 degrees; within 20 of 0, or missing, is the pink cast |

How the hue is read, so the numbers can be checked. The probe takes the
browser's own computed value (`oklch()`, `oklab()`, `color(srgb ...)`, `rgb()`,
a missing channel as `none`), never a canvas readback, which rounds to 8 bits
and would lose the chroma of a near-gray. `src/color.js` converts it:

```text
linear sRGB -> LMS = M1 * rgb;  l', m', s' = cbrt(LMS)
OKLab (L, a, b) = M2 * (l', m', s')
OKLCH: C = hypot(a, b),  h = atan2(b, a) in degrees, 0 to 360 (missing hue: reported as none)
```

Display P3 is brought to linear sRGB first. Tests check it against the values in
`docs/v12/grounds.md` (#f9fafd reads hue 271.4, #0a0b0d 264.5, #eeeaeb 0). A
color with no chroma to speak of (under 0.0008: white, black, a neutral gray) or
a lot (0.03 and over: an accent) is not judged, nor a transparent one.

The six grounds are the page, a card, the contained list's band, a side panel, a
modal and a tearsheet's influencer. A stepped fill is computed from
`--cds-ground`, the fill of the surface it sits on, so the probe reads each
ground's value from the real surface (`src/grounds.js`; where the surface
publishes an expression, its computed background color) and sets it as
`--cds-ground` on `<body>`, then reads the story again. A surface inside the
story that publishes its own ground keeps it, and a fill that is a fixed token
for its surface (a field's) does not move: the report's notes say, per story and
theme, how many near-grays were judged as the story is and how many colors
change with the ground.

## known.json: the baseline

The components have real failures today, and the probes are not loosened to hide
them. `known.json` is the baseline of failures that reproduce today, a ratchet:

- a run **passes** when its findings are exactly the baseline;
- it **fails** when a finding is new (not in the baseline, or in a context the
  entry does not list);
- it **fails** when a baseline entry no longer reproduces: fix, then delete the
  entry, so the baseline only shrinks;
- an entry without a reason fails the run.

An entry has `project`, `story`, `probe`, `selector`, `contexts` (the theme,
viewport, direction and ground it reproduces in), `measured` (taken from the
first context, in sorted order) and `reason`, one line. A motion-level leak is
named by the selector that carries it, whatever story shows it, so its `story`
is `*` and each context starts with the story id.

A run of one project judges only that project's entries. A known finding whose
numeric severity gets worse (for example `80ms` to `800ms`, `5px` to `50px`, or
`399px` to `900px`) fails as `NEW` rather than matching the baseline.
`yarn v12:matrix --write-known` rewrites the entries of the projects it ran from
their findings, keeps the reasons already written, marks any new entry `TODO`,
and exits `1` whenever it writes a `TODO` until a reason is filled in. It
refuses `-- <playwright args>` (exit `2`) so a partial run cannot drop
unreproduced entries. Write a reason that says what is wrong, with the numbers;
never an entry for a probe that is flaky: fix the probe. A run twice in a row
finds the same set.

## Positive controls

Each project runs a `00 canary: positive control` test using `page.setContent`
so probes with empty baselines cannot go silently inert: `chrome-158` checks
that `colorSnapshot` + `judgeColors` detects a pink cast (`hue/pink-cast`),
`webkit`/`firefox` check `engine/fallback` and `engine/console-error`, and
`chromium-a11y` checks `overflow/covered`, `forced-colors/edge-covered`, and the
`forced-color-adjust: none` and bordered-parent inner-hairline skips. In
addition, each `chrome-158` story records a `hue/no-coverage` finding if zero
near-grays are judged or zero colors change across the six grounds.

## Declaring stories, and a story's own say

`src/stories.js` lists what each project samples, as data: story ids, the steps
a story needs before it shows what a probe measures
(`{ role: 'button', name: 'Open modal' }`), `edges`, `anchored` and `skip` (a
probe a story is left out of, with the reason in a comment). To add a story, add
a row.

A story can add to its row from its own parameters, without any edit here:

```ts
parameters: { v12: { matrix: { edges: ['.cds-rail'], skip: ['rtl'] } } }
// or, to leave the story out:
parameters: { v12: { matrix: false } }
```

The matrix reads `parameters.v12.matrix` where a story has it; no story or
component has one today.

## Browsers

Playwright pins one build per engine. When that build is not in
`~/Library/Caches/ms-playwright` but another revision of the same engine is, the
run uses it (`src/browsers.js`); nothing is downloaded. `--list` says which
projects can run on the machine. The run uses the Playwright version in the
lockfile; a build one or two revisions off its pin has worked, a much newer or
older one may not.

## Reusing the helpers

`src/story.js` opens a story settled and at once (`openStory`),
`src/page-helpers.js` puts `window.__mx` (selector names, visibility, alpha) in
the page, `src/findings.js` and `src/ratchet.js` are the report and the
baseline, and `src/color.js` reads a computed color as OKLab and OKLCH in Node.
A probe that samples pixels reuses these four; the ratchet's key and contexts
work for any probe.

## Cadence

On demand: before a release, after a change to motion tokens, forced-colors or
RTL styling, or when a browser version moves. It is not a CI job and not in any
gate: a project would need a long record of runs with no spurious failure first.
A full run is a minute or two against a running Storybook.
