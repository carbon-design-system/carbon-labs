# Responsive thresholds

A v12 component lays out by its own width with a container query. A viewport
media query appears only in `Modal`, `Tearsheet` and the vertical `Tabs`, which
are tied to the screen.

## Size classes

Defined once in `packages/v12-styles/src/styles/_size-classes.scss` and equal to
`SIZE_CLASS_EDGES` in `AppShell/components/useSizeClass.ts`, the one source.
They are the 2x Grid's `md`, `lg` and `xlg` breakpoints.

| Class      | Width                  | In `rem`                 | Sass variable |
| ---------- | ---------------------- | ------------------------ | ------------- |
| `compact`  | below 672px            | below `42rem`            |               |
| `medium`   | 672px to below 1056px  | `42rem` to below `66rem` | `$medium`     |
| `expanded` | 1056px to below 1312px | `66rem` to below `82rem` | `$expanded`   |
| `large`    | 1312px and up          | `82rem` and up           | `$large`      |

## What v12's styles use

Every width query in `packages/react/src/v12/components/`:

| Component                       | Query                                                                       | Threshold                                                                      | Relation to the size classes                       |
| ------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------- |
| `DescriptionList`               | `@container`, `min-width`                                                   | `size-classes.$medium`                                                         | Uses them                                          |
| `EmptyState` (the table layout) | `@container cds-empty-state`, `width <`                                     | `size-classes.$expanded`, `size-classes.$medium`                               | Uses them                                          |
| `Modal`                         | `@media`                                                                    | `width <= 41.98rem`; `width >= 42rem`, `66rem`, `82rem`                        | The classes' edges in `rem`, as media queries      |
| `Tearsheet`                     | `@media`                                                                    | `width <= 65.98rem`                                                            | Below `$expanded` in `rem`                         |
| `Tabs` (vertical)               | `@media`                                                                    | `width < 42rem`                                                                | Below `$medium` in `rem`                           |
| `Accordion`                     | `@container`, `min-width`                                                   | `480px`, `640px`                                                               | Documented exception (below)                       |
| `FullPageError`                 | `@container`, `min-width`                                                   | `42rem`, `66rem`                                                               | Documented exception (below)                       |
| `FormLayout`                    | `@container cds-form`, `min-width`                                          | `$row-from`, `30rem`                                                           | Its own: the width at which a field row forms      |
| `Button` (button set)           | `@container`, `width <=`                                                    | `n * 11rem`, and `n * 11rem + (n - 1) * 8px`, for n of 1 to 4                  | Its own: the width of n buttons at 176px each      |
| `TextInput` (multi-field input) | `@container cds-multi-field` and `cds-multi-field-segment`, `inline-size <` | sums of `$content-min` (`50px`), `$mark-room` (`20px`) and the field's padding | Its own: the width at which segments no longer fit |

## Documented exceptions

`Accordion` and `FullPageError` keep their own breakpoints on purpose.

- **`Accordion`:** a container query at `480px` and another at `640px` set how
  far the content's end padding reaches (`3rem`, then `25%`). Both are below
  `$medium`.
- **`FullPageError`:** container queries at `42rem` and `66rem` set the grid's
  columns (`3fr 5fr`, then `6fr 10fr`). They equal `$medium` and `$expanded` in
  `rem`, written as `rem` and not imported from the partial.

## Choosing a threshold

1. A layout that changes by size class uses `_size-classes.scss` in a
   `@container` rule: `@container (min-width: #{size-classes.$medium})`.
2. A media query is for a surface tied to the viewport, and uses the classes'
   edges in `rem`.
3. A layout driven by content, such as the width of n buttons, writes its own
   formula and says why next to it.
4. A new breakpoint that is not a size class is an exception: list it above.
