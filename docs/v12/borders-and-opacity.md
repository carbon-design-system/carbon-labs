# Borders and shares

A quick reference to the contrast steps, border widths and mix shares in the v12
themes. The numbers come from [grounds](./grounds.md) and
`packages/v12-styles/src/styles/`; this page adds none. Where it differs from
those, they win.

## Steps off a ground

Where the nearest theme is v12 light or v12 dark, a static fill and a hairline
is a step off its ground (`--cds-ground`): a contrast ratio, the same on every
ground, solved in OKLab so the ground's hue and chroma stay.

| Step              | Property                     | Ratio  | For                                                     |
| ----------------- | ---------------------------- | ------ | ------------------------------------------------------- |
| `quiet`           | `--cds-step-quiet`           | `1.14` | a track, a quiet surface, a raised row, a field's fill  |
| `standard`        | `--cds-step-standard`        | `1.22` | a selected tint                                         |
| `strong`          | `--cds-step-strong`          | `1.22` | an off toggle (an alias of `standard`)                  |
| `line`            | `--cds-step-line`            | `1.27` | a divider, a rule, an outline, a read-only field's edge |
| `secondary`       | `--cds-step-secondary`       | `1.35` | the secondary Button and icon button, the gray tag      |
| `secondary-hover` | `--cds-step-secondary-hover` | `1.16` | the secondary fill's hover, off its rest fill           |

A step goes toward the ink: darker on light, lighter on dark. A field's fill
goes away from it where the ratio can be reached that way. The secondary fill is
a control's, not one of the ladder's.

## Fields

A field's fill is the `quiet` step off its ground. Its outline steps off that
fill on the palette's half-step ladder.

| State              | Target off the fill                     | Width | Property                 |
| ------------------ | --------------------------------------- | ----- | ------------------------ |
| Rest               | `1.40`                                  | 1px   | `--cds-field-edge`       |
| Hover              | `2.0`                                   | 1px   | `--cds-field-edge-hover` |
| Press              | `3.0`                                   | 1px   | `--cds-field-edge-press` |
| Read-only, at rest | `1.27` off the ground (the `line` step) | 1px   | `readonly-edge`          |
| Selected           | the accent                              | 2px   |                          |
| Error              | `$support-error`                        | 2px   |                          |

## Hairlines

Drawn by `hairline($line, $edge)` in `_surface.scss`.

| Hairline                                      | Width | Drawn as                                           | Forced colors                            |
| --------------------------------------------- | ----- | -------------------------------------------------- | ---------------------------------------- |
| Round a surface (`rule`, `all`)               | 1px   | an inset box shadow of `--cds-surface-rule`        | a 1px `CanvasText` outline, drawn inside |
| Round a raised surface (`raised-rule`, `all`) | 1px   | an inset box shadow of `--cds-surface-raised-rule` | the same outline                         |
| Between items (`divider`, one logical edge)   | 1px   | a border of `--cds-surface-divider`                | the border takes the system color        |
| Focus ring                                    | 2px   | `$text-primary`, outside the box (`_focus.scss`)   | `Highlight`                              |

## Shares

Where a translucent mix is part of the contract, it is a published share of the
text color.

| Property                      | Light    | Dark     | For                              |
| ----------------------------- | -------- | -------- | -------------------------------- |
| `--cds-selected-wash`         | `10%`    | `10%`    | a row that is one of many chosen |
| `--cds-track-share`           | `5%`     | `3.75%`  | `track-on-surface`               |
| `--cds-secondary-share`       | `18%`    | `17%`    | `secondary-on-surface`, at rest  |
| `--cds-secondary-hover-share` | `24.75%` | `22.75%` | `secondary-on-surface`, on hover |
| `--cds-toggle-tonal-on-share` | `30%`    | `17%`    | a tonal toggle's on track        |
