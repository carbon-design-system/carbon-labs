# Grounds and steps

A static fill (a track, a quiet surface, a selected tint, an outline, a divider)
is a fixed token tuned for one ground, and on another ground it can vanish. In
the v12 themes each surface that paints a fill publishes it as the ground
(`--cds-ground`), and a static fill inside it is a named step off that ground
(`packages/v12-styles/src/styles/_ground.scss`). Grounds and steps apply where
the nearest theme scope is v12 light or v12 dark. Where it is white, g10, g90 or
g100, nested in a v12 page or not, the fixed tokens stay, with relative color or
without; a v12 zone in a v11 page steps.

This page describes the ground API (`_ground.scss` and `_grounds.scss`) and the
values the partials set. Components adopt it in later changes. On main today the
AppShell chrome and the charts' hover marks use grounds and steps, and the field
fill that `fields-on-surface` emits reaches the fields on a Card, a Tile, a
Popover, an OptionsTile and the AppShell lift surface. Every other component
keeps its fixed tokens until it takes the API. Where a section below names a
component, it is one that does so today, or the section says what the API gives
a component that adopts it.

## The scale

Each step is a contrast ratio against its ground, the same on every ground. The
ratios come from the scale tuned on the v12 light page base (#f9fafd): 4.5, 6.5
and 8 OKLCH lightness × 100 off it (the 6.5 is the midpoint of the two middle
steps, 6 and 7, merged into one).

| Step     | Ratio | For                                    |
| -------- | ----- | -------------------------------------- |
| quiet    | 1.14  | a track, a quiet surface, a raised row |
| standard | 1.22  | a selected tint                        |
| strong   | 1.22  | an off toggle (an alias of standard)   |
| line     | 1.27  | a divider, a rule, an outline          |

`strong` is an alias of `standard`: both are 1.22, and the name stays for
compatibility (`--cds-step-standard` and `--cds-step-strong` both default to
1.22, and `ground.step(standard)` and `ground.step(strong)` both work), so a
fill can be moved on its own later. The ladder is 1.14, 1.22 and 1.27.

The secondary fill, a control's fill, is not on the ladder. It has its own step,
`--cds-step-secondary`: 1.35:1 off the ground (`ground.step(secondary)`), and
its hover token another 1.16:1 off that rest fill (`--cds-step-secondary-hover`,
`ground.step(secondary-hover, <the rest fill>)`; see "The secondary fill" for
the hover the page reads). At the ladder's 1.22 a secondary button would read
washed out on a dark card and a gray tag all but vanish on a selected tint; at
1.35 the tag stays 1.10:1 or more off one. It is the one fill above the line: a
control, not a fill inside a surface.

## The rules

- A step solves its OKLCH lightness on the ground, keeping its chroma and hue.
  For a near-neutral ground Y = L³, so ratio r gives L' = cbrt(r · (L³ + 0.05) −
  0.05) lighter and L' = cbrt((L³ + 0.05) / r − 0.05) darker, clamped to 0
  and 1. Where a ratio can't be reached, the fill takes the furthest step.
- The lightness is solved in OKLab, off the ground's `a` and `b`
  (`oklab(from <ground> L' a b)`), never as `oklch(from <ground> L' c h)`. `a`
  and `b` are the same chroma and hue, read the same way in every browser
  tested. Chrome 158 reads `h` as `none` (hue 0, a pink) in
  `oklch(from <origin> l c h)` for an origin that is not an `oklch()` color and
  has chroma up to about 0.02 (lost at a hex chroma of 0.0195, kept from 0.025
  to 0.03; measured at L 0.2, 0.6 and 0.95, for origins written as hex, rgb(),
  color(srgb), color-mix(in srgb) and var()); an `oklch()` origin keeps its hue,
  and `lch(from)` and `hsl(from)` were not affected there. The v12 neutral's
  chroma is 0.004, so `#f9fafd` stepped to `#eeeaeb` rather than `#eaebee`. A
  test lists every relative color in v12 that reads `h` off an origin that is
  not an `oklch()` literal, so a new one has to be added on purpose; the tonal
  looks that do are correct in Chrome 158 only because `--tonal-c` and
  `--tonal-h` (written from the computed background, read as OKLab) override the
  fallback.
- The same loss hits a `color-mix` in a polar space (`in oklch`, `lch`, `hsl`,
  `hwb`): a plain hex or rgb() input of chroma up to about 0.0198 reads its hue
  as `none`, so a mix of two near-grays comes out at hue 0, a pink, in Chrome
  158 (a mix of the shimmer band's ink toward the cool page, say) while WebKit
  keeps the cool hue. Mix near-grays `in oklab`, which keeps their `a` and `b`.
  The guard test fails a polar `color-mix` unless every input is an `oklch()`
  literal of chroma 0.04 or more (or `transparent`), or the line above it
  carries `/* oklch-ok: reason */` (one mix per comment, a block comment, the
  reason after the colon). An allow-list entry for a relative color never covers
  a mix; a file is exempted only by an entry with `mixes: true`, with its
  reason.
- A step keeps the ground's hue and chroma. Where the ground has none to keep (a
  band of white or #161616, say), a step can take the gray family's instead
  (`step(quiet, $ground, $family: true)`; see "The gray family"), so the fill is
  one of the family's grays and not a neutral among them.
- A surface that publishes a ground makes everything inside it step off that
  ground. That holds for a stepped ground too: a track on a stepped surface
  steps off that surface, not the one under it (see "Who publishes a ground").
- A step goes toward the ink: darker on light, lighter on dark. A field or a
  well steps away from the ink, and toward it where the ratio can't be reached
  that way. A raised element on a track (a lift) steps lighter on both themes.
- A line is the strongest step of the ladder, so it stays above every fill
  inside a surface (a track, a field, a selected tint, an off toggle). The
  secondary fill is a control's, not one of those.
- A hairline round a selector's own fill is the line step off that fill, toward
  the ink, for either fill. It reads as an edge on every ground, so an outlined
  selector stays distinct from a tonal one.
- A fixed color can be floored at a step (`ground.step-floor(line, $token)`):
  the step where the token sits nearer the ground than the step does, and the
  token itself, unchanged, where it is already that far or further, so it only
  ever moves a fill away from its ground, never toward it. A relative color has
  one origin, so the ground's lightness and the token's are carried into it
  together (each in a channel of a mix in OKLab, halved), the step is solved on
  the first, and the farther toward the ink (`--cds-step-dir`) of the two is
  kept on the token's own `a` and `b`.
- The color is mapped into Display P3, then into sRGB.
- Each value sits after today's fixed token, inside an `@supports` for relative
  color and `pow()`. A browser without them sees no change.
- A field's fill is the inset quiet step off its ground (toward the ink for a
  band ground). Its edge keeps the fields' own rule: the step on the palette's
  half-step ladder nearest to 1.40:1 against that fill (hover and press: 2.0 and
  3.0). A read-only field has no fill, so its edge is the line step off the
  ground.
- Hover and press already step off what they sit on and are unchanged.

## Who publishes a ground

- **Once for the page** (`styles/_grounds.scss`): each theme scope sets
  `--cds-ground-on` (1 for v12, 0 for v11), which a style query reads to switch
  the steps on, and each v12 scope publishes its base. No component stylesheet
  imports it on main yet, so a page that wants steps imports it once. Without
  it, or without style queries, every fill keeps its fixed value. Carbon's
  second layer zone publishes layer-01, and the third publishes layer-02.
- **A surface that paints a fill** publishes it as the ground for what is inside
  (`ground.ground(...)`; the fixed fill stays as the fallback). The AppShell
  does so for its chrome and its canvas (see "The AppShell chrome"), and the
  Popover for its content (a toggletip's too). A surface that sits in a layer
  zone but paints a fill the zone doesn't should publish the fill it paints, not
  the zone's ground, so a rule or a divider on it is the line step off its own
  fill.
- **In its own stylesheet**, the modal, the tearsheet (and its influencer) and
  the side panel each publish the fill they paint, so a field, a divider or a
  track inside steps off it. A tearsheet's influencer paints the quiet step off
  the tearsheet and publishes that, so a track in it steps off the influencer,
  not off the tearsheet's fixed ground (where it was level with the influencer's
  fill, 1.00:1 in both themes).
- **A surface that steps its own ground** (a quiet band inside a card, say)
  publishes the stepped fill for what is inside, a stepped ground included. A
  custom property can't read its own inherited value, so a stepped ground (a
  track, a code well) can't step off `--cds-ground` and publish it there too: it
  steps off `--cds-ground-step-from`, the ground it sits on, which every fixed
  ground publishes (as it does `--cds-ground-base`, the nearest fixed ground)
  and which the stepped surface sets to its own fill
  (`ground.ground(quiet, $fallback, $nested: true)`). The surface itself steps
  off the fixed base, as it can't read its own. Stepped grounds nested more than
  one deep still step off the one above the outer stepped ground. A consumer
  that sets `--cds-ground` and `--cds-ground-base` by hand must set
  `--cds-ground-step-from` next to them, or its tracks and code wells step off
  the page ground.
- **A track** that paints a fill (a selection track) is a ground of its own, so
  what sits on it, a selector or a divider, steps off the track. A frame that
  paints no track publishes none.
- **The code snippet's well**, for the code and the buttons in it.

## What takes it today

The AppShell's chrome and canvas, a code snippet's well, the jobs tray's frame
rule, a progress step's line, and the charts' hover marks, use grounds and
steps. `fields-on-surface` emits the field fill, stepped off the ground, and the
field edges for the surfaces that include it (Card, Tile, Popover, OptionsTile,
the AppShell lift surface). Beyond them:

- the content switcher's track (`SelectionKit`) is the quiet step off the ground
  it sits on, a ground of its own, so its tonal selector (the standard step, off
  the track) and its outlined selector (a lift off the track: quiet for the
  default fill, standard for the full one; its hairline the line step off that
  fill) step off it; a ghost switcher paints no track and publishes none, and
  without relative color the fixed track and selectors stay;
- the Popover publishes the fill its frame paints as the ground, so a divider
  inside it is the line step off that fill; the frame's own edge keeps its fixed
  token;
- the toggle's off track is the strong step, its tonal look the strong step
  re-hued, and its read-only hairline the line step;
- the slider's track and read-only bar are the strong step, its disabled fill
  the secondary step off that track, and its line is floored at the line step
  (see "The slider's line");
- the gray tag's fill is the secondary step, the selectable tag's outline the
  line step, and a tag set's "View all tags" rule the line step;
- the icon-only secondary button (IconButton) takes the text secondary's quiet
  fill and the secondary step;
- the contained list's header and search band are grounds that their field steps
  off toward the ink, and its band hairline and item rules are the line step; a
  structured list's row rule is the line step;
- a divider in a card, a tile and an options tile is the line step off the fill
  each publishes;
- the modal, the tearsheet and the side panel: their fields and dividers step
  off the fill each paints, and their frames' hairlines, and the notifications
  panel's, are the line step off that fill.

Button reads the quiet secondary fill as a fixed token. The other selection
tracks, data tables, fields and the other components keep their fixed fills and
hairlines; each takes the steps in the change that adopts the API.

The code well (a code snippet's, single, multi and inline) is the quiet step off
its ground, away from the ink as a field is, and toward it where the ground
leaves no room, as the v12 dark page: darker on the light page, card and modal,
lighter on the dark page, darker again on a dark card or modal. The fixed fill
is 1.04 to 1.33:1 off its ground. The copy button's hover and press, and the
inline snippet's hover, step off the well as before.

## The gray family

Every v12 gray is a color of one hue and one chroma, OKLCH hue 262 and chroma
0.004: the page, the cards, the modals, the fields and their edges. They are
named once, in the ground module (`styles/_ground.scss`):

```scss
$family-hue: 262deg !default;
$family-chroma: 0.004 !default;
```

A different gray is a change of these two values: configure them where the
ground module first loads
(`@use '@carbon-labs/v12-styles/scss/ground' with ($family-hue: 60deg, $family-chroma: 0.006)`),
or change the defaults. What is written from them, so that it follows:

- the field edge tokens, 18 in `_surface.scss` and 6 in `_field-fill.scss`, each
  `ground.family(<lightness>)`: `oklch(82.66% 0.004 262deg)` with the numbers
  filled in (the compiled CSS is the same as the literals);
- a band ground's field, whose `a` and `b` are the family's
  (`ground.family-a()`, `ground.family-b()`: chroma × cos hue and chroma × sin
  hue, to six places; for 262deg and 0.004, -0.000557 and -0.003961). It is the
  only fill that reads them: every other step reads the ground's own `a` and
  `b`, so it follows the ground it is on. The step functions take the option
  (`step`, `inset-step`, `lift-step` and `fill` take a `$family` argument, false
  by default), and `fields-on-ground` takes it as its own switch (`$family`,
  false by default, for a field on a neutral ground with no chroma to carry,
  with `$toward-ink` for a band). A hue written without a unit is degrees, as in
  `oklch()`; another unit is an error.

What does not follow, and has to be regenerated by hand for a new gray (the
guard test, `__tests__/family.test.ts`, lists what is allowed to stay):

- the grounds' fixed bases and every fixed value that is a tinted-gray hex: the
  page (#f9fafd, #0a0b0d: `--cds-background`), the card and modal fills
  (#f4f5f8, #1c1d1f, #242527), the fixed field fills (#eaebee, #1a1b1d), the
  rule and divider, the raised, code, track and secondary fills and the off
  toggle's steps. That is about 40 hex literals, 27 distinct, in `_surface.scss`
  (39 and 27 at a chroma threshold of 0.0015; the number depends on the
  threshold), and the page bases again in the contextual bar's inverse zone. A
  hex is the family at one lightness rounded to 8 bits a channel; at chroma
  0.004 that rounding moves the hue, so they are not a function of the two
  values: the light grays read hue about 271.4 as hexes, the dark page and card
  about 264.5, and the dark card's and modal's fields (#0e0f10, #191a1b) about
  248 as 8-bit hexes, while the same grays read about 264.5 as the computed
  floats the browser keeps (it is the same gray at 8 bits). They are also the
  fixed fallbacks a browser without relative color keeps;
- the generated v12 themes in the Storybook
  (`packages/react/.storybook/v12-themes`: the layers, text, fields, borders and
  the rest, from Carbon's themes.json by `generate.mjs`), the proposal tokens
  (`packages/react/.storybook/proposals.scss`, generated from the components'
  `proposals/tokens.json`), which write 0.004 and 262 (and the tinted 0.016) as
  literals, and the Figma snapshot of the tokens (`figma-sync/tokens.code.json`,
  written by `yarn v12:figma`). These are generated or hand-kept, listed in the
  guard test, and not yet driven by the source;
- the chart palette's copy, `V12_NEUTRAL` in `Charts/components/color.ts`, which
  the test holds equal to the source;
- the AI tone's blue (`oklch(19% 0.0881 262.03deg)`), a color set of its own.

Neutral by design, with no hue or chroma to move: a band of white or #161616
(Carbon's `$layer-background`), the ink (text and icons), the lift step's white,
the off knob's white and black. A band's field is the one fill made from a
neutral, so it takes the family explicitly; a ground that carries chroma needs
nothing, since a step keeps the ground's own.

## Fields

A field's fill is the inset quiet step off the ground it sits on
(`fields-on-ground`, `styles/_surface.scss`): 1.14:1, away from the ink where
the ratio can be reached that way and toward it past that. It is darker on the
light page, on a light card and on a light modal (white would leave 1.09:1),
lighter on the dark page and on a light influencer panel, and darker on a dark
card, a dark modal and a dark influencer. A band ground is the one whose field
steps toward the ink (see below): darker on the light band, lighter on the dark
one. The edge is the step on the half-step ladder nearest 1.40:1 against that
fill, and its hover and press the steps nearest 2.0 and 3.0:1, so each state
still steps off the one before. A ghost frame and a disabled field keep their
own rules, and an error's and a focus edge keep their tokens.

`fields-on-surface` emits the fill (`--cds-field-fill`) and the edges
(`--cds-field-edge`, `-hover` and `-press`) for a surface, stepped off its
ground. On main the surfaces that include it are the Card, Tile, Popover,
OptionsTile and the AppShell lift surface, and the fields on them take the
stepped fill; the field components read the edge tokens as they adopt the API.
Rest, hover and press measure the same on every ground.

Each ground names its fill (the fixed fill stays as the fallback) and its edges
(`--cds-surface-field-edge`, `--cds-surface-influencer-field-edge` and
`--cds-surface-band-field-edge`, each with `-hover` and `-press`, in the v12
neutral at the step's OKLCH lightness). The page's fill and edges are fixed
tokens, since its ground never changes:

| Ground                          | Light fill | Light edges (rest · hover · press) | Dark fill | Dark edges (rest · hover · press) |
| ------------------------------- | ---------- | ---------------------------------- | --------- | --------------------------------- |
| Page                            | #eaebee    | gray 30 · 40 · 50                  | #1a1b1d   | gray 80–90 · 70–80 · 60–70        |
| Card, tile, side panel, popover | #e5e6e9    | gray 30 · 40 · 50–60               | #0e0f10   | gray 80–90 · 70–80 · 60–70        |
| Modal, tearsheet                | #e5e6e9    | gray 30 · 40 · 50–60               | #191a1b   | gray 80–90 · 70–80 · 60–70        |
| A tearsheet's influencer        | #f4f5f8    | gray 20–30 · 30–40 · 50            | #242527   | gray 80 · 70 · 60                 |
| A band (white, #161616)         | #eff0f3    | gray 20–30 · 40 · 50               | #212224   | gray 80 · 70 · 60                 |

The dark page's rest edge stays gray 80–90, 1.30:1 off its field (gray 80 is
1.49, a tie within 0.005:1 of the distance from 1.40), because a v11 zone in a
v12 dark page inherits the page's edge and stays unchanged. The text on a field
stays above 12:1 on every ground (12.9 to 17.3). The placeholder is 2.5 to 3.6:1
on the fill.

A band (Carbon's `$layer-background`: white, #161616) is a ground, so a field in
it steps off the band and not off the page, and it steps toward the ink, so that
it reads as part of the band: #eff0f3 on the light band and #212224 on the dark
band. Each is the lightness the neutral step gave (#f0f0f0 on white, what the
inset step gave, as white leaves no room above; #222222 on #161616; the inset
step gave #030303), in the gray family. The band is a pure neutral, so a step
off it has no chroma or hue to carry, and the field was the one neutral gray
among the family's fills (a card's field is #e5e6e9, the page's #eaebee: 4
levels more blue than #f0f0f0 is); it takes the family's instead (`$family`, see
"The gray family"). The lightness is unchanged, so it is 1.14:1 off the band on
every ground, and 1.04 to 1.24:1 off the ground behind the band on dark. The
dark band's edges are the ladder steps nearest 1.40, 2.0 and 3.0:1 against
#212224 (gray 80, 70 and 60 in the v12 neutral, as the dark influencer's edges
are: 1.37–1.38, 2.03–2.04 and 3.16–3.17:1, as a float and as the painted pixel);
the light band's are unchanged (1.31, 2.09 and 2.91:1). A band's field is the
only one that uses `$toward-ink` and `$family` in `fields-on-ground`, so it is
the only one that takes the family.

| Band on | Band off its ground | Field off the band | Field off the ground behind | Edge off the field |
| ------- | ------------------- | ------------------ | --------------------------- | ------------------ |
| Page    | 1.04 · 1.09         | 1.14 · 1.14        | 1.09 · 1.24                 | 1.31 · 1.37–1.38   |
| Card    | 1.09 · 1.07         | 1.14 · 1.14        | 1.05 · 1.06                 | 1.31 · 1.37–1.38   |
| Modal   | 1.09 · 1.18         | 1.14 · 1.14        | 1.05 · 1.04                 | 1.31 · 1.37–1.38   |

A band's field is #eff0f3 (OKLCH chroma 0.00403, hue 261.4, as the screen reads
it) and #212224 (0.00401, 261.8): the gray family's, where a neutral step would
have no hue.

A read-only field's edge is the line step off its ground (`readonly-edge`,
`styles/_field-fill.scss`; `ground.step(line)`), 1.27:1 on every ground, light
and dark. A read-only field has no fill, so the edge is its whole boundary
(measured 1.26 to 1.28, at 8 bits a channel), and a ladder step off a fill that
is not there would not hold it. The mixin takes the property it sets
(`--tf-edge` by default), so a field that draws its own hairline passes its own.
Without relative color, and in white, g10, g90 and g100, the read-only edge is
the ladder's rest step. A v11 zone inside a v12 card inherits the card's field
edges.

### The slider's line

The `line` shape's 2px line is Carbon's `$border-subtle`, one color on every
ground: 1.38 · 1.70 off the page, 1.32 · 1.46 on a card and 1.44 · 1.57 on the
contained list's band (v12 light · v12 dark, in the Storybook); on a modal, a
side panel or an influencer it is lower, down to 1.06. It is floored at the line
step (`ground.step-floor(line, $border-subtle)`, in the v12 themes with relative
color): the line is at least 1.27:1 off the ground it sits on, and a line that
is already above that is the token, unchanged. It is never lowered (the line
step used as a replacement would have taken the page from 1.38 and 1.70 down to
1.27). The fixed `$border-subtle` stays as the fallback, and white, g10, g90,
g100 and a browser without relative color keep it. Off the ground, before →
after, v12 light · v12 dark:

| Ground                | Line off the ground     |
| --------------------- | ----------------------- |
| Page                  | 1.38 · 1.70 (unchanged) |
| Card                  | 1.32 · 1.46 (unchanged) |
| Contained list's band | 1.44 · 1.57 (unchanged) |

The 1.26 is the 1.27 step at 8 bits a channel, off a neutral line. The line
keeps the token's own chroma and hue. The filled range, its hover and press mix
the knob toward the line (`--_track`), and the ticks are mixed from it, so they
follow it. Measured on the influencer, where the line moves most, the filled
range is 3.50:1 off the line on light (3.70 before) and 4.17 on dark (4.41), and
4.44 and 5.29 off the ground (3.93 and 5.14 before); the hover and the press are
6.73 and 11.47 on light, 6.60 and 9.63 on dark. The ticks keep their step off
the line (1.52 on light and 1.80 on dark, 1.54 and 1.84 before; mixed from the
token they would have fallen to 1.29 and 1.68). The hero and success fills are
1.95 and 2.45 off the line on light and 1.89 and 4.41 on dark. The disabled line
is not floored: disabled controls are exempt from contrast, and the floor put
the light influencer's disabled line level with the disabled fill (1.08 apart,
1.23 on a side panel or modal), so a disabled slider read as one gray bar. It
keeps `$border-subtle`, one rule after the floor (`.cds-slider--disabled`), and
is 1.29:1 off the disabled fill on a light influencer, side panel or modal, 1.19
on the light page, a card and the band, and 3.48 on v12 dark. Off the ground it
is the token's own 1.21 on a light side panel or modal, 1.06 on a light
influencer and 1.16 on a dark one. The track and knob shapes keep their own
step, and the thumb, the focus ring and reduced motion are unchanged.

## The rule round a surface, and `$border-subtle`

The rule (`--cds-surface-rule`, `--cds-surface-raised-rule`, `--cds-modal-rule`)
and the hairlines that read Carbon's `$border-subtle` are fixed tokens tuned for
one ground. `$border-subtle` spans 1.06:1 (a light influencer panel) to 1.71:1
(the dark page). In the v12 themes a hairline that belongs to a surface can be
the line step, 1.27:1 off the ground it is drawn on, on every ground.

The step is solved where the hairline is used, on the element that draws it, not
through a token. A custom property that carried the color would be solved on the
element that sets it (a theme scope, say) and carry that ground to every element
below; on a card the rule read 1.22:1 and on an influencer 1.07:1 when it was
tried that way. So a consumer keeps its fixed value and follows it, in the v12
themes only, with the step (`ground.line-shadow` for an inset hairline,
`ground.paint` for a border, a background or a stroke), off:

- the ground it publishes (a frame or a stroke on a surface that publishes its
  fill);
- the fill it paints, where it paints the quiet surface and publishes no ground
  (`ground.step(line, var(--cds-surface))`);
- the ground it sits on (a row, a tab line, a progress step's line).

The tokens themselves are unchanged, so a consumer that does not take the step
keeps the token, in every theme. On main the AppShell's header hairline and its
flush rail line take it (see "The AppShell chrome"); every other hairline reads
the token. White, g10, g90 and g100 are unchanged for every consumer, and so is
a v12 page without relative color. A hairline is solved where it is drawn, so a
v11 zone inside a v12 page keeps the zone's own tokens, and a v12 zone in a v11
page steps. The rule stays under a field's edge (1.40:1 off its fill) and above
every fill inside the surface (1.14 and 1.22).

## The AppShell chrome

The header bar, the nav column (the rail) and the frame round an inset workspace
are the shell's chrome, and the workspace is its canvas. The seam between them
is one step, the quiet step off the page's ground (1.14:1 on both v12 themes),
and the header and the flush rail carry the line step as a hairline.

Where the chrome is in the page's theme (`chromeTheme="page"`, no zone of its
own), in the v12 themes with relative color:

- The chrome is the quiet step off the page's ground, the inset step
  (`ground.inset-step(quiet)`): away from the ink where there is room, toward it
  where there is none. Neither v12 page has room, so it steps toward the ink:
  #eaebee on light (the ground is #f9fafd) and #1a1b1d on dark (#0a0b0d). It
  stands under the header bar, the rail and the frame round an inset workspace
  (on the page, the mat over the workspace's gutters too), and it is what they
  publish as their ground, so the nav's rows, its ghost groups and the header's
  controls step off it.
- The canvas is the page's ground: an inset workspace's fill (and its page
  header's ground) and a flush main. What steps off the workspace's fill (its
  content, a table, the soft edges) steps off the ground. An inset side panel is
  the same canvas.
- The header keeps its hairline, now the line step off the chrome. In a flush
  layout the rail gets the same line at its canvas edge (1.27:1 off the chrome,
  1.45:1 off the canvas), mirrored right to left. An inset layout's rail has no
  line: the canvas's corners are round and its other three sides have none, and
  the straight rail line ran up past the rounded corner into the header's
  hairline. The fill alone (1.14:1) is the seam there, and the folded rail and
  the floating rail read cleanly on it.
- The shell solves the three values once, as `--cds-app-shell-ground` (the
  ground it stands on: the page's, or the surface round the shell),
  `--cds-app-shell-chrome` and `--cds-app-shell-line`, and the canvas, which
  publishes the ground itself, names them.
- A header bar in a zone of the page's own theme (a light bar on a light page, a
  dark bar on a dark one) is the same chrome; one of the other theme keeps its
  surface, as the page's direction (`--cds-step-dir`, read from the bar's parent
  with a style query) decides.

Unchanged: a chrome in a theme of its own (`chromeTheme` dark, which is the
stories' default, light or inverse: the shell is a theme zone), white, g10, g90
and g100, and a browser without relative color or style queries. Nav items'
selected, hover and focus states keep their relation to the rail: their rules
are untouched and they are solved off the rail's fill, so they move with it.

In forced colors, which drop box shadows, a flush layout's rail canvas edge is a
1px border in a system color (CanvasText) on a pseudo-element at the end of the
column, so the column keeps its width, mirrored right to left. It is drawn only
where the line is: an inset layout has no rail line, so it has no border either
(its workspace keeps its own CanvasText border). The flush header bar already
has a CanvasText border, so the header's foot adds nothing there. Two known
limits, in a flush layout: on a floating rail the track paints over the edge
(only the track's rounded corners show short ticks), and in a layout where the
nav is a bare scroller the pseudo is the scroller's own focus ring and shows
only while the nav has keyboard focus. On the page the mat over an inset
workspace's gutters stops at the workspace's edge on the nav's side (mirrored
right to left), so it never reaches over the rail.

What is raised in an inset workspace (a card, a tile, an options tile, a raised
or quiet region, the skeleton bars, a table's rows) names the page's raised
surface as its surface up (`ground.paint(--cds-surface-up, var(--cds-surface))`,
on the workspace itself, where `--cds-surface` is still the page's), so an inset
and a flush layout share one ladder on the same canvas in both themes: 1.045:1
on light (#f4f5f8 on #f9fafd) and 1.167:1 on dark (#1c1d1f on #0a0b0d). The
token is unchanged on every theme scope, and the dark chrome (a theme zone of
its own), white, g10, g90 and g100 and a browser without relative color keep the
fixed surface up (#f4f5f8 on light, #161616 on dark), as they keep the fixed
fill it stands off.

## The secondary fill

The secondary fill is a control's fill with its own step
(`--cds-step-secondary`, 1.35:1) off the ground the control sits on, solved on
the control (`secondary-step`, `styles/_secondary.scss`), and its hover token
the secondary-hover step (1.16:1) off that rest fill. `secondary-quiet` is the
fixed fill that `secondary-step` is set after: the rollover's rest, its hover
and the ink on it. The fixed fill is the fallback and stays for white, g10, g90
and g100. The step is off the ladder (see "The scale"), so the fill is the same
contrast off every ground. No stylesheet on main includes `secondary-step` yet:
the secondary Button, the secondary icon button and the gray tag read the quiet
fill (`--cds-surface-secondary`). A component that takes the step gets 1.35:1
off any ground (1.34 on a light influencer panel), and a gray tag on the
standard step stays 1.10 to 1.11:1 off it, where the strong step would leave it
level with the tint.

While the pointer is over a control the rollover engine paints the hover
(`--cds-motion-rollover-color`), not the 1.16 token: it reads about 1.24 to
1.26:1 off rest on light and 1.25 to 1.30:1 on dark, and the press another 1.34
to 1.46:1 off the hover.

## Remaining

- The hairlines that still read the token: every one on main except the
  AppShell's header and flush rail lines.
- The quiet surface itself. `--cds-surface` is 1.04:1 off the v12 light page
  (1.17 on dark), and a card, a tile, an options tile, a region, a notification,
  the pagination and the jobs tray paint it, level with each other and with a
  table's cells inside them. Every kit surface reads it, so a step would move
  them all.
- The selected tint. A data table's selected row, a structured list's and a tree
  view's take a 10% wash of the text (`--cds-selected-wash`): 1.21:1 on light,
  1.31 to 1.33 on dark, against the standard step's 1.22.
- The components that keep their fixed fills and hairlines, until each takes
  grounds and steps in the change that adopts them: selection tracks, the
  slider, data tables, the tearsheet, the modal family, the side panel, the
  field components, the contained list, the toolbar, the chat family and the
  buttons.
