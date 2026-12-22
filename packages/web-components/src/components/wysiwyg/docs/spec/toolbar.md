# Toolbar (`TB`)

The toolbar above the editing region. Source: Carbon text toolbar pattern
(anatomy, overflow, responsive) and WAI-ARIA toolbar pattern.

## TB-1 Groups

The toolbar MUST render one group per action group, in order (`AC-4`, `EL-5`),
each a bordered cluster of controls. Within a group, controls MUST follow
`order`. A group MUST render while at least one of its actions shows.

Verified by:
`extensions › Carbon text toolbar pattern › lays out the anatomy in order with sentence-case labels`

## TB-2 Sizes

`toolbar-size` (`sm` 32px, `md` 40px, `lg` 48px) MUST size every control, and
every menu at every level (`MN-7`).

Verified by:
`extensions › Carbon text toolbar pattern › sizes menus at every nesting level with the configured size`

## TB-3 Rows

Source: Carbon text toolbar, "Responsive versions of a text toolbar": one row at
large widths, two rows at medium widths, two rows and an overflow menu at small
widths.

With `toolbar-overflow="menu"` (default):

- Groups MUST wrap onto at most `toolbar-rows` rows (default `2`).
- Actions MUST move into the More menu only when the groups don't fit in that
  many rows.
- Given `toolbar-rows="1"`, the toolbar MUST keep one row.

With `toolbar-overflow="wrap"`, groups MUST wrap onto as many rows as needed and
no More menu MUST render.

Verified by:

- `extensions › Carbon text toolbar pattern › wraps onto two rows before moving actions into the More menu`
- `extensions › Carbon text toolbar pattern › keeps one row with toolbar-rows="1"`

## TB-4 Measuring

- The toolbar MUST measure each action's rendered width while it is shown, and
  each group's width beyond its actions (borders), and lay out the result the
  way a wrapping flex row does (`rowsNeeded`).
- A control or group with a CSS `min-inline-size` that grows (`flex-grow`) MUST
  be measured at that minimum (see `TB-12`).
- An action wider than the toolbar never fits: the toolbar MUST collapse actions
  until the remaining ones fit, and MUST NOT clip a control.
- The toolbar MUST measure again when its width changes, when `toolbar-size`,
  `toolbar-rows` or the groups change, and when a child dispatches
  `clabs-wysiwyg-relayout`.
- A width change MUST be measured before the browser paints (a `ResizeObserver`
  on a zero-height sizer), so no frame shows the old layout at the new width. An
  action shown again MUST keep its last measured width until it has rendered.
- Measuring the same result again MUST NOT trigger another render.

Verified by:

- `actions › toolbar layout › counts rows the way a wrapping flex row does`
- `actions › clabs-wysiwyg toolbar › moves actions that do not fit into a More menu`
- `actions › clabs-wysiwyg toolbar › measures again when a custom control asks with relayout`
- `extensions › Carbon text toolbar pattern › shows search as a field and never clips dropdown lists`

## TB-5 Collapse order

Actions MUST move into the More menu one at a time, in `collapseOrder`: lowest
`priority` first, and among equal priorities the last in toolbar order first.
Built-in priorities follow Carbon's small toolbar, which keeps the dropdowns,
text color, alignment, link and search:

| Priority | Actions                                                   |
| -------- | --------------------------------------------------------- |
| 30       | Typeface, Type size, Text style                           |
| 20       | Text color, Alignment, Link                               |
| 10       | Bold … Code, Highlight, List, Attachment, Image           |
| 0        | Undo, Redo, Cut, Copy, Paste, Blocks, Insert table, Table |

Verified by:

- `actions › toolbar layout › moves the lowest priority first, the last among equals first`
- `extensions › Carbon text toolbar pattern › wraps onto two rows before moving actions into the More menu`

## TB-6 Actions that never collapse

Actions with `collapse: false` MUST stay in the toolbar at any width, and their
room MUST be reserved first. Built-in: Search.

Verified by:
`extensions › Carbon text toolbar pattern › keeps search in the toolbar when space runs out`

## TB-7 More button

When any action is hidden, a More button (overflow menu horizontal icon,
labelled `core.more`, default "More") MUST render at the end of the last row. It
MUST open the More menu (`MN-1`) and toggle it closed when clicked again.

Verified by:
`actions › clabs-wysiwyg toolbar › moves actions that do not fit into a More menu`

## TB-8 Dropdowns and popovers are not clipped

The toolbar MUST NOT clip dropdown lists, menus or popovers, and MUST NOT scroll
sideways when one opens (`overflow-x: clip`, not `hidden`).

Verified by:
`extensions › Carbon text toolbar pattern › shows search as a field and never clips dropdown lists`

## TB-9 Keyboard

Source: Carbon text toolbar accessibility; WAI-ARIA toolbar.

- The toolbar MUST have `role="toolbar"` and the name `core.toolbar`.
- It MUST be one tab stop: `Tab` enters at the last focused control and leaves.
- `Left`/`Right` MUST move between enabled controls, wrapping; `Home`/`End` MUST
  move to the first and last.
- In a text field, `Left`/`Right` MUST move the caret, and MUST leave the field
  only at the start or end of its text with nothing selected.
- Keys inside popovers and nested groups (link field, picker) MUST NOT move
  toolbar focus.
- Closing a menu or popover with `Escape` MUST return focus to its trigger.

Verified by:

- `actions › clabs-wysiwyg toolbar › moves focus between enabled controls with arrow keys`
- `extensions › built-in extensions › keeps arrow keys inside text fields of the toolbar`
- `extensions › built-in extensions › leaves the search field with arrow keys at the edges of its text`
- More menu `Escape` returning focus: none yet.

## TB-10 Button states

Source: Carbon text toolbar, "Text toolbar button states": enabled, hover,
focus, active (selected) and disabled.

- Toggles, menu triggers and `input` triggers MUST show as selected while their
  `isActive` is true, e.g. List while the selection is in a list.
- Disabled actions MUST render disabled and MUST NOT run.
- Menu and picker triggers MUST show Carbon's corner caret.

Verified by:
`actions › clabs-wysiwyg toolbar › runs toggles and reflects their state`

## TB-11 Tooltips

Icon buttons MUST show their label as a tooltip on hover and focus, with the
shortcut when there is one, formatted per platform: Mac symbols run together
(`⌘⇧8`), otherwise key names joined with `+` (`Ctrl+Shift+8`, `Shift+Tab`).

Verified by:
`actions › formatShortcut › uses Mac symbols run together for shortcuts with Mod`,
`actions › formatShortcut › joins key names with + otherwise`

## TB-12 Dividers and growing controls

Source: Carbon text toolbar anatomy illustration: a divider separates each
dropdown and each cluster of buttons.

- Inside a group, a divider MUST separate an action from the one before it when
  their categories differ or either is a dropdown (`select`).
- Dropdowns MUST start at their minimum width (10rem, Type size 7rem) and, with
  search, MUST grow to share the free space in their row, so each row fills the
  toolbar.

Verified by:

- `extensions › Carbon text toolbar pattern › separates dropdowns and categories with dividers`
- `extensions › Carbon text toolbar pattern › grows dropdowns and search to fill their row`
