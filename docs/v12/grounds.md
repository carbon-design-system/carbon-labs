# Grounds and steps

A static fill (a track, a quiet surface, a selected tint, an outline, a divider)
is a fixed token tuned for one ground, and on another ground it can vanish. In
the v12 themes each surface that paints a fill publishes it as the ground
(`--cds-ground`), and a static fill inside it is a named step off that ground
(`packages/v12-styles/src/styles/_ground.scss`). Grounds and steps apply where
the nearest theme scope is v12 light or v12 dark. Where it is white, g10, g90 or
g100, nested in a v12 page or not, the fixed tokens stay, with relative color or
without; a v12 zone in a v11 page steps.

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

The secondary fill (the gray tag, the secondary Button and the secondary icon
button) is not on the ladder. It is a control's fill with its own step,
`--cds-step-secondary`: 1.35:1 off the ground (`ground.step(secondary)`), and
its hover token another 1.16:1 off that rest fill (`--cds-step-secondary-hover`,
`ground.step(secondary-hover, <the rest fill>)`; see "The secondary fill" for
the hover the page reads). At the ladder's 1.22 a secondary button reads washed
out on a dark card and a gray tag all but vanishes on a selected tint; at 1.35
the tag stays 1.10:1 or more off one. It is the one fill above the line: a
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
- A step keeps the ground's hue and chroma. Where the ground has none to keep
  (the contained list's band: white, #161616), a step can take the gray family's
  instead (`step(quiet, $ground, $family: true)`; see "The gray family"), so the
  fill is one of the family's grays and not a neutral among them.
- A surface that publishes a ground makes everything inside it step off that
  ground. That holds for a stepped ground too: a track in a tearsheet's
  influencer steps off the influencer, not the tearsheet (below).
- A step goes toward the ink: darker on light, lighter on dark. A field or a
  well steps away from the ink, and toward it where the ratio can't be reached
  that way. A raised element on a track (a lift) steps lighter on both themes.
- A line is the strongest step of the ladder, so it stays above every fill
  inside a surface (a track, a field, a selected tint, an off toggle). The
  secondary fill is a control's, not one of those.
- The outlined selector's hairline is the line step off the selector's own fill,
  toward the ink, on every track (the content switcher's, inset tabs', inset
  vertical tabs' and an inset select list's), for either fill. It reads as an
  edge on every ground, so outlined stays distinct from tonal.
- A fixed color can be floored at a step (`ground.step-floor(line, $token)`):
  the step where the token sits nearer the ground than the step does, and the
  token itself, unchanged, where it is already that far or further, so it only
  ever moves a fill away from its ground, never toward it. A relative color has
  one origin, so the ground's lightness and the token's are carried into it
  together (each in a channel of a mix in OKLab, halved), the step is solved on
  the first, and the farther toward the ink (`--cds-step-dir`) of the two is
  kept on the token's own `a` and `b`. The slider's `line` shape is the one
  consumer.
- The color is mapped into Display P3, then into sRGB.
- Each value sits after today's fixed token, inside an `@supports` for relative
  color and `pow()`. A browser without them sees no change.
- A field's fill is the inset quiet step off its ground (toward the ink in the
  contained list's band). Its edge keeps the fields' own rule: the step on the
  palette's half-step ladder nearest to 1.40:1 against that fill (hover and
  press: 2.0 and 3.0). A read-only field has no fill, so its edge is the line
  step off the ground.
- Hover and press already step off what they sit on and are unchanged.

## Who publishes a ground

- **Once for the page** (`styles/_grounds.scss`, imported by KitDefaults): each
  theme scope sets `--cds-ground-on` (1 for v12, 0 for v11), which a style query
  reads to switch the steps on, and each v12 scope publishes its base. Without
  this sheet, or without style queries, every fill keeps its fixed value.
  Carbon's second layer zone publishes layer-01, and the third publishes
  layer-02.
- **In its own stylesheet**, each surface that paints a fill: cards, tiles,
  options tiles, the modal, the tearsheet (and its influencer), the side panel,
  the popover (and the toggletip on it), the AppShell workspace (the fill it
  paints, and its chrome in the page's theme: the quiet step off the ground,
  published for what stands on it), the chat's follow-up card, the review app's
  shell and a data table (its cells' fill, its header's and each row's).
- **The toolbar surface** (`surface="filled"` or `"outlined"`): it paints its
  own fill and sits in the layer zone it makes (`cds--layer-two`, or three), and
  a layer zone publishes that layer's ground, which is not the fill the toolbar
  paints (#151618 against #1c1d1f on dark). It publishes the fill it paints, so
  a rule or a divider on it is 1.27:1 off its own fill, not 1.18:1 (1.08:1 in a
  dark modal). Every other surface that paints its fill inside a layer zone is a
  kit surface that publishes its own.
- **The code snippet's well**, for the code and the buttons in it.
- **The contained list's header band and search band** (`$layer-background`),
  for the field in them. A tearsheet's influencer publishes its own fill, for
  its fields.
- **A tearsheet's influencer** paints the quiet step off the tearsheet and
  publishes it as the ground for what is inside, a stepped ground included. A
  custom property can't read its own inherited value, so a stepped ground (a
  track, the code well) can't step off `--cds-ground` and publish it there too:
  it steps off `--cds-ground-step-from`, the ground it sits on, which every
  fixed ground publishes (as it does `--cds-ground-base`, the nearest fixed
  ground) and which the influencer sets to its own fill
  (`ground.ground(quiet, $fallback, $nested: true)`). The influencer itself
  steps off the fixed base, as it can't read its own. Stepped grounds nested
  more than one deep still step off the one above the outer stepped ground. A
  consumer that sets `--cds-ground` and `--cds-ground-base` by hand must set
  `--cds-ground-step-from` next to them, or its tracks and code wells step off
  the page ground. The review app's two hand-set frames (`.v12r-shell` and
  `.v12r-frame--idle` in `tools/v12-review/src/review.scss`) are the existing
  cases; harmless today, as no track or code well sits directly in them.
- The selection tracks are grounds of their own (the content switcher's, inset
  tabs', inset vertical tabs' and an inset select list's), so their selectors
  and a select list's divider step off the track. A ghost or line frame paints
  no track and publishes none, and so do the chat's suggestions and a
  follow-up's choices, inset lists that paint no track.

## Migrated

The selection tracks (quiet: the content switcher's, inset tabs', inset vertical
tabs', whose scroll edges follow it, and an inset select list's), their tonal
selector (standard, off the track) and their outlined selector (a lift off the
track: quiet for the default fill, standard for the full one; its hairline the
line step off that fill), the toggle's off track (strong, the same 1.22 as
standard), the slider's track (strong, as the off toggle's) and its disabled
fill (the secondary step off that track), the slider's line (floored at the line
step), and a divider (line) in a card, a tile, an options tile, the modal
family, a side panel, a popover's content, a data table (its rows and its
header's underline, off its cells), a ghost page header (off the ground it
paints), the workspace's content and on a select list's track. The v12 dark
modal's field edge is the ladder step nearest 1.40:1 on its field, and its hover
and press the steps nearest 2.0 and 3.0:1; without relative color it keeps those
steps for its fixed field, and with it the surface's ladder for the inset field
(see Fields). In the v12 themes, a layer zone's off toggle falls back to the
step for the ground behind it, and the workspace's content names the fill the
workspace paints as its surface.

The icon-only secondary (IconButton, and Button's `hasIconOnly`) takes the text
secondary's quiet fill, hover and ink by the same rule: where the nearest theme
scope is v12 light or v12 dark. Without the page's grounds sheet, or without
container style queries, it keeps Carbon's `$button-secondary`, as the stepped
fills keep their fixed values. The text secondary is quiet in every theme.

A raised row is the quiet step off the fill it sits on, toward the ink: a data
table's header (its sort, select-all and expand headers too) and its zebra
stripes, off the cells' fill (in the workspace the table's own fill), and a
tearsheet's influencer, off the tearsheet (1.14:1). In the v12 themes each is a
ground for what is in it; elsewhere each keeps the fixed token.

The code well (a code snippet's, single, multi and inline) is the quiet step off
its ground, away from the ink as a field is, and toward it where the ground
leaves no room, as the v12 dark page: darker on the light page, card and modal,
lighter on the dark page, darker again on a dark card or modal. The copy
button's hover and press, and the inline snippet's hover, step off the well.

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

- the field edge tokens, 18 in `_surface.scss`, 6 in `_field-fill.scss` and the
  modal's 3, each `ground.family(<lightness>)`: `oklch(82.66% 0.004 262deg)`
  with the numbers filled in (the compiled CSS is the same as the literals);
- the contained list's band field, whose `a` and `b` are the family's
  (`ground.family-a()`, `ground.family-b()`: chroma × cos hue and chroma × sin
  hue, to six places; for 262deg and 0.004, -0.000557 and -0.003961). It is the
  only fill that reads them: every other step reads the ground's own `a` and
  `b`, so it follows the ground it is on. The step functions take the option
  (`step`, `inset-step`, `lift-step` and `fill` take a `$family` argument, false
  by default), and `fields-on-ground` takes it as its own switch (`$family`,
  false by default, for a field on a neutral ground with no chroma to carry; the
  contained list's band passes it, with `$toward-ink`). A hue written without a
  unit is degrees, as in `oklch()`; another unit is an error.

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
- the generated v12 themes in the Storybook (`.storybook/v12-themes`: the
  layers, text, fields, borders and the rest, from Carbon's themes.json by
  `generate.mjs`), the proposal tokens (`.storybook/proposals.scss`, generated
  from the components' `proposals/tokens.json`), which write 0.004 and 262 (and
  the tinted 0.016) as literals, and the Figma snapshot of the tokens
  (`figma-sync/tokens.code.json`, written by `yarn v12:figma`). These are
  generated or hand-kept, listed in the guard test, and not yet driven by the
  source;
- the chart palette's copy, `V12_NEUTRAL` in `Charts/components/color.ts`, which
  the test holds equal to the source;
- the AI tone's blue (`oklch(19% 0.0881 262.03deg)`), a color set of its own.

Neutral by design, with no hue or chroma to move: the contained list's band
(white and #161616, Carbon's `$layer-background`), the ink (text and icons), the
lift step's white, the off knob's white and black. The band's field is the one
fill made from a neutral, so it takes the family explicitly; a ground that
carries chroma needs nothing, since a step keeps the ground's own.

## Fields

A field's fill is the inset quiet step off the ground it sits on
(`fields-on-ground`, `styles/_surface.scss`): 1.14:1, away from the ink where
the ratio can be reached that way and toward it past that. It is darker on the
light page, on a light card and on a light modal (white would leave 1.09:1),
lighter on the dark page and on a light tearsheet's influencer, and darker on a
dark card, a dark modal and a dark influencer. The contained list's band is the
one ground whose field steps toward the ink (see below): darker on the light
band, lighter on the dark one. The edge is the step on the half-step ladder
nearest 1.40:1 against that fill, and its hover and press the steps nearest 2.0
and 3.0:1, so each state still steps off the one before. Every field container
takes both: TextInput, PasswordInput, TextArea, NumberInput, Select, Dropdown,
ComboBox, MultiSelect, FilterableMultiSelect, Search, DatePickerV2, TimePicker
and its selects, and MultiFieldInput. The Select's field is the text input's, by
class, so it reads `--cds-field-edge`, `-hover` and `-press` as the others do;
rest, hover and press measure the same on every ground. A read-only field's edge
is the line step off its ground (see below). A ghost frame and a disabled field
keep their own rules, and an error's and a focus edge keep their tokens.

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
| The contained list's band       | #eff0f3    | gray 20–30 · 40 · 50               | #212224   | gray 80 · 70 · 60                 |

The dark page's rest edge stays gray 80–90, 1.30:1 off its field (gray 80 is
1.49, a tie within 0.005:1 of the distance from 1.40), because a v11 zone in a
v12 dark page inherits the page's edge and stays unchanged. The dark tearsheet's
fields take the surface's ladder as the modal's do; the page's edges sit 1.06:1
off its field. The text on a field stays above 12:1 on every ground (12.9 to
17.3). The placeholder is 2.5 to 3.6:1 on the fill.

The contained list's band (`$layer-background`: white, #161616) is a ground, so
the field in it steps off the band and not off the page, and it steps toward the
ink, so that it reads as part of the band: #eff0f3 on the light band and #212224
on the dark band. Each is the lightness the neutral step gave (#f0f0f0 on white,
what the inset step gave, as white leaves no room above; #222222 on #161616; the
inset step gave #030303), in the gray family. The band is a pure neutral, so a
step off it has no chroma or hue to carry, and the field was the one neutral
gray among the family's fills (a card's field is #e5e6e9, the page's #eaebee: 4
levels more blue than #f0f0f0 is); it takes the family's instead (`$family`, see
"The gray family"). The lightness is unchanged, so it is 1.14:1 off the band on
every ground, and 1.04 to 1.24:1 off the ground behind the list on dark. A
search above the items, or a search in the header that names `frame="inset"`, is
this field. The header's own search is a ghost frame by default and paints no
fill. The dark band's edges are the ladder steps nearest 1.40, 2.0 and 3.0:1
against #212224 (gray 80, 70 and 60 in the v12 neutral, as the dark influencer
takes: 1.37–1.38, 2.03–2.04 and 3.16–3.17:1, as a float and as the painted
pixel); the light band's are unchanged (1.31, 2.09 and 2.91:1). The band's field
is the only one that uses `$toward-ink` and `$family` in `fields-on-ground`, so
it is the only one that takes the family.

| Band on | Band off its ground | Field off the band | Field off the ground behind | Edge off the field |
| ------- | ------------------- | ------------------ | --------------------------- | ------------------ |
| Page    | 1.04 · 1.09         | 1.14 · 1.14        | 1.09 · 1.24                 | 1.31 · 1.37–1.38   |
| Card    | 1.09 · 1.07         | 1.14 · 1.14        | 1.05 · 1.06                 | 1.31 · 1.37–1.38   |
| Modal   | 1.09 · 1.18         | 1.14 · 1.14        | 1.05 · 1.04                 | 1.31 · 1.37–1.38   |

The band's field is #eff0f3 (OKLCH chroma 0.00403, hue 261.4, as the screen
reads it) and #212224 (0.00401, 261.8): the gray family's, where a neutral step
would have no hue.

A read-only field's edge is the line step off its ground (`readonly-edge`,
`styles/_field-fill.scss`; `ground.step(line)`), 1.27:1 on every ground: the
page, a card, a modal, a tearsheet, its influencer and the contained list's
band, light and dark. A read-only field has no fill, so the edge is its whole
boundary (measured 1.26 to 1.28, at 8 bits a channel), and a ladder step off a
fill that is not there would not hold it. Every field container takes it through
the shared field class (`.cds-text-input--readonly .cds-text-input__field`:
TextInput, PasswordInput, TextArea, NumberInput, Select, Dropdown, ComboBox,
MultiSelect, FilterableMultiSelect, Search, DatePickerV2 and TimePicker's
input), and MultiFieldInput's segments and TimePicker's select, which draw their
own hairlines, include the same mixin. A ghost frame, a disabled field and an
inline Select or Dropdown (no hairline until hover) keep their none, and an
error's and a focus edge their tokens. A read-only field's hover and press are
the ladder's steps (the pointer steps the edge, since the field takes focus and
its text can be selected); they sit above the line on every ground, except
TimePicker's select, which takes no hover or press when read-only and stays at
the line. Without relative color, and in white, g10, g90 and g100, the read-only
edge is the ladder's rest step. A v11 zone inside a v12 card inherits the card's
field edges, as it inherits a modal's.

The hero selector's blue fill sits 2.64 to 2.95:1 off the track on the dark
surfaces, tabs' too; its blue rim keeps it at 3:1 or more (4.41:1 on a dark
card). The test is `packages/v12-styles/src/__tests__/grounds.test.ts`.

In a tearsheet's influencer (at the start or the end), the content switcher's,
inset tabs' and an inset select list's track is 1.14:1 off the influencer, with
the tonal selector 1.22:1 off the track and the outlined selector's hairline
1.27:1 off its fill. A data table's header and stripes are 1.14:1 off the cells
(in the workspace, and in a side panel, the table's own fill), and a tearsheet's
influencer is 1.14:1 off the tearsheet. The sort buttons' fixed hover, over the
header, stays clear of it.

The well's fill off each ground: #eaebee on the light page, #e5e6e9 on a light
card or modal, #1a1b1d on the dark page, #0e0f10 on a dark card and #191a1b in a
dark modal.

The slider's track (the `track` and `knob` shapes' base, and the bar of a
read-only slider) is the strong step off the ground it sits on, as the off
toggle's track is, after the fixed `$layer-accent` (`#e0e1e4` on light,
`#232426` on dark). Its disabled fill, a control's fill laid over the track, is
the secondary step off that track (1.35:1, toward the ink), and the disabled
knob takes the track's own color. The thumb, the filled range, the status tones,
hover and press, the focus ring and reduced motion are unchanged.

The track tracks the ground, 1.21 to 1.23:1 on every ground (page, card, side
panel, modal, influencer and the contained list's band), so it does not vanish
in a dark modal or a light influencer. The read-only fill (`$icon-secondary`)
stays 4.3:1 or more on the stepped bar on every ground (4.31 on a light
influencer, 4.47 on a dark one). The slider's `line` shape has its own rule for
its 2px line (the next section), but its read-only bar is the same bar as in the
other shapes, so that bar takes the strong step in both.

### The slider's line

The `line` shape's 2px line is Carbon's `$border-subtle`, one color on every
ground: 1.38 · 1.70 off the page, 1.32 · 1.46 on a card, 1.21 · 1.33 in a modal,
1.06 · 1.16 in an influencer and 1.44 · 1.57 on the contained list's band (v12
light · v12 dark, in the Storybook). It is floored at the line step
(`ground.step-floor(line, $border-subtle)`, in the v12 themes with relative
color): the line is at least 1.27:1 off the ground it sits on, and a line that
is already above that is the token, unchanged. It is never lowered (the line
step used as a replacement would have taken the page from 1.38 and 1.70 down to
1.27). The fixed `$border-subtle` stays as the fallback, and white, g10, g90,
g100 and a browser without relative color keep it. Off the ground, v12 light ·
v12 dark:

| Ground                | Line off the ground |
| --------------------- | ------------------- |
| Page                  | 1.38 · 1.70         |
| Card                  | 1.32 · 1.46         |
| Side panel            | 1.27 · 1.46         |
| Modal                 | 1.27 · 1.33         |
| Influencer            | 1.26 · 1.27         |
| Contained list's band | 1.44 · 1.57         |

The 1.26 is the 1.27 step at 8 bits a channel, off a neutral line. The line
keeps the token's own chroma and hue. The filled range, its hover and press mix
the knob toward the line (`--_track`), and the ticks are mixed from it, so they
follow it. Measured on the influencer, where the line moves most, the filled
range is 3.50:1 off the line on light and 4.17 on dark, and 4.44 and 5.29 off
the ground; the hover and the press are 6.73 and 11.47 on light, 6.60 and 9.63
on dark. The ticks keep their step off the line (1.52 on light and 1.80 on dark;
mixed from the token they would have fallen to 1.29 and 1.68). The hero and
success fills are 1.95 and 2.45 off the line on light and 1.89 and 4.41 on dark.
The disabled line is not floored: disabled controls are exempt from contrast,
and the floor put the light influencer's disabled line level with the disabled
fill (1.08 apart, 1.23 on a side panel or modal), so a disabled slider read as
one gray bar. It keeps `$border-subtle`, one rule after the floor
(`.cds-slider--disabled`), and is 1.29:1 off the disabled fill on a light
influencer, side panel or modal, 1.19 on the light page, a card and the band,
and 3.48 on v12 dark. Off the ground it is the token's own 1.21 on a light side
panel or modal, 1.06 on a light influencer and 1.16 on a dark one. The track and
knob shapes keep their own step, and the thumb, the focus ring and reduced
motion are unchanged.

The outlined selector's hairline is the line step off the selector's own fill on
every ground, 1.27:1 (1.26 to 1.28 at 8 bits a channel): the content switcher,
inset tabs, inset vertical tabs and an inset select list alike, for the default
and the full fill. A fixed hairline (`$border-subtle-01`) would sit at one value
on every ground and fade on the dark surfaces as the fill steps toward it.

On the moved track the select list's divider is the line step, so it stays above
every fill on the track (a fixed divider would sit 1.15 to 1.20:1 off it on v12
light, at or under the tonal selector). The other dividers are 1.27:1 off what
they sit on too: the side panel's, a ghost page header's (on the page and in the
workspace), the workspace's, and a data table's rows there. A popover's divider
is the side panel's (the same fill). Without relative color, and in white, g10,
g90 and g100, each keeps its fixed value.

## The rule round a surface, and `$border-subtle`

The rule (`--cds-surface-rule`, `--cds-surface-raised-rule`, `--cds-modal-rule`)
and the hairlines that read Carbon's `$border-subtle` were fixed tokens tuned
for one ground. `$border-subtle` spans 1.06:1 (a light tearsheet's influencer)
to 1.71:1 (the dark page), and the dark modal's rule sat 1.13:1 off its fill. In
the v12 themes each hairline that belongs to a surface is the line step, 1.27:1
off the ground it is drawn on, on every ground.

The step is solved where the hairline is used, on the element that draws it, not
through a token. A custom property that carried the color would be solved on the
element that sets it (a theme scope, say) and carry that ground to every element
below; on a card the rule read 1.22:1 and on an influencer 1.07:1 when it was
tried that way. So each consumer keeps its fixed value and follows it, in the
v12 themes only, with the step (`ground.line-shadow` for an inset hairline,
`ground.paint` for a border, a background or a stroke), off:

- the ground it publishes: a modal, a tearsheet and a side panel's frame, a
  tile's resting stroke;
- the fill it paints, where it paints the quiet surface and publishes no ground
  (`ground.step(line, var(--cds-surface))`): the app header, a quiet region, the
  jobs tray, the notifications panel, the unsaved-changes bar, a flush page
  header, the neutral Button's stroke and the shell's outline;
- the ground it sits on: an accordion's rows, the contained list's band and
  rows, line tabs and vertical tabs, a progress step's line, a structured list's
  rows (one property on the list, whose rows publish no ground), a read-only
  toggle's hairline, the tag set's list and a selectable tag's outline at rest.

The tokens themselves are unchanged (the grounds test says so), so a consumer
that is not migrated keeps the token, in every theme: the chat (shell, messages,
input box, thread, chats panels, follow-ups), the reasoning trace, the system
message, the alternative code snippet, the contextual bar (which names its own
`--cds-border-subtle` in its zones), the side nav's rule, the activity feed's
line (which follows `--cds-afeed-line`, the surface's divider), the
surface-divider consumers on the page, and the menu's and the tree view's
outlined hairlines. The slider's line reads the token too, and floors it at the
line step (see "The slider's line"). White, g10, g90 and g100 are unchanged for
every consumer, and so is a v12 page without relative color. A flush page
header, a popover's edge and a region's raised edge keep the surface's divider,
which a card, tile, modal, tearsheet, side panel, popover, data table and the
workspace already name as the line step off their fill.

Each hairline is 1.27:1 off the ground it is drawn on, within 0.01 (the rest is
8-bit rounding of the color), on every ground in v12 light and v12 dark: the
accordion row, the toolbar surface's edge and divider, and the modal's, the
tearsheet's and the side panel's own frames. A hairline is solved where it is
drawn, so a v11 zone inside a v12 page keeps the zone's own tokens, and a v12
zone in a v11 page steps. The rule stays under a field's edge (1.40:1 off its
fill) and above every fill inside the surface (1.14 and 1.22).

The toolbar surface (`surface="filled"` or `"outlined"`) paints its fill inside
the layer zone it makes, so a rule solved there would read the layer's ground
and not the fill the toolbar paints. It publishes the fill it paints (see "Who
publishes a ground"), and its hairline and divider are 1.27:1 off it on every
ground. A toolbar's outlined group takes the same step as the content
switcher's: its hairline is the line step off the selector's own fill (a
track's, and a pressed toggle's), 1.27:1.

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
- A header bar in a zone of the page's own theme (the Try it story's light bar
  on light, dark bar on dark) is the same chrome; one of the other theme keeps
  its surface, as the page's direction (`--cds-step-dir`, read from the bar's
  parent with a style query) decides.

Unchanged: a chrome in a theme of its own (`chromeTheme` dark, which is the
stories' default, light or inverse: the shell is a theme zone), white, g10, g90
and g100, and a browser without relative color or style queries. Nav items'
selected, hover and focus states keep their relation to the rail: their rules
are untouched and they are solved off the rail's fill, so they move with it (the
measured contrasts are below).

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

Measured from rendered pixels in Chromium on the Try it story with the chrome in
the page's theme: the header bar, the rail and the frame round an inset
workspace are each 1.14:1 off the canvas in v12 light and v12 dark, and the
header's hairline and a flush layout's rail line are 1.27:1 off the chrome.

Text and states stay far above AA (4.5 for text, 3.0 for icons and the focus
ring), v12 light · v12 dark: a nav label off the rail is 5.48 · 6.95, the
header's name and icons off the bar 13.80 · 14.46, the selected pill off the
rail 15.18 · 15.67 and the focus ring's peak off the rail 13.84 · 14.46. The
tests pin the step on every ground a shell can stand on (`grounds.test.ts`, the
AppShell chrome), the fixed fills the chrome replaces, and the v11 gate.

The rail's edge line is drawn in the flush layouts only (1.27:1 off the rail).
In the inset layouts the rail and the canvas are the 1.14:1 fill step alone: a
straight 1px line would run up past the rounded canvas corner into the header's
hairline, while the canvas's other three sides have none. With the overlay nav
at the compact size there is no rail, and the sheet keeps its own edge.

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

Measured in an inset workspace (Try it for the region, the table, the page
header and the side panel; the Card, Tile and OptionsTile in a probe shell), the
card, tile, options tile and the raised and quiet region are 1.045 · 1.167 off
the canvas in v12 light · v12 dark, as in a flush main.

A table's rows stay half the content's step (the step nearest the workspace), so
they follow the raised surface and are 1.068:1 off the canvas on dark; its
header and stripes stay a quiet step (1.14:1) off the rows, as they were. The
page header band and an inset side panel are the canvas (the ground), and did
not move. A tearsheet portalled into the workspace reads its own theme zone's
raised fill (#e9eaed · #1e1e1e, unchanged), and the dark chrome's stories are
pixel for pixel what they were.

## The secondary fill

The secondary Button, the secondary icon button and the gray tag take the
secondary step (`--cds-step-secondary`, 1.35:1) off the ground the control sits
on, solved on the control (`secondary-step`, `styles/_secondary.scss`), and its
hover token the secondary-hover step (1.16:1) off that rest fill. The fixed fill
is the fallback and stays for white, g10, g90 and g100. The step is off the
ladder (see "The scale"), so the fill is the same contrast off every ground.

Measured off the ground, the secondary button's rest fill is 1.35:1 on every
ground (1.34 on a tearsheet's influencer), in v12 light and v12 dark; the gray
tag is 1.10 to 1.11:1 off a selected tint (the standard step, 1.22:1 off the
ground), where the strong step would leave it level with the tint.

The rest, hover and press of the secondary Button on the page, off the ground:
1.35, 1.67 to 1.71 and 2.28 (v12 light); 1.35, 1.70 to 1.76 and 2.48 (v12 dark).
The hover is not the 1.16 token's: while the pointer is over the control the
rollover engine paints the hover (`--cds-motion-rollover-color`), which reads
about 1.24 to 1.26:1 off rest on light and 1.25 to 1.30:1 on dark, and the press
another 1.34 to 1.46:1 off the hover. The off toggle's track (1.22) is 1.10:1 or
more off the button on every ground, the white band's button is 1.35:1 off the
band, and the label keeps 7:1 on the rest and hover fills.

## Remaining

- The hairlines that still read the token: the chat's, the reasoning trace's,
  the alternative code snippet's, the contextual bar's, the side nav's, the
  activity feed's line, a popover's edge and a region's raised edge (the
  surface's divider, which follows the line step inside a card, a tile, a modal,
  a tearsheet, a side panel, a popover, a data table and the workspace, and is
  fixed on the page).
- An outlined selector off a track that isn't a ground keeps the fixed hairline
  in the trackless lists (menus, a tree view, the side nav, a listbox).
- Fields that don't paint the surface's field token: the side nav's filter (the
  surface's fixed field on the nav panel's track), the ghost frames, a Layer's
  fields (`$field-01`, `$field-02`) and Carbon's own `DatePicker`. (The
  workspace content's `lift` field token is overridden by the same inset step
  off the workspace's ground the other surfaces take; its edges are the
  surface's, 1.45:1 off the dark workspace's field.)
- The quiet surface itself. A card, a tile, an options tile, a region, a
  notification, the pagination and the jobs tray paint `--cds-surface`, 1.04:1
  off the v12 light page (1.17 on dark), and level with each other and with a
  table's cells inside them. Every kit surface reads it, the side panel and
  contextual bar too, so a step would move them all.
- The selected tint. A data table's selected row, a structured list's and a tree
  view's take a 10% wash of the text (`--cds-selected-wash`): 1.21:1 on light,
  1.31 to 1.33 on dark, against the standard step's 1.22.
- Components that paint a Carbon contextual layer and have no ground to step
  off: the chat shell, its messages and the thread, a reasoning trace's card, an
  activity feed's detail, a file chip, a keycap, the alternative code snippet's
  well and inline code (`$layer-01` and `$layer`: level with a card, 1.07 to
  1.18:1 off a dark one). They take no `@carbon-labs/v12-styles` import; the
  chat shell publishes no ground, so the step list's code value and the side
  nav's floating panel still read `--cds-surface-code` (1.04:1 off the dark
  page).
