# Actions (`AC`)

Extensions declare their commands as data, through `addActions()`. Surfaces
(toolbar, More menu, footer) decide how and where to render them. Source: ADR
0001, decisions 2 to 4.

## AC-1 Declaration

An extension MAY implement `addActions()`, returning action descriptors. Only
top-level extensions passed in `extensions` contribute; extensions added through
`addExtensions` MUST NOT, and their parent declares actions for them. Objects
that aren't tiptap extensions MUST be skipped without error.

Verified by:

- `actions › ActionRegistry › collects groups in extension order with declared actions`
- `actions › EditorController registry errors › skips toolbar-only objects and survives duplicate ids`

## AC-2 Descriptor fields

| Field          | Required | Meaning                                                                                      |
| -------------- | -------- | -------------------------------------------------------------------------------------------- |
| `id`           | yes      | Globally unique, namespaced, e.g. `core.bold`, `acme.ticket`. Key for `labels`.              |
| `group`        | no       | Toolbar group; defaults to the parent's, else the extension's.                               |
| `label`        | yes      | English label: tooltip, accessible name and menu item text.                                  |
| `category`     | no       | Subgroup within the group, e.g. `style` within `formatting` (`MN-3`). Defaults to the group. |
| `order`        | no       | Order within the group. Defaults to declaration order.                                       |
| `priority`     | no       | How long the action stays in the toolbar when space runs out (`TB-5`). Default `0`.          |
| `collapse`     | no       | `false` keeps the action in the toolbar when space runs out (`TB-6`). Default `true`.        |
| `icon`         | no       | Carbon icon descriptor, or a function of the action's state.                                 |
| `shortcut`     | no       | Shortcut shown in tooltips and menus, e.g. `Mod-b`. Display only.                            |
| `kind`         | no       | See `AC-3`. Default `button`.                                                                |
| `options`      | `select` | Choices: `{ value, label }`.                                                                 |
| `children`     | `menu`   | Child actions of a `menu`; extra buttons of an `input`.                                      |
| `presentation` | no       | `menu` (default) or `picker`, for a `menu` in the toolbar (`MN-9`).                          |
| `color`        | no       | CSS color of a child in a `picker`, shown as a swatch.                                       |
| `placeholder`  | `input`  | Placeholder of the field; overridable by `labels['<id>.placeholder']`.                       |
| `element`      | `custom` | Tag name of the element that renders the action.                                             |
| `surfaces`     | no       | Where it may appear: `toolbar`, `footer`, `context:<node>` (`AC-8`). Default `['toolbar']`.  |
| `run`          | no       | `(ctx, value?) => boolean`. Returns whether it ran; `false` rejects it.                      |
| `isEnabled`    | no       | `(ctx) => boolean`. Default `true`.                                                          |
| `isActive`     | no       | `(ctx) => boolean`, for `toggle`, `menu` and `input`.                                        |
| `value`        | no       | `(ctx) => unknown`, for `select`, `input`, `custom` and `menu`.                              |
| `reveal`       | no       | `(ctx) => boolean`, for `input`: opens the field without moving focus (`EX-10`).             |

Verified by:

- `actions › ActionRegistry › collects groups in extension order with declared actions`
- `actions › ActionRegistry groups › defaults groups to the parent group, then to the extension name`

## AC-3 Kinds

| Kind     | Toolbar                                                           | Menu                                   |
| -------- | ----------------------------------------------------------------- | -------------------------------------- |
| `button` | Ghost icon button.                                                | Menu item.                             |
| `toggle` | Icon button, selected while active.                               | Selectable item, checked while active. |
| `danger` | Danger ghost icon button.                                         | Danger menu item.                      |
| `select` | Carbon dropdown of `options` showing `value`.                     | Submenu with a radio group.            |
| `menu`   | Icon button with a caret, opening a menu or picker of `children`. | Submenu of `children`.                 |
| `input`  | Icon button opening a popover with a field, Apply and Close.      | Item that pins the field (`MN-11`).    |
| `custom` | The element named by `element`.                                   | Item that pins the element (`MN-11`).  |

Verified by:

- `actions › clabs-wysiwyg toolbar › runs toggles and reflects their state`
- `actions › clabs-wysiwyg toolbar › runs select actions with the chosen value`
- `actions › clabs-wysiwyg toolbar › renders menu children with their own state and announces results`
- `extensions › built-in extensions › links the selection through the input action and rejects invalid URLs`
- `extensions › built-in extensions › searches through the custom search element and focuses it on Mod-f`

## AC-4 Registry

- Groups MUST be ordered by the first extension that declares them; actions
  within a group by `order`.
- Menu children MUST be registered too, so they can run and report state.
- A duplicate `id` MUST be reported with `console.error`, and the editor MUST
  keep working without actions rather than throw.

Verified by:

- `actions › ActionRegistry › registers menu children and rejects duplicate ids`
- `actions › EditorController registry errors › skips toolbar-only objects and survives duplicate ids`

## AC-5 State

Each action's state is `{ enabled, active, value, reveal }`, computed from the
editor after every transaction.

- The store MUST notify only actions whose state changed, so a selection change
  re-renders only those controls.
- `value` results MUST compare by identity; an action returns the same object
  until its value changes.
- Only actions with listeners MUST be recomputed after a transaction; any other
  is computed when read. A store pass then costs only what is on screen.

Verified by:

- `actions › StateStore › notifies only actions whose state changed`
- `actions › StateStore › computes actions without listeners when read`
- `actions › clabs-wysiwyg toolbar › re-renders only the actions whose state changes on selection`

## AC-6 Running

- Running a disabled action MUST do nothing and return `false`.
- A surface MUST close its menu or popover only when `run` returns `true`, so
  rejected input (an invalid URL) stays for correction.

Verified by:

- `actions › StateStore › does not run disabled actions`
- `extensions › built-in extensions › links the selection through the input action and rejects invalid URLs`

## AC-7 Host context

`ctx.host` MUST provide:

- `announce(message)`: speaks through the element's live region.
- `localize(id, fallback)`: resolves labels (`AC-9`).
- `invalidate(ids?)`: recomputes state that doesn't depend on the document.
- `emit(type, detail?)`: dispatches `clabs-wysiwyg-<type>` from the element.

Outside actions, e.g. in a ProseMirror plugin, extensions read the same host
with `hostOf(editor)`. Extensions MUST NOT reach the element in other ways (the
0.x `editor.component` back-reference is gone).

Verified by:

- `actions › clabs-wysiwyg toolbar › renders menu children with their own state and announces results`
- `extensions › built-in extensions › declare all their controls as actions, without inline styles or back-references`

## AC-8 Surfaces

Actions appear on the surfaces in `surfaces`. `toolbar` is the toolbar and its
More menu. `footer` renders below the editing region, at its start. A top-level
action without `surfaces` is on `toolbar`; a menu child is only on the surfaces
it names.

`context:<node>` is a context menu inside a `<node>`, e.g. `context:table`:

- A right-click inside the node MUST open a `clabs-wysiwyg-menu` at the pointer,
  moving the cursor there unless the selection already covers it (cells chosen
  to merge). The context menu key and Shift+F10 MUST open it at the cursor.
- Its actions are grouped and divided as in the More menu, without folding.
- Choosing an item, Escape or a press outside closes it.
- Where no `context:` surface applies, and when the editor is read-only or
  disabled, the browser's own menu MUST open.

Verified by:

- `extensions › Carbon text toolbar pattern › lists attached files below the text and removes them`
- `extensions › built-in extensions › opens the table actions in a context menu inside a table`

## AC-9 Labels

`labels` overrides any label by key:

| Key                                  | Labels                                    |
| ------------------------------------ | ----------------------------------------- |
| `<action id>`                        | The action, e.g. `core.bold`.             |
| `<action id>.<value>`                | An option of a `select`.                  |
| `<action id>.placeholder`            | The field of an `input`.                  |
| `group.<id>`                         | A group folded in the More menu (`MN-3`). |
| `category.<id>`                      | A category folded in the More menu.       |
| `core.more`                          | The More button and menu.                 |
| `core.context-menu`                  | The context menu's accessible name.       |
| `core.toolbar`                       | The toolbar's accessible name.            |
| `core.close`                         | Close buttons.                            |
| `core.invalid-url`, `core.copied`, … | Announcements.                            |

Verified by:

- `actions › clabs-wysiwyg toolbar › applies label overrides by action id`
- `actions › buildMenu › names folds by group or category, overridable by labels`

## AC-10 Changing built-in actions

A product MUST be able to keep, replace or remove built-in actions by extending
the extension and filtering `this.parent()` in `addActions()`, without forking.

Verified by:
`extensions › built-in extensions › pins a search from the More menu and keeps it open while typing`
(overrides `collapse` this way)
