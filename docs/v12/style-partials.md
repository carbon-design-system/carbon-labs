# Shared style partials

What ten of the shared partials in `packages/v12-styles/src/styles/` export and
the rules for using them. For `_ground.scss` and `_grounds.scss` see
[grounds](./grounds.md).

A component takes a partial with `@use '@carbon-labs/v12-styles/scss/<name>';`.
The values below are the v12 light and v12 dark ones.

## `_corners.scss`

The corner ladder, and the radius of a part inside a rounded box.

| Export                  | Value                             | For                                                                        |
| ----------------------- | --------------------------------- | -------------------------------------------------------------------------- |
| `$over`                 | `16px`                            | a large surface over the page: modal, tearsheet, panels                    |
| `$in`                   | `8px`                             | in the page: tiles, cards, fields, tracks; menus and popovers on a trigger |
| `$row`                  | `4px`                             | a row in a track                                                           |
| `$small`                | `$row`                            | a small surface: the tooltip                                               |
| `$mark`                 | `2px`                             | tags and marks                                                             |
| `$attached`             | `0px`                             | attached to an edge: the data table, the page header, the side panel       |
| `$full`                 | `999px`                           | a circle on a square, a pill on a wider box                                |
| `inner($outer, $inset)` | `max(0px, calc($outer - $inset))` | an inner part's radius, never below 0                                      |

- Use `$full` for a pill, never a fixed half height. The press shrinks the box
  by 1px and an opted-in hover growth enlarges it, and only a radius past half
  of every size keeps the shape.
- Pass lengths with units to `inner()`; `calc()` does not take a bare `0`.

```scss
@use '@carbon-labs/v12-styles/scss/corners';

.my-track {
  padding: 4px;
  border-radius: corners.$in;
}

.my-track__item {
  border-radius: corners.inner(corners.$in, 4px);
}
```

## `_surface.scss`

The quiet surface's fills and hairlines, per theme, and the mixins that make the
controls on a surface step off its fill, not the page's. It also forwards
`states-on-surface` (from `_state.scss`) and `secondary-quiet` and
`secondary-step` (from `_secondary.scss`).

| Custom property                                                      | Value (light, dark)              | For                                                                   |
| -------------------------------------------------------------------- | -------------------------------- | --------------------------------------------------------------------- |
| `--cds-surface` (`--cds-panel`)                                      | `#f4f5f8`, `#1c1d1f`             | the quiet surface's fill                                              |
| `--cds-surface-rule` (`--cds-rule`)                                  | `#dbdcdf`, `#2d2e31`             | the hairline round a surface                                          |
| `--cds-surface-raised`                                               | `#e9eaed`, `#242527`             | one step up: a table's header and zebra rows                          |
| `--cds-surface-raised-rule`                                          | the rule, `#363739`              | the hairline of a surface drawn on the raised fill                    |
| `--cds-surface-divider`                                              | `#dbdcdf`, `#2d2e31`             | a line inside a surface                                               |
| `--cds-surface-lift`, `--cds-surface-up`, `--cds-surface-lift-field` | colors                           | the outlined selector's lift; a workspace's content and a field on it |
| `--cds-surface-field`, `--cds-surface-code`                          | colors                           | a field's fill on the surface; a code well                            |
| `--cds-surface-secondary`, `-hover`                                  | colors                           | the secondary Button's rest and hover fills                           |
| `--cds-secondary-share`, `--cds-secondary-hover-share`               | `18%`, `24.75%`; `17%`, `22.75%` | the share of the text color mixed into a fill                         |
| `--cds-track-share`                                                  | `5%`, `3.75%`                    | the same, for a track                                                 |
| `--cds-selected-wash`                                                | `10%`                            | the text-color wash over a row that is one of many chosen             |
| `--cds-step-dir`                                                     | `-1`, `1`                        | which way a step off a surface goes: darker on light, lighter on dark |
| `--cds-toggle-off`, `--cds-toggle-off-knob`                          | colors                           | an off toggle's track and knob, per ground                            |
| `--cds-toggle-tonal-on-share`                                        | `30%`, `17%`                     | the share a tonal toggle's on track steps off its fill                |

| Mixin                                                                  | Does                                                                                                                                                                                                                                                                                                                                         |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hairline($line: rule, $edge: all)`                                    | `$line` is `rule`, `divider` or `raised-rule`. `all` draws an inset 1px box shadow, with a 1px `CanvasText` outline in forced colors. One logical edge (`block-start`, `block-end`, `inline-start`, `inline-end`) draws a 1px border. Any other `$line` or `$edge` is an `@error`.                                                           |
| `fields-on-surface($field, $edge: surface, $step: true)`               | Put on the element that paints a surface's fill. The fields take `--cds-surface-field` (or `$field`), the secondary Button and the tracks step off the fill, an off toggle takes the surface's step, and `states-on-surface` applies. `$step: false` leaves out `fields-on-ground`, for a surface whose own stylesheet publishes the ground. |
| `fields-on-ground($edge: surface, $toward-ink: false, $family: false)` | Sets the field fill to the quiet step off the ground (away from the ink; `$toward-ink` steps the other way) and the field edges to `--cds-<edge>-field-edge`, `-hover` and `-press`. `$edge` is `surface`, `influencer` or `band`. `$family` takes the gray family's chroma and hue.                                                         |
| `secondary-on-surface($fill)`                                          | Sets the secondary fills to the text color mixed into `$fill` in `srgb` at the share properties.                                                                                                                                                                                                                                             |
| `track-on-surface($fill)`                                              | Sets `--cds-surface-track` the same way.                                                                                                                                                                                                                                                                                                     |

`$fill` defaults to `var(--cds-surface)`.

- A component that paints a surface fill includes `fields-on-surface`, or its
  controls step off the page.
- Do not draw an inset box-shadow hairline by hand: forced colors drop shadows,
  and `hairline` supplies the outline.

```scss
@use '@carbon-labs/v12-styles/scss/surface';

.my-card {
  background: var(--cds-surface);

  @include surface.hairline(rule, all);
  @include surface.fields-on-surface;
}
```

## `_cast-shadow-floating.scss`

The shadow host that sits beside a floating surface (a menu, a popover, a
toast). The motion layer's `attachFloatingCastShadow` mounts it.

| Selector                      | Does                                                                                            |
| ----------------------------- | ----------------------------------------------------------------------------------------------- |
| `.cast-floating`              | A fixed, click-through box (`z-index: 9000`) the script sizes to the surface's box              |
| `.cast-floating--inline`      | For a surface drawn in flow: absolute, `z-index: -1`, filling its parent                        |
| `.cast-floating__frame`       | Carries the contact and ambient layers; `data-elevation="resting"` or `"raised"`, else floating |
| `[data-cast-tone='backdrop']` | On the surface that follows `.cast-floating`: the shadow takes the hue of what it floats over   |

- The script sets `left` and `top` in client pixels, in either direction, so do
  not give `.cast-floating` logical insets.
- It is a sibling drawn just before the surface and outside the surface's clip.
- An inline surface is `isolation: isolate`, so its frame at `-1` stays inside.

```html
<div class="cast-floating" aria-hidden="true">
  <div class="cast-floating__frame" data-elevation="raised"></div>
</div>
<div class="my-popover" data-cast-tone="backdrop">…</div>
```

## `_text-pairs.scss`

One spacing and one type for a title and the line under it, and for a group's
label and its controls.

| Export               | Value                                                                                   |
| -------------------- | --------------------------------------------------------------------------------------- |
| `$title-to-summary`  | `$spacing-03` (`0.5rem`, 8px)                                                           |
| `$label-to-controls` | `$spacing-03`                                                                           |
| `summary`            | `body-compact-01`, `$text-secondary`: a one-line summary                                |
| `description`        | `body-01`, `$text-secondary`: a line that may wrap                                      |
| `group-label`        | `label-01`, `$text-secondary`, no padding, bottom margin `$label-to-controls`: a legend |

- Use `description` for text that wraps; `summary` is for one line.
- The mixins set type and color only. The container applies `$title-to-summary`.

```scss
@use '@carbon-labs/v12-styles/scss/text-pairs';

.my-header {
  display: grid;
  gap: text-pairs.$title-to-summary;
}

.my-header__description {
  @include text-pairs.description;
}
```

## `_field-fill.scss`

The fill under every field container, the edge of a read-only field, and the
field and AI-field tokens per theme.

| Export                                                          | Does                                                                                                                                          |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `$field-fill`                                                   | `var(--cds-field-fill, theme.$field)`: Carbon's `$field` on the page, the surface's field on a kit surface                                    |
| `readonly-edge($property: --tf-edge)`                           | Sets `$property` to the line step off `--cds-ground` (1.27:1), in the v12 themes. A read-only field has no fill, so the edge is its boundary. |
| `--cds-field-edge`, `-hover`, `-press`                          | The editable field's outline steps, on the gray half-step ladder: targets 1.40, 2.0 and 3.0:1 off the fill                                    |
| `--cds-field-ai-fill`, `-edge`, `-hover`, `-press`, `-selected` | The AI field's blue steps; the dark fill is `oklch(19% 0.0881 262.03deg)`                                                                     |

- Read `$field-fill`, not `theme.$field`, so a field on a card, modal or
  tearsheet takes the surface's fill.
- `readonly-edge` sets the rest edge only. Hover and press stay the ladder's.

```scss
@use '@carbon-labs/v12-styles/scss/field-fill';

.my-input {
  background: field-fill.$field-fill;
  border: 1px solid var(--cds-field-edge);
}

.my-input:read-only {
  @include field-fill.readonly-edge(--my-edge);

  border-color: var(--my-edge);
}
```

## `_ink.scss`

How far into its box a glyph's ink starts, as a share of the box, so a gap is
measured from ink to ink.

| Property                 | Value    | Glyph                                            |
| ------------------------ | -------- | ------------------------------------------------ |
| `--cds-ink-check`        | `0.125`  | Checkmark: 2px into 16px                         |
| `--cds-ink-chevron`      | `0.2094` | ChevronDownToggle, the field's: 3.35px into 16px |
| `--cds-ink-chevron-down` | `0.1875` | ChevronDown, the Select's: 3px into 16px         |

Subtract the share times the icon's size from the gap between the boxes.

```scss
@use '@carbon-labs/v12-styles/scss/ink';

.my-select__trigger {
  gap: calc(0.5rem - 1rem * var(--cds-ink-chevron-down));
}
```

## `_tertiary.scss`

`--cds-tertiary`, the tertiary kind's color: its outline, label, icon, focus
ring and toned hover.

| Theme | Value                                                 |
| ----- | ----------------------------------------------------- |
| light | `$text-primary`, not Carbon's blue `$button-tertiary` |
| dark  | `var(--cds-button-tertiary, #ffffff)`                 |

- The Button, the icon-only Button and the button shell's tertiary read it.
- `danger--tertiary` stays red.

```scss
@use '@carbon-labs/v12-styles/scss/tertiary';

.my-btn--tertiary {
  color: var(--cds-tertiary);
  border: 1px solid var(--cds-tertiary);
}
```

## `_state.scss`

Mixins that wrap a state's rules on the element they are included in.

| Mixin                     | Selector                                                              |
| ------------------------- | --------------------------------------------------------------------- |
| `hover`                   | `&:hover:not(:is(:disabled, [aria-disabled="true"]))`                 |
| `active`                  | `&:active:not(:is(:disabled, [aria-disabled="true"]))`                |
| `disabled`                | `&:is(:disabled, [aria-disabled="true"])`                             |
| `invalid($within: false)` | `&[aria-invalid='true']`, or `&:has([aria-invalid='true'])` within    |
| `warn($within: false)`    | `&[data-warn]`, or `&:has([data-warn])` within                        |
| `states-on-surface`       | resets `--rollover-page-hover`, `-press` and `-selected` to `initial` |

- Use `state.hover` and `state.active`, not `&:hover`: a control that is
  `aria-disabled` stays focusable and never shows hover or press.
- `$within: true` goes on a wrapper whose control carries the state, such as a
  field's frame round its input.
- Put `states-on-surface` where the surface's fill is painted, so a neutral
  control's rollover steps off what it sits on.

```scss
@use '@carbon-labs/v12-styles/scss/state';

.my-control {
  @include state.hover {
    border-color: var(--cds-field-edge-hover);
  }
}
```

## `_anchor-inset.scss`

Registers `--cds-anchor-inset`, how far inside its box a trigger paints its
hover and press fill. The motion layer's `anchorInset` reads it, so a tooltip or
menu opened off the trigger sits its gap from the fill, not the box.

| Property             | Syntax     | Initial | Inherits |
| -------------------- | ---------- | ------- | -------- |
| `--cds-anchor-inset` | `<length>` | `0px`   | no       |

- It does not inherit, so set it on the trigger itself. A trigger inside another
  keeps its own `0px`.
- It is a length, computed to px.

```scss
@use '@carbon-labs/v12-styles/scss/anchor-inset';

.my-icon-trigger {
  --cds-anchor-inset: 4px;
}
```

## `_size-classes.scss`

The size classes' edges, for CSS. A container query cannot read script, so these
equal `SIZE_CLASS_EDGES` in `AppShell/components/useSizeClass.ts`, the one
source. They are the 2x Grid's `md`, `lg` and `xlg` breakpoints.

| Export      | Value    | Class from here |
| ----------- | -------- | --------------- |
| `$medium`   | `672px`  | medium          |
| `$expanded` | `1056px` | expanded        |
| `$large`    | `1312px` | large           |

Compact is below `$medium`. See
[responsive thresholds](./responsive-thresholds.md) for who uses them.

- Change them only with `SIZE_CLASS_EDGES`.
- Interpolate them in a `@container` rule: `#{size-classes.$medium}`.

```scss
@use '@carbon-labs/v12-styles/scss/size-classes';

@container (min-width: #{size-classes.$medium}) {
  .my-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
```
