# Menus (`MN`)

The More menu, menu buttons and pickers. Source: Carbon menu usage, Carbon text
toolbar ("Text toolbar menus", "Overflow menu options").

## MN-1 More menu contents

The More menu MUST list exactly the actions hidden from the toolbar (`TB-5`),
grouped by their toolbar group, in toolbar order. Every action MUST appear
either in the toolbar or in the More menu, once.

Verified by:
`actions › clabs-wysiwyg toolbar › moves actions that do not fit into a More menu`

## MN-2 Dividers

Source: Carbon menu, "group them into sections, separated by divider lines";
text toolbar overflow illustration (lists, divider, Add file).

- Groups MUST be separated by dividers.
- Within a group shown flat, categories MUST be separated by dividers.
- No divider MUST sit next to a folded submenu within the same group.

Verified by:
`actions › buildMenu › lists groups flat, with dividers between groups and categories`

## MN-3 One submenu level

Source: Carbon menu, "Avoid multiple levels of nesting when it comes to
submenus."

- Actions that open a submenu of their own (`menu`, `select`) MUST stay at the
  top level of the More menu.
- Only runs of other actions MAY fold into a labelled submenu: a whole group
  when none of its actions opens a submenu (Edit, Blocks, Insert), otherwise a
  category with its own id (Style within Formatting).
- Therefore no submenu item MUST open a submenu.
- A folded submenu MUST be named by `group.<id>` or `category.<id>` (`AC-9`),
  defaulting to the built-in names (Edit, Formatting, Text style, Paragraph,
  Blocks, Insert, Table; History, Clipboard, Font, Style, Color, Columns, Rows,
  Cells) or the id in sentence case.

Verified by:

- `actions › buildMenu › never folds actions that open submenus of their own`
- `actions › buildMenu › names folds by group or category, overridable by labels`
- `extensions › Carbon text toolbar pattern › follows Carbon menu limits in the More menu`

## MN-4 At most 12 entries

Source: Carbon menu, "no more than 12 items" for context and overflow menus.

When the More menu would list more than 12 entries, foldable runs MUST fold,
largest first, until it lists 12 or fewer, or none is left to fold. Runs of one
action MUST NOT fold for length.

Verified by:

- `actions › buildMenu › folds the largest plain runs until at most 12 entries remain`
- `extensions › Carbon text toolbar pattern › follows Carbon menu limits in the More menu`

## MN-5 No checkmark column at the top

Source: Carbon menu, selectable items keep consistent alignment, so one
selectable item reserves a checkmark column for every item in that menu.

- A foldable run with toggles MUST fold when the More menu has other entries, so
  the top level reserves no checkmark column.
- A menu that has only toggles MAY stay flat.
- Each menu MUST reserve a checkmark column only for its own selectable items,
  not for items in its submenus.

Verified by:

- `actions › buildMenu › folds runs with toggles when they share the menu`
- `actions › buildMenu › keeps a menu of only toggles flat`
- `extensions › Carbon text toolbar pattern › reserves checkmark and icon columns only where a menu needs them`

## MN-6 Icons

Every menu item that can show an icon MUST show one: the action's icon, and for
a folded submenu the icon of its first action that has one (Style shows Bold).
Options of a `select` radio group show a checkmark instead.

Verified by:
`extensions › Carbon text toolbar pattern › reserves checkmark and icon columns only where a menu needs them`

## MN-7 Sizes

Every item at every level MUST carry the toolbar size, because Carbon sizes a
submenu from its parent element and otherwise falls back to `lg`.

Verified by:
`extensions › Carbon text toolbar pattern › sizes menus at every nesting level with the configured size`

## MN-8 Menu buttons

A `menu` action with `presentation: 'menu'` MUST open its children in a Carbon
menu below its trigger, separated by dividers where their category changes
(List: list types, divider, indentation; Table: columns, rows, cells, delete).

- `Up`/`Down` MUST move between items and `Enter` choose one.
- Choosing an item MUST run it and close the menu.
- `Escape` or a click outside MUST close it; in a submenu, `Left` MUST close the
  submenu.

Verified by:

- `extensions › built-in extensions › nests list types and indentation in one List menu`
- `extensions › built-in extensions › enables the table menu only inside a table`
- `actions › buildMenu › separates categories without folding when not asked to`

## MN-9 Pickers

Source: Carbon text toolbar, "Text toolbar menus": text color as a grid of
swatches, alignment as a row of icons. Built with the Carbon Labs style picker
(`clabs-style-picker`); the editor adds no picker of its own.

A `menu` action with `presentation: 'picker'` MUST, in the toolbar:

- render a `clabs-style-picker` with `autoalign`, headed by the action's label,
  its trigger the action's icon button;
- keep the trigger's icon out of the tab order (`tabindex="-1"`): Safari
  otherwise tabs to the icon of a popover trigger;
- hold one option per child: a color swatch for a child with `color`, its icon
  otherwise; the applied child selected;
- move focus to the selected option, or the first, when it opens;
- run a child and close, returning focus to the trigger, when it is chosen;
- close and return focus to the trigger on `Escape`;
- close when focus moves out of it, e.g. on `Tab`.

Arrow keys and type-ahead between options, closing on an outside click and
keeping the popover in the viewport are the style picker's.

In the More menu a picker MUST render as an ordinary submenu.

Built-in pickers: Text color (9 swatches) and Alignment (4 icons).

Verified by:

- `extensions › built-in extensions › picks text colors from a style picker`
- `extensions › built-in extensions › closes a picker when focus leaves it`
- `extensions › built-in extensions › picks alignments from a style picker of icons`

## MN-10 Dropdowns

A `select` action MUST render as a Carbon dropdown showing the current option,
without a visible label (the label is its accessible name). Choosing an option
MUST run the action with its value.

Verified by:

- `actions › clabs-wysiwyg toolbar › runs select actions with the chosen value`
- `extensions › Carbon text toolbar pattern › sets the type size and clears it with Default`

## MN-11 Pinned controls

`input` and `custom` actions can't be menu items. Chosen from the More menu,
their control MUST open in a popover below the More button and take focus.
`Escape` or its close button MUST close it and return focus to the More button.
It MUST stay open while the user works in it, e.g. typing a search.

Verified by:
`extensions › built-in extensions › pins a search from the More menu and keeps it open while typing`
(search only; Link: none yet)

## MN-12 Touch

Source: iOS Safari sends hover events before a tap's click and waits to see what
they change; it doesn't focus a tapped menu item, so the focused item blurs with
no `relatedTarget`.

- After a touch, hover MUST NOT open or close a submenu: a submenu opened by
  hover covers the menu, and the tap's click lands on the option now under the
  finger. Submenus MUST open on the tap's click, closing their siblings'.
- A press inside a menu MUST NOT close it, even when focus leaves for nowhere.
- A press outside the menu and its trigger MUST close it.

Verified by:

- `extensions › Carbon text toolbar pattern › opens submenus on the tap, not on hover, after a touch`
- `extensions › Carbon text toolbar pattern › keeps the More menu open when a tap does not take focus`
