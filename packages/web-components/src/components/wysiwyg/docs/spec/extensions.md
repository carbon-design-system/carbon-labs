# Built-in extensions (`EX`)

Each built-in extension, with the actions it declares. Shortcuts are written in
tiptap notation (`Mod` is `⌘` on macOS and `Ctrl` elsewhere).

## EX-1 The Carbon text toolbar set

Source: Carbon text toolbar anatomy.

Given
`History, Clipboard, Typeface, TypeSize, TextFormatting, TextColor, Alignment, Lists, Attachment, Insert, Search`,
in that order, the toolbar MUST show the pattern's anatomy in order, with
sentence-case labels:

| Anatomy       | Group        | Controls                                                 |
| ------------- | ------------ | -------------------------------------------------------- |
| 1. Actions    | `actions`    | Undo, Redo, Cut, Copy, Paste                             |
| 2. Formatting | `formatting` | Typeface, Type size, Bold, Italic, Underline, Text color |
| 3. Paragraph  | `paragraph`  | Alignment, List                                          |
| 4. Attachment | `attachment` | Attachment, Link                                         |
| 5. Search     | `search`     | Search                                                   |

Controls the pattern doesn't name MUST be opt-in: strikethrough, inline code,
highlight, images, and the Typography, Blocks and Tables extensions.

Verified by:
`extensions › Carbon text toolbar pattern › lays out the anatomy in order with sentence-case labels`

## EX-2 History

| Id          | Label | Kind   | Group / category  | Shortcut               |
| ----------- | ----- | ------ | ----------------- | ---------------------- |
| `core.undo` | Undo  | button | `actions/history` | `Mod-z`                |
| `core.redo` | Redo  | button | `actions/history` | `Mod-Shift-z`, `Mod-y` |

Each MUST be enabled only when there is something to undo or redo.

Verified by:
`extensions › built-in extensions › enables undo, redo and the clipboard only when they can act`

## EX-3 Clipboard

| Id           | Label | Group / category    | Enabled when               | Shortcut |
| ------------ | ----- | ------------------- | -------------------------- | -------- |
| `core.cut`   | Cut   | `actions/clipboard` | Editable, with a selection | `Mod-x`  |
| `core.copy`  | Copy  | `actions/clipboard` | With a selection           | `Mod-c`  |
| `core.paste` | Paste | `actions/clipboard` | Editable                   | `Mod-v`  |

Copy MUST announce `core.copied` ("Copied") when it succeeds.

Verified by:
`extensions › built-in extensions › enables undo, redo and the clipboard only when they can act`
(enabled states; the announcement: none yet)

## EX-4 Typeface and TypeSize

| Id               | Label     | Kind   | Group / category  | Priority | Options                                                                                                |
| ---------------- | --------- | ------ | ----------------- | -------- | ------------------------------------------------------------------------------------------------------ |
| `core.typeface`  | Typeface  | select | `formatting/font` | 30       | IBM Plex Sans (default), IBM Plex Serif, IBM Plex Mono, Arial, Helvetica, Times New Roman, Courier New |
| `core.type-size` | Type size | select | `formatting/font` | 30       | Default, 12, 14, 16, 18, 20, 24, 28, 32 (px)                                                           |

Choosing Default MUST remove the size.

Verified by:
`extensions › Carbon text toolbar pattern › sets the type size and clears it with Default`

## EX-5 TextFormatting

| Id               | Label         | Shortcut      | Default |
| ---------------- | ------------- | ------------- | ------- |
| `core.bold`      | Bold          | `Mod-b`       | shown   |
| `core.italic`    | Italic        | `Mod-i`       | shown   |
| `core.underline` | Underline     | `Mod-u`       | shown   |
| `core.strike`    | Strikethrough | `Mod-Shift-s` | opt-in  |
| `core.code`      | Code          | `Mod-e`       | opt-in  |

All are toggles in `formatting/style`, priority 10. Option `marks` lists the
marks to show, in order. Every mark MUST still parse from content and respond to
its shortcut when not shown.

Verified by:
`actions › clabs-wysiwyg toolbar › runs toggles and reflects their state`

## EX-6 TextColor

- `core.text-color`, Text color: `menu`, a picker of color swatches, in
  `formatting/color`, priority 20. Children `core.text-color-<token>` for the
  Carbon tokens text-primary, text-secondary, text-placeholder, link-primary,
  support-info, support-success, support-error, support-warning and
  support-caution-major. The trigger icon MUST show the current color.
- Option `highlight` (default `false`) adds `core.highlight`, Highlight: a menu
  with Mark (`Mod-Shift-h`), Deletion and Insertion, priority 10.
- Colors MUST be stored as `var(--cds-<token>)` so they follow the theme.

Verified by:

- `extensions › built-in extensions › colors text and shows the color in the menu icon`
- `extensions › built-in extensions › picks text colors from a style picker`

## EX-7 Alignment

`core.align`, Alignment: `menu`, a picker of icons, in `paragraph`, priority 20.
Children Align left (`Mod-Shift-l`), Align center (`Mod-Shift-e`), Align right
(`Mod-Shift-r`), Justify (`Mod-Shift-j`), applying to paragraphs and headings.
The trigger icon MUST show the current alignment.

Verified by:

- `extensions › built-in extensions › reflects the current alignment in the menu icon`
- `extensions › built-in extensions › picks alignments from a style picker of icons`

## EX-8 Lists

**Departure:** the pattern shows five buttons; one List menu saves toolbar
space.

`core.list`, List: `menu` in `paragraph`, priority 10. Its icon MUST show the
innermost list at the selection, and it MUST be active while the selection is in
any list.

| Child               | Label         | Category | Shortcut      |
| ------------------- | ------------- | -------- | ------------- |
| `core.bullet-list`  | Bulleted list | `list`   | `Mod-Shift-8` |
| `core.checked-list` | Checked list  | `list`   | `Mod-Shift-9` |
| `core.ordered-list` | Numbered list | `list`   | `Mod-Shift-7` |
| `core.indent`       | Indent more   | `indent` | `Tab`         |
| `core.outdent`      | Indent less   | `indent` | `Shift-Tab`   |

Indentation MUST work for list items and checked items.

Verified by:

- `extensions › built-in extensions › nests list types and indentation in one List menu`
- `extensions › built-in extensions › indents task items as well as list items`

## EX-9 Typography and Blocks

- `core.text-style`, Text style: `select` in `typography`, priority 30, options
  Paragraph and Heading 1 to 6.
- `core.code-block`, Code block (`Mod-Alt-c`), and `core.blockquote`, Blockquote
  (`Mod-Shift-b`): toggles in `blocks`.

Verified by:

- `actions › clabs-wysiwyg toolbar › runs select actions with the chosen value`
- `extensions › built-in extensions › toggles code blocks and blockquotes`

## EX-10 Insert

- `core.link`, Link: `input` in `attachment`, priority 20. Applying a URL links
  the selection; `https://` MUST be added when missing; a URL without a host
  such as `example.com` or `localhost` MUST be rejected, announced as
  `core.invalid-url`, and kept in the field. An empty field MUST remove the
  link. Selecting link text MUST reveal the field without moving focus, and
  closing it MUST keep it closed until the selection moves.
- Option `image` (default `false`) adds `core.image`, Image: `input` for an
  image URL, priority 10.

Verified by:

- `extensions › built-in extensions › links the selection through the input action and rejects invalid URLs`
- `extensions › built-in extensions › inserts an image by URL and rejects invalid ones`

## EX-11 Tables

- `core.insert-table`, Insert table: in `attachment/table`, inserting a 3×3
  table with a header row.
- `core.table`, Table: `menu` in `table`, enabled only inside a table, with
  children by category: columns (add before, add after, delete), rows (add
  before, add after, delete), cells (merge, split), delete (delete table).
  Delete actions are `danger`.
- Inserting a table MUST leave a paragraph after it, so the cursor can leave the
  table; the cursor stays in its first cell.
- The children MUST also be on `context:table`: a right-click in a table, or the
  context menu key or Shift+F10, opens them in a context menu (`AC-8`).

Verified by:

- `extensions › built-in extensions › enables the table menu only inside a table`
- `extensions › built-in extensions › keeps a paragraph after an inserted table`
- `extensions › built-in extensions › opens the table actions in a context menu inside a table`

## EX-12 Search

**Departure:** the pattern shows a search button that expands; the field is
always shown so search is visible and one click away.

`core.search`, Search: `custom` field in `search`, `collapse: false`, at least
10rem, growing into the row's free space (`TB-12`).

- Typing MUST highlight matches, case-insensitive, and show the count in a tag
  inside the field, announced to screen readers.
- The tag's and the field's close buttons MUST clear the search.
- `Mod-f` MUST focus the field and search for the selected text; without a
  visible field the browser's find MUST open.
- The search MUST persist while the document is edited.

> The pattern marks keyword search as not yet available for production use.

Verified by:

- `extensions › built-in extensions › searches through the custom search element and focuses it on Mod-f`
- `extensions › built-in extensions › pins a search from the More menu and keeps it open while typing`
- `extensions › built-in extensions › leaves the search field with arrow keys at the edges of its text`

## EX-13 Attachment

`core.attach`, Attachment: button in `attachment`, priority 10, opening the file
picker. Options: `accept`, `multiple` (default `true`), `maxSize` in bytes (`0`:
no limit).

- Files dropped on the document MUST be attached, not inserted, while the editor
  is editable.
- Files that don't match `accept`, or are larger than `maxSize`, MUST be
  rejected, picked or dropped, and the counts announced.
- Attached files MUST be listed in the `footer` surface (`core.attachments`),
  each with a remove button, and kept in `editor.storage.attachment.files`.
- Changes MUST emit `clabs-wysiwyg-attachments-change` with `{ files }`. Files
  are not part of the document; uploading them is up to the product.

Verified by:

- `extensions › Carbon text toolbar pattern › lists attached files below the text and removes them`
- `extensions › Carbon text toolbar pattern › attaches files dropped on the document that meet the options`

## EX-14 No save control (removed)

The editor MUST NOT render a save control or claim `Mod-s`. Products save it
like any form field: through form submission (`EL-10`), `value`, or
`clabs-wysiwyg-change` (`EL-9`). `SaveDraft` and `clabs-wysiwyg-save-draft` were
removed in 1.0.
