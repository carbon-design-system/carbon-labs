# Grounds and steps

A static fill (a track, a quiet surface, a selected tint, an outline, a divider)
is usually a fixed token tuned for one ground, and on another ground it can
vanish. With grounds, each surface that paints a fill publishes it as the ground
(`--cds-ground`), and a static fill inside it is a named step off that ground
(`packages/v12-styles/src/styles/_ground.scss`).

Grounds and steps apply where the nearest theme scope is v12 light or v12 dark.
Where it is white, g10, g90 or g100, nested in a v12 page or not, the fixed
tokens stay, with relative color or without. A v12 zone in a v11 page steps.
Nothing changes for a component until it asks for a step.

## The scale

Each step is a contrast ratio against its ground, the same on every ground. The
ratios come from the scale tuned on the v12 light page base (#f9fafd): roughly
4.5, 6.5 and 8 OKLCH lightness × 100 off it, set as the ratios 1.14, 1.22 and
1.27 (the middle one stands for the two middle steps, 6 and 7, merged into one).

| Step     | Ratio | For                                    |
| -------- | ----- | -------------------------------------- |
| quiet    | 1.14  | a track, a quiet surface, a raised row |
| standard | 1.22  | a selected tint                        |
| strong   | 1.22  | an off toggle (an alias of standard)   |
| line     | 1.27  | a divider, a rule, an outline          |

`strong` is an alias of `standard`: both are 1.22. Each name keeps its own
custom property (`--cds-step-standard`, `--cds-step-strong`), so one can be
moved without the other.

The secondary fill (a gray tag, a secondary button) is not on the ladder. It is
a control's fill with its own step, `--cds-step-secondary`: 1.35:1 off the
ground (`ground.step(secondary)`). Its hover is another 1.16:1 off the rest fill
(`--cds-step-secondary-hover`, `ground.step(secondary-hover, <the rest fill>)`).
At 1.22 a secondary button read washed out on a dark card, and a gray tag all
but vanished on a selected tint.

Every ratio is a custom property with the value above as its default, so a page
can retune the scale.

## How a step is solved

- A step solves its lightness on the ground and keeps the ground's chroma and
  hue. For a near-neutral ground Y = L³, so ratio r gives L' = cbrt(r · (L³ +
  0.05) − 0.05) lighter and L' = cbrt((L³ + 0.05) / r − 0.05) darker, clamped to
  0 and 1. Where a ratio can't be reached, the fill takes the furthest step
  there is.
- The solve is in OKLab, off the ground's `a` and `b`
  (`oklab(from <ground> L' a b)`), never `oklch(from <ground> L' c h)`. `a` and
  `b` carry the same chroma and hue and are read the same way in every browser
  tested. Chrome 158 reads `h` as `none` (hue 0, a pink) in
  `oklch(from <origin> l c h)` for an origin that is not an `oklch()` color and
  has chroma up to about 0.02 (measured at L 0.2, 0.6 and 0.95, for origins
  written as hex, rgb(), color(srgb), color-mix(in srgb) and var()). The v12
  neutral's chroma is 0.004, so `#f9fafd` stepped to `#eeeaeb` rather than
  `#eaebee`. Mix near-grays `in oklab` for the same reason.
- A step goes toward the ink: darker on light, lighter on dark
  (`--cds-step-dir`, -1 or 1; the v12 surface sheet sets it per theme, so a page
  that uses grounds without that sheet gets -1, which is wrong on dark). An
  inset step (a field, a well) goes away from the ink, and toward it where the
  ratio can't be reached that way. A lift step (a raised element on a track) is
  lighter on both themes.
- A line is the strongest step of the ladder, so it stays above every fill
  inside a surface.
- The result is mapped into Display P3, then into sRGB, each channel clamped, so
  a step off a colored ground is a color every screen shows.
- The `paint`, `line-shadow` and `ground` mixins write each stepped value after
  a fixed fallback, inside an `@supports` for relative color and `pow()`. A
  browser without them sees the fallback. A declaration whose `var()` resolves
  to something invalid paints transparent, not the fallback, which is why the
  fallback is a separate declaration.
- Forced colors: a declaration that needs a system color passes `$forced`
  (`CanvasText`, say), and `paint` writes it after the stepped value at the same
  specificity.

## The API

| Name                                  | Kind     | What it gives                                                        |
| ------------------------------------- | -------- | -------------------------------------------------------------------- |
| `step($step, $ground, $family)`       | function | a fill one step off the ground, toward the ink                       |
| `inset-step($step, $ground, $family)` | function | a field or well: away from the ink, or toward it where no room       |
| `lift-step($step, $ground, $family)`  | function | lighter on every theme                                               |
| `fill($spec, $ground, $family)`       | function | a step by its spec: `quiet`, `inset`, `lift strong`, ...             |
| `step-floor($step, $token, $ground)`  | function | a fixed token made at least a step off the ground, never nearer      |
| `paint($property, $value, $fallback)` | mixin    | the fixed fallback, then the stepped value in the v12 themes         |
| `line-shadow($edges, $fallback)`      | mixin    | a hairline as inset box shadows, solved on the element that draws it |
| `ground($fill, $fallback, ...)`       | mixin    | paints a surface and publishes it as the ground inside               |
| `v12`                                 | mixin    | wraps rules to apply where the nearest theme scope is v12            |

`step-floor` keeps a fixed token that is already at least a step from its ground
and replaces one that is nearer: a floor, never a ceiling. It assumes the token
is on the ink side of the ground, as every v12 border token is.

## Who publishes a ground

- **Once for the page**, `styles/_grounds.scss`: each theme scope sets
  `--cds-ground-on` (1 for v12, 0 for v11), which a style query reads to switch
  the steps on, and each v12 scope publishes its base. Carbon's second layer
  zone publishes layer-01 and the third publishes layer-02. Without this sheet,
  or without container style queries, every fill keeps its fixed value, and a
  step finds the page through its fallback, `--cds-background`.
- **A surface that paints a fill**, in its own stylesheet, with
  `ground.ground(<fill>)`. A frame behind the content that paints it elsewhere
  publishes without painting (`$paint: false`).
- **A stepped ground**: a fill that holds steps (a track holding its selected
  segment) is a ground itself. `ground.ground(quiet, $fallback)` paints it a
  step off the ground it sits on and publishes that, so what sits on it steps
  off the track, not the page.

A custom property can't read its own inherited value, so a stepped ground can't
step off `--cds-ground` and publish it there too. It steps off
`--cds-ground-step-from` instead: the ground it sits on. Every fixed ground
publishes that (as it does `--cds-ground-base`, the nearest fixed ground). A
stepped ground that holds other stepped grounds passes `$nested: true` and
publishes itself as the step base. It steps off the fixed base, as it can't read
its own. Stepped grounds nested deeper than that step off the one above the
outer one. A consumer that sets `--cds-ground` and `--cds-ground-base` by hand
must set `--cds-ground-step-from` next to them.

## The gray family

Every v12 gray is a color of one hue and one chroma, OKLCH hue 262 and chroma
0.004. They are named once, in the ground module:

```scss
$family-hue: 262deg !default;
$family-chroma: 0.004 !default;
```

`family($lightness)` writes the family at an OKLCH lightness (with a number hue,
since a relative color can read the hue of a low-chroma color as none).
`family-a()` and `family-b()` are its OKLab `a` and `b`, to six places. A step
reads the ground's own `a` and `b`, except where the ground is a pure neutral
with none to carry (white, #161616): `step($step, $ground, $family: true)` takes
the family's, so the fill is one of the family's grays rather than a neutral
among them.

A different gray is a change of these two values, set where the module first
loads:

```scss
@use '@carbon-labs/v12-styles/scss/ground' with (
  $family-hue: 60deg,
  $family-chroma: 0.006
);
```

A hue written without a unit is degrees, as in `oklch()`. Another unit is an
error. The ground bases and every fixed hex are not driven by these values; they
are written by hand.

## Tests

`packages/v12-styles/src/__tests__/ground.test.ts` reads what the module emits,
evaluates each step on every v12 ground, and checks the solve against values
worked by hand, the ladder's order, the gating, the fallbacks and the family.
