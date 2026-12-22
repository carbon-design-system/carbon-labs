# Accessibility (`A11Y`)

Accessibility requirements that span the component. Toolbar and menu keyboard
behaviour is specified in `TB-9`, `MN-8` and `MN-9`; this file collects the rest
and the full keyboard map. Target: WCAG 2.2 AA.

## A11Y-1 Automated checks

The element's shadow DOM MUST pass axe-core with no violations, with and without
a toolbar.

Verified by:
`wysiwyg › rendering › renders with no attributes and an accessible editing region`,
`actions › clabs-wysiwyg toolbar › renders an accessible toolbar from actions`

## A11Y-2 Names and roles

- Editing region: `role="textbox"`, `aria-multiline`, name from `label`,
  `aria-readonly`, `aria-required` and `aria-placeholder` as applicable (`EL-1`,
  `EL-6`, `EL-8`).
- Toolbar: `role="toolbar"`, name `core.toolbar` (`TB-9`).
- Every control MUST have an accessible name from its label: icon buttons and
  menu items by label, dropdowns by `label`, pickers by their heading.

Verified by:
`actions › clabs-wysiwyg toolbar › renders an accessible toolbar from actions`

## A11Y-3 Announcements

Results that aren't visible where focus is MUST be announced through one polite
live region (`role="status"`) in the element: invalid URLs, copied text,
attached and rejected files, search match counts. Repeating a message MUST
announce it again.

Verified by:
`actions › clabs-wysiwyg toolbar › renders menu children with their own state and announces results`

## A11Y-4 Focus

- Focus MUST NOT be lost when a control re-renders on a selection change.
- Opening a menu MUST focus its first item; opening a picker its selected or
  first option; opening a field its input.
- Closing any of these with `Escape` MUST return focus to its trigger.
- The More button MUST keep focus while its menu opens and closes by click.

Verified by:

- `actions › clabs-wysiwyg toolbar › re-renders only the actions whose state changes on selection`
- `extensions › built-in extensions › picks text colors from a style picker`

## A11Y-5 Keyboard map

| Where               | Keys                           | Result                                                |
| ------------------- | ------------------------------ | ----------------------------------------------------- |
| Page                | `Tab`, `Shift+Tab`             | Into and out of the toolbar, then the editing region. |
| Toolbar             | `Left`, `Right`                | Previous, next control (wraps).                       |
| Toolbar             | `Home`, `End`                  | First, last control.                                  |
| Toolbar             | `Enter`, `Space`               | Run, or open a menu, picker, dropdown or field.       |
| Menu                | `Up`, `Down`                   | Previous, next item.                                  |
| Menu                | `Right`, `Enter`               | Open a submenu.                                       |
| Submenu             | `Left`                         | Close the submenu.                                    |
| Menu                | `Enter`                        | Run the item and close.                               |
| Picker              | Arrow keys                     | Previous, next option (the style picker's).           |
| Field               | `Enter`                        | Apply.                                                |
| Menu, picker, field | `Escape`                       | Close and return focus to the trigger.                |
| Editing region      | Shortcuts in `EX-2` to `EX-13` | Run the action.                                       |
| Editing region      | `Mod-f`                        | Focus search (`EX-12`).                               |

## A11Y-6 Tooltips

Icon-only controls MUST show their label (and shortcut) as a tooltip on hover
and keyboard focus (`TB-11`).

Verified by: none yet.

## A11Y-7 Motion and color

- Colors MUST come from Carbon tokens, so high-contrast and dark themes apply
  (`EL-12`).
- Selected state MUST NOT rely on color alone: selected icon buttons use
  Carbon's selected style, picker options the style picker's selected style,
  menu items a checkmark.

Verified by:
`extensions › built-in extensions › picks text colors from a style picker`
