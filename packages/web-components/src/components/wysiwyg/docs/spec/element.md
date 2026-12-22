# Element (`EL`)

The `clabs-wysiwyg` custom element: a form-associated rich text field.

## EL-1 Rendering with no configuration

The element MUST render an editable region with no attributes or extensions set.
The region MUST have `role="textbox"`, `aria-multiline="true"` and the
accessible name from `label` (default "Rich text editor"). With no extension
that declares toolbar actions, the toolbar MUST NOT render.

Verified by:

- `wysiwyg › rendering › renders with no attributes and an accessible editing region`
- `wysiwyg › rendering › omits the toolbar when no extension renders one`

## EL-2 Properties

| Property          | Attribute          | Type                     | Default              |
| ----------------- | ------------------ | ------------------------ | -------------------- |
| `value`           | `value`            | `string` (HTML)          | `''`                 |
| `json`            | –                  | `JSONContent \| null`    | –                    |
| `extensions`      | –                  | `AnyExtension[]`         | `[]`                 |
| `toolbar`         | –                  | `string[]`               | unset (all groups)   |
| `toolbarSize`     | `toolbar-size`     | `'sm' \| 'md' \| 'lg'`   | `'md'`               |
| `toolbarOverflow` | `toolbar-overflow` | `'menu' \| 'wrap'`       | `'menu'`             |
| `toolbarRows`     | `toolbar-rows`     | `number`                 | `2`                  |
| `labels`          | –                  | `Record<string, string>` | `{}`                 |
| `readonly`        | `readonly`         | `boolean`                | `false`              |
| `disabled`        | `disabled`         | `boolean`                | `false`              |
| `placeholder`     | `placeholder`      | `string`                 | `''`                 |
| `label`           | `label`            | `string`                 | `'Rich text editor'` |
| `name`            | `name`             | `string`                 | `''`                 |
| `required`        | `required`         | `boolean`                | `false`              |
| `editor`          | –                  | `Editor \| null`         | read-only            |

Every property MUST take effect when changed after the element is created.
`editor` is an escape hatch to the tiptap editor and is not covered by semantic
versioning.

Verified by: the tests under `EL-3` to `EL-8`.

## EL-3 Value

- `value` MUST be the document as HTML, and MUST be `''` when the document is
  empty, including a document with a single empty paragraph.
- Setting `value` or `json` MUST replace the document.
- Setting `value` or `json` from code MUST NOT emit `clabs-wysiwyg-change`.

Verified by:

- `wysiwyg › rendering › renders initial value and exposes parts`
- `wysiwyg › reactive properties › updates the document when value changes after creation`
- `wysiwyg › reactive properties › does not emit a change event for programmatic value changes`
- `wysiwyg › events › reports an empty document as an empty string`

## EL-4 Extensions

Changing `extensions` MUST recreate the editor with the new extensions and MUST
keep the current document. The element MUST emit `clabs-wysiwyg-ready` again
with the new editor.

Verified by:
`wysiwyg › reactive properties › recreates the editor and keeps content when extensions change`

## EL-5 Toolbar selection

`toolbar` lists group ids to show, in that order. Unset MUST show every group in
extension order; `[]` MUST hide the toolbar. Unknown ids MUST be ignored.

Verified by:
`actions › clabs-wysiwyg toolbar › shows only the groups listed in toolbar, in that order`

## EL-6 Read-only

Given `readonly`, the document MUST NOT be editable, the toolbar MUST NOT
render, the region MUST have `aria-readonly="true"`, and the value MUST still be
submitted with a form.

Verified by:
`wysiwyg › reactive properties › toggles editing with readonly and hides the toolbar`

## EL-7 Disabled

Given `disabled`, or a disabled ancestor `<fieldset>`, the document MUST NOT be
editable, the toolbar MUST be `inert`, and the value MUST NOT be submitted.

Verified by:

- `wysiwyg › reactive properties › disables editing and makes the toolbar inert`
- `wysiwyg › forms › is disabled by a disabled fieldset and not submitted`

## EL-8 Placeholder

The placeholder MUST show only while the document is empty and MUST be exposed
as `aria-placeholder`.

Verified by:
`wysiwyg › reactive properties › shows the placeholder only while empty`

## EL-9 Events

All events MUST bubble and be composed.

| Event                              | Detail           | When                                                            |
| ---------------------------------- | ---------------- | --------------------------------------------------------------- |
| `clabs-wysiwyg-change`             | `{ html, json }` | The user changes the document; one event per synchronous burst. |
| `clabs-wysiwyg-focus`              | –                | The editing region gains focus.                                 |
| `clabs-wysiwyg-blur`               | –                | The editing region loses focus.                                 |
| `clabs-wysiwyg-ready`              | `{ editor }`     | The editor is created or recreated.                             |
| `clabs-wysiwyg-attachments-change` | `{ files }`      | Files are attached or removed (`EX-13`).                        |

Changes MUST be batched with a microtask, not an animation frame, so they are
delivered in hidden tabs too.

Verified by:

- `wysiwyg › events › emits one change event per burst of edits with html and json`
- `wysiwyg › events › emits focus and blur`

## EL-10 Forms

The element MUST be form-associated: it MUST submit `value` under `name`, MUST
be invalid (`valueMissing`) while `required` and empty, and MUST restore its
initial value on form reset.

Verified by:

- `wysiwyg › forms › submits the value under its name`
- `wysiwyg › forms › is invalid while required and empty`
- `wysiwyg › forms › restores the initial value on form reset`

## EL-11 Methods

`focus()` MUST focus the editing region and `blur()` MUST remove focus from it.

Verified by: `wysiwyg › events › emits focus and blur`

## EL-12 Styling API

- Parts: `container`, `toolbar`, `editor`, `footer`.
- Custom properties: `--clabs-wysiwyg-min-height`, `--clabs-wysiwyg-max-height`,
  `--clabs-wysiwyg-editor-padding`.
- Without a set height the region MUST grow with its content. Given a height on
  the element or a max height, the region MUST scroll and the toolbar MUST stay
  visible.
- All colors MUST come from Carbon tokens, so themes and `cds-layer` apply.
  Extensions MUST NOT inject `<style>` elements.

Verified by:

- `wysiwyg › rendering › renders initial value and exposes parts` (parts)
- `extensions › built-in extensions › declare all their controls as actions, without inline styles or back-references`
- Custom properties: none yet.

## EL-13 Lifecycle

Removing the element MUST destroy the editor and its listeners. Reattaching it
MUST create a new editor with the same value.

Verified by:
`wysiwyg › lifecycle › destroys the editor on removal and recreates it on reattach`

## EL-14 No 0.x aliases (removed)

1.0 MUST NOT support the 0.x `content` property, the `content-change` event or
`toolbarRender`. Plain-object extensions, such as 0.x `{ name, toolbarRender }`,
MUST be skipped without error (`AC-1`).

## EL-15 Headless core

`EditorController`, `ActionRegistry` and `StateStore` MUST work without Lit or
Carbon, so products can build their own UI. Nothing under `core/` may import Lit
or Carbon.

Verified by: `wysiwyg › EditorController › works without Lit or Carbon`
