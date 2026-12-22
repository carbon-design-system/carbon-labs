<p align="center">
  <a href="https://www.carbondesignsystem.com">
    <img alt="Carbon Design System" src="https://user-images.githubusercontent.com/3901764/57545698-ce5f2380-7320-11e9-8682-903df232d7b0.png" width="100%" />
  </a>
</p>
<h1 align="center">
  Carbon Labs WYSIWYG Editor
</h1>

> A rich text editor component built with TipTap and Carbon Design System

## Overview

> Behaviour is specified in [`docs/spec`](docs/spec/README.md). Change the spec
> first, then the tests, then the code.

The WYSIWYG (What You See Is What You Get) editor is a comprehensive rich text
editing component that provides a full-featured editing experience with Carbon
Design System styling. Built on [TipTap](https://tiptap.dev/), it offers
extensibility, accessibility, and seamless integration with Carbon components.

## Carbon text toolbar pattern

The default toolbar follows the
[Carbon text toolbar pattern](https://www.carbondesignsystem.com/building-blocks/core/patterns/text-toolbar):
its anatomy, order, labels and interactions. Use these extensions, in this
order, to get it:

```javascript
import {
  History,
  Clipboard,
  Typeface,
  TypeSize,
  TextFormatting,
  TextColor,
  Alignment,
  Lists,
  Attachment,
  Insert,
  Search,
} from '@carbon-labs/wc-wysiwyg/es/index.js';
```

| Anatomy       | Group        | Controls                                                              |
| ------------- | ------------ | --------------------------------------------------------------------- |
| 1. Actions    | `actions`    | Undo, Redo, Cut, Copy, Paste                                          |
| 2. Formatting | `formatting` | Typeface, Type size, Bold, Italic, Underline, Text color              |
| 3. Paragraph  | `paragraph`  | Alignment, List (Bulleted, Checked, Numbered list, Indent more, less) |
| 4. Attachment | `attachment` | Attachment, Link                                                      |
| 5. Search     | `search`     | Search                                                                |

- Groups appear in the order their extensions are listed.
- The list types and indentation share one List menu, a deliberate departure
  from the pattern's separate buttons to save toolbar space.
- Text color and Alignment open a Carbon Labs style picker
  (`@carbon-labs/wc-style-picker`), as in the pattern's illustrations: a grid of
  color swatches with the applied color selected, and a row of alignment icons.
  Arrow keys move between them and `Escape` closes them. List is a Carbon menu:
  `Up`/`Down` move between options and `Enter` chooses one.
- As in the pattern's responsive versions, the toolbar wraps onto up to two rows
  (`toolbar-rows`) before anything moves into the More menu. Actions then move
  one at a time, lowest `priority` first, so at small widths the dropdowns, text
  color, alignment, link and search stay. Search never moves
  (`collapse: false`).
- The More menu follows Carbon menu guidance: at most 12 entries, one submenu
  level, and dividers between groups and categories. Controls that open their
  own submenu (Typeface, Text color, List, Table) stay at the top; runs of plain
  buttons fold into a submenu named after their group or category (Edit, Style,
  Blocks, Insert). Rename one with `labels['group.<id>']` or
  `labels['category.<id>']`. Controls that need a field, such as Link and
  Search, open below the More button when chosen there.
- The Link button opens a field; the link button next to it applies the URL.
  Selecting link text reopens the field to edit the link, and applying an empty
  field removes it. Close it with its close button, `Escape` or a click outside.
- Search is always a field in the toolbar, not a button that expands: a
  deliberate departure from the pattern, so search is visible and one click
  away. The field is at least 10rem and grows with the dropdowns to fill its
  row. The match count shows in a tag in the field; the tag's or the field's
  close button clears the search. The search stays while you edit the text.
- Attached files are listed below the text, in the `footer` part, each with a
  remove button.

Controls the pattern doesn't name are opt-in: strikethrough and inline code
(`TextFormatting.configure({ marks })`), highlight
(`TextColor.configure({ highlight: true })`), images
(`Insert.configure({ image: true })`), and the `Typography`, `Blocks` and
`Tables` extensions.

> The pattern marks keyword search as not yet available for production use.
> `Search` follows its interaction, but review it with your design team before
> shipping it.

## Features

- **Rich Text Editing** - Bold, italic, underline, strikethrough, inline code
- **Typography** - Six heading levels and paragraph formatting
- **Lists** - Bullet lists, numbered lists, and interactive task lists
- **Tables** - Full table editing with merge/split and row/column operations
- **Styling** - Text alignment, colors using Carbon tokens, highlighting
- **Search** - Real-time in-editor search with match highlighting
- **Code & Quotes** - Code blocks and blockquotes
- **Media** - Insert and edit links and images with resizing
- **History** - Full undo/redo with keyboard shortcuts
- **Accessible** - Keyboard navigation, ARIA labels, screen reader support
- **Extensible** - Built on TipTap's extension system

## Getting started

### Installation

Install `@carbon-labs/wc-wysiwyg` to use this component.

```bash
npm install @carbon-labs/wc-wysiwyg
```

or

```bash
yarn add @carbon-labs/wc-wysiwyg
```

### Basic Usage

```javascript
import '@carbon-labs/wc-wysiwyg/es/index.js';
import {
  History,
  TextFormatting,
  Typography,
  Lists,
} from '@carbon-labs/wc-wysiwyg/es/index.js';

// Get the editor element
const editor = document.querySelector('clabs-wysiwyg');

// Configure extensions
editor.extensions = [History, TextFormatting, Typography, Lists];

// Set initial content
editor.value = '<p>Start typing...</p>';

// Listen for changes
editor.addEventListener('clabs-wysiwyg-change', (e) => {
  console.log('HTML:', e.detail.html);
});
```

### HTML

```html
<clabs-wysiwyg
  toolbar-size="md"
  name="body"
  placeholder="Start writing…"
  value="<p>Initial content</p>">
</clabs-wysiwyg>
```

## Extensions

The editor's functionality is provided through extensions. Import and use only
the extensions you need:

### Core Extensions

```javascript
import {
  History, // Undo and redo
  Clipboard, // Cut, copy and paste
  TextFormatting, // Bold, italic, underline; strikethrough and code opt-in
  Typography, // Headings and paragraphs
} from '@carbon-labs/wc-wysiwyg/es/index.js';
```

### List Extensions

```javascript
import {
  Lists, // Bulleted, checked and numbered lists, indent
} from '@carbon-labs/wc-wysiwyg/es/index.js';
```

### Advanced Extensions

```javascript
import {
  Tables, // Table editing
  Alignment, // Text alignment
  TextColor, // Text color; highlight opt-in
  Search, // In-editor search
  Blocks, // Code blocks and blockquotes
  Insert, // Links; images opt-in
  Typeface, // Typeface selection
  TypeSize, // Type size selection
  Attachment, // Attach files, listed below the text
} from '@carbon-labs/wc-wysiwyg/es/index.js';
```

### Complete Example

```javascript
import '@carbon-labs/wc-wysiwyg/es/index.js';
import {
  History,
  TextFormatting,
  Typography,
  Lists,
  Tables,
  Alignment,
  TextColor,
  Search,
  Blocks,
  Insert,
  Typeface,
} from '@carbon-labs/wc-wysiwyg/es/index.js';

const editor = document.querySelector('clabs-wysiwyg');

// Use all extensions
editor.extensions = [
  History,
  TextFormatting,
  Typography,
  Lists,
  Tables,
  Alignment,
  TextColor,
  Search,
  Blocks,
  Insert,
  Typeface,
];
```

## API

### Properties

All properties can be changed after the editor is created.

| Property          | Attribute          | Type                     | Default              | Description                                                                                                          |
| ----------------- | ------------------ | ------------------------ | -------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `value`           | `value`            | `string`                 | `''`                 | Content as HTML. An empty document is `''`.                                                                          |
| `json`            | –                  | `JSONContent \| null`    | –                    | Content as tiptap JSON.                                                                                              |
| `extensions`      | –                  | `Array<Extension>`       | `[]`                 | Extensions. Changing them recreates the editor and keeps the content.                                                |
| `toolbarSize`     | `toolbar-size`     | `'sm' \| 'md' \| 'lg'`   | `'md'`               | Size of toolbar buttons.                                                                                             |
| `readonly`        | `readonly`         | `boolean`                | `false`              | Hides the toolbar and prevents editing. The value is still submitted.                                                |
| `disabled`        | `disabled`         | `boolean`                | `false`              | Prevents editing and interaction. The value is not submitted.                                                        |
| `placeholder`     | `placeholder`      | `string`                 | `''`                 | Shown while the document is empty.                                                                                   |
| `label`           | `label`            | `string`                 | `'Rich text editor'` | Accessible name of the editing region.                                                                               |
| `name`            | `name`             | `string`                 | `''`                 | Form field name.                                                                                                     |
| `required`        | `required`         | `boolean`                | `false`              | Fails form validation while the document is empty.                                                                   |
| `editor`          | –                  | `Editor \| null`         | –                    | Read-only. The underlying tiptap editor: an escape hatch, not semver-stable.                                         |
| `toolbar`         | –                  | `string[]`               | –                    | Group ids to show, in order. Unset shows all groups; `[]` hides the toolbar.                                         |
| `toolbarOverflow` | `toolbar-overflow` | `'menu' \| 'wrap'`       | `'menu'`             | `menu`: wrap onto `toolbar-rows` rows, then move actions into a More menu. `wrap`: wrap onto as many rows as needed. |
| `toolbarRows`     | `toolbar-rows`     | `number`                 | `2`                  | Most toolbar rows before actions move into the More menu.                                                            |
| `labels`          | –                  | `Record<string, string>` | `{}`                 | Label overrides keyed by action id, e.g. `{ 'core.bold': 'Fett' }`.                                                  |

### Events

All events bubble and are composed.

| Event                              | Detail           | Fired when                                                                       |
| ---------------------------------- | ---------------- | -------------------------------------------------------------------------------- |
| `clabs-wysiwyg-change`             | `{ html, json }` | The user changes the document. Synchronous bursts of changes are delivered once. |
| `clabs-wysiwyg-focus`              | –                | The editing region gains focus.                                                  |
| `clabs-wysiwyg-blur`               | –                | The editing region loses focus.                                                  |
| `clabs-wysiwyg-ready`              | `{ editor }`     | The editor is created, or recreated after `extensions` change.                   |
| `clabs-wysiwyg-attachments-change` | `{ files }`      | Files are attached or removed (`Attachment`).                                    |

Setting `value` or `json` from code does not fire `clabs-wysiwyg-change`.

```javascript
editor.addEventListener('clabs-wysiwyg-change', (event) => {
  const { html, json } = event.detail;
  console.log('HTML:', html);
  console.log('JSON:', json);
});
```

### Forms

`clabs-wysiwyg` is a form-associated custom element. Inside a `<form>` it
submits `value` under `name`, takes part in validation when `required`, is
disabled by a disabled `<fieldset>`, and restores its initial value on form
reset.

```html
<form>
  <clabs-wysiwyg name="body" required></clabs-wysiwyg>
  <button type="submit">Send</button>
</form>
```

### Methods

| Method    | Description                            |
| --------- | -------------------------------------- |
| `focus()` | Focuses the editing region.            |
| `blur()`  | Removes focus from the editing region. |

The editor also exposes the TipTap editor instance through the `editor`
property:

```javascript
const editorInstance = document.querySelector('clabs-wysiwyg').editor;

// Get content
const html = editorInstance.getHTML();
const json = editorInstance.getJSON();

// Set content
editorInstance.commands.setContent('<p>New content</p>');

// Execute commands
editorInstance.chain().focus().toggleBold().run();
```

## Extension Details

### History

Undo and Redo, in the `actions` group.

**Keyboard Shortcuts:**

- `Ctrl+Z` / `Cmd+Z` - Undo
- `Ctrl+Shift+Z` / `Cmd+Shift+Z` - Redo

### Clipboard

Cut, Copy and Paste, in the `actions` group.

### TextFormatting

Basic text formatting options.

**Features:**

- Bold (`Ctrl+B` / `Cmd+B`)
- Italic (`Ctrl+I` / `Cmd+I`)
- Underline (`Ctrl+U` / `Cmd+U`)
- Opt-in: strikethrough (`Ctrl+Shift+S` / `Cmd+Shift+S`) and inline code
  (`Ctrl+E` / `Cmd+E`):
  `TextFormatting.configure({ marks: ['bold', 'italic', 'underline', 'strike', 'code'] })`

### Typography

Heading levels and paragraph formatting.

**Features:**

- Heading 1-6
- Paragraph
- Dropdown selector

### Lists

List formatting with nesting support.

**Features:**

One List menu (`core.list`), whose icon shows the list at the selection:

- Bulleted list (`core.bullet-list`)
- Checked list (`core.checked-list`)
- Numbered list (`core.ordered-list`)
- After a divider, Indent more and Indent less (`core.indent`, `core.outdent`;
  `Tab` / `Shift+Tab`), for list and checked items

### Tables

Complete table editing capabilities.

**Features:**

- Insert table, in the Insert group with link, image and attachment
- A table menu, enabled while the cursor is in a table, in sections: columns,
  rows, cells, then Delete table
- The same actions in a context menu: right-click in a table, or press the
  context menu key or Shift+F10
- A paragraph after an inserted table, so the cursor can always leave it
- Add/delete rows and columns
- Merge/split cells
- Resizable columns

### Alignment

An Alignment picker (`core.align`): a style picker of alignment icons.

**Features:**

- Left align
- Center align
- Right align
- Justify
- The menu icon shows the current alignment

### TextColor

Text colors and highlighting using Carbon tokens. Text color opens a style
picker of swatches, with the applied color selected.

**Features:**

- Primary/secondary text colors
- Link colors
- Status colors (success, error, warning, info)
- Opt-in highlight menu: `TextColor.configure({ highlight: true })`

### Search

Real-time search within the editor.

**Features:**

- A field that is always shown in the toolbar
- Live search as you type
- Match highlighting
- Match count in a tag inside the field, also announced to screen readers; the
  tag's close button clears the search
- The field's close button clears it; `Left` / `Right` at the start or end of
  the text move to the neighbouring control
- Case-insensitive
- `Ctrl+F` / `Cmd+F` moves focus to the search field and searches for the
  selected text. Without a visible search field, the browser's find opens.

### Blocks

Code blocks and blockquotes.

**Features:**

- Code blocks with syntax preservation
- Blockquotes
- Citation support

### Insert

Links, and opt-in images.

**Features:**

- Link insertion and editing; selecting link text reopens the field, and an
  empty field removes the link
- Opt-in image insertion by URL: `Insert.configure({ image: true })`
- Image resizing with drag handles
- URL validation: `https://` is added when missing, and invalid URLs are
  announced and kept in the field for correction

### Typeface

A Typeface dropdown (`core.typeface`).

**Features:**

- IBM Plex Sans (default)
- IBM Plex Serif
- IBM Plex Mono
- Common system fonts

### TypeSize

A Type size dropdown (`core.type-size`): Default, then 12 to 32 px. Default
removes the size.

### Attachment

An Attachment button (`core.attach`) that opens the file picker; files dropped
on the document are attached too. Attached files are listed below the text, in
the `footer` part, with a remove button each. They are not part of the document:
read them from `editor.storage.attachment.files` or the
`clabs-wysiwyg-attachments-change` event, and upload them yourself.

**Options:** `accept` (file types, as for `<input accept>`), `multiple` (default
`true`), `maxSize` in bytes (`0` for no limit). Files of other types, or larger,
are rejected and announced.

### Saving

The editor has no save button: save it the way you save any form field. It is
form-associated, so a surrounding `<form>` submits `value` under `name`; or read
`value` from your own button, or listen to `clabs-wysiwyg-change` for autosave.

```html
<form>
  <clabs-wysiwyg name="body"></clabs-wysiwyg>
  <cds-button type="submit">Save draft</cds-button>
</form>
```

`SaveDraft`, its button and `clabs-wysiwyg-save-draft` were removed in 1.0.

## Creating Custom Extensions

Extensions are TipTap extensions. To add toolbar controls, declare them as
**actions** with `addActions()`. The editor decides where and how to render them
(toolbar, More menu, menus), keeps their state up to date, and re-renders only
the controls whose state changed.

```javascript
import { Extension } from '@tiptap/core';
import Time from '@carbon/icons/es/time/16.js';

const Timestamp = Extension.create({
  name: 'timestamp',
  addActions: () => [
    {
      id: 'acme.timestamp', // globally unique, namespaced
      group: 'timestamp', // toolbar group
      label: 'Insert timestamp', // English; override through `labels`
      icon: Time,
      run: ({ editor }) =>
        editor.chain().focus().insertContent(new Date().toLocaleString()).run(),
      isEnabled: ({ editor }) => editor.isEditable,
    },
  ],
});

// Use it
editor.extensions = [...otherExtensions, Timestamp];
```

The Customizations stories in Storybook show more: a Print button (Custom
toolbar), editing the document as HTML (HTML source view), rewriting the
selection asynchronously (AI powered editing), and Markdown (With Markdown).

For a TipTap command, mark, node or attributes, the `fromCommand` and
`markToggle` helpers build `run`, `isEnabled` and `isActive` for you:

```javascript
import { markToggle } from '@carbon-labs/wc-wysiwyg/es/index.js';
import Subscript from '@carbon/icons/es/text--subscript/16.js';

// With `@tiptap/extension-subscript` in `addExtensions`:
addActions: () => [
  {
    id: 'acme.subscript',
    group: 'formatting',
    label: 'Subscript',
    icon: Subscript,
    ...markToggle('subscript', 'toggleSubscript'),
  },
];
```

### Action descriptor

| Field              | Description                                                                                                                                                                                                    |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`               | Globally unique, namespaced id, e.g. `acme.highlight`. Also the key for `labels` overrides.                                                                                                                    |
| `group`            | Toolbar group. Actions with the same group render together. Defaults to the parent's group for a menu child, else the extension's name.                                                                        |
| `category`         | Subgroup within the group, e.g. `style` for Bold and Italic in `formatting`. Menus separate categories with dividers, and a category can fold into a More menu submenu.                                        |
| `label`            | English label, used for tooltips and accessible names.                                                                                                                                                         |
| `icon`             | Carbon icon, e.g. from `@carbon/icons/es/.../16.js`, or a function of the action's state, e.g. `(state) => icons[state.value]`.                                                                                |
| `kind`             | See [Kinds](#kinds). Defaults to `button`.                                                                                                                                                                     |
| `run(ctx, value?)` | Runs the action. `ctx` is `{ editor, host }`; `value` is the chosen option for `select`, the text for `input`, or what a `custom` element passes. Return `false` to reject it.                                 |
| `isActive(ctx)`    | For `toggle`, `menu` and `input`: whether to show it as selected.                                                                                                                                              |
| `isEnabled(ctx)`   | Whether it can run now. Defaults to `true`.                                                                                                                                                                    |
| `value(ctx)`       | Current value, for `select`, `input` and `custom`. Return the same object until it changes.                                                                                                                    |
| `options`          | Choices for `select`: `{ value, label }`.                                                                                                                                                                      |
| `children`         | Child actions for `menu` (a divider separates children of different categories), or extra buttons after the field of an `input`.                                                                               |
| `presentation`     | For `menu`: `menu` (a Carbon menu, default) or `picker` (a Carbon Labs style picker; children with `color` show as swatches), as for text colors and alignment.                                                |
| `placeholder`      | Placeholder of the `input` field. Override it through `labels['<id>.placeholder']`.                                                                                                                            |
| `element`          | Tag name of the element that renders a `custom` action.                                                                                                                                                        |
| `shortcut`         | Shortcut shown in the tooltip, e.g. `Mod-b`. Display only; register it with `addKeyboardShortcuts`.                                                                                                            |
| `reveal(ctx)`      | For `input`: open the field without moving focus while this is `true`, e.g. when link text is selected.                                                                                                        |
| `surfaces`         | Where it may appear: `toolbar`, `footer` (below the text) and `context:<node>` (the context menu inside a `<node>`, e.g. `context:table`). Defaults to `['toolbar']`; a menu child appears only where it says. |
| `order`            | Order within its group.                                                                                                                                                                                        |
| `priority`         | How long it stays in the toolbar when space runs out: lowest first, then the last among equals. Default `0`; built-ins use 0 to 30.                                                                            |
| `collapse`         | `false` keeps the action in the toolbar when space runs out, instead of moving it into the More menu. Search sets it.                                                                                          |

`ctx.host` offers `announce(message)` for screen readers,
`localize(id, fallback)`, `invalidate(ids?)` to recompute state that doesn't
depend on the document, `emit(type, detail?)` to fire `clabs-wysiwyg-<type>`
from the element. Outside actions, such as in a ProseMirror plugin, read it with
`hostOf(editor)`.

A `custom` element that changes its own width dispatches a bubbling
`clabs-wysiwyg-relayout` event, so the toolbar measures again.

### Kinds

| Kind     | Renders                                                                                                                                                                   |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `button` | An icon button.                                                                                                                                                           |
| `toggle` | An icon button shown as selected while `isActive`.                                                                                                                        |
| `danger` | A destructive icon button.                                                                                                                                                |
| `select` | A dropdown of `options`; `value` is the current one.                                                                                                                      |
| `menu`   | An icon button that opens its `children` in a Carbon menu, or a style picker with `presentation: 'picker'`.                                                               |
| `input`  | An icon button that opens a text field, an Apply button and any `children`. `run` receives the text and the field closes when it returns `true`. `value` fills the field. |
| `custom` | The element named by `element`, for controls the other kinds don't cover, such as the search field.                                                                       |

A `custom` element receives `action`, `store`, `localize`, `size` and `onDone`.
To build one with Lit, extend `ActionElement`: it subscribes to the action's
state, re-renders only when it changes, and provides `this.state`, `this.label`
and `this.run(value)`.

```javascript
import { html } from 'lit';
import { ActionElement } from '@carbon-labs/wc-wysiwyg/es/index.js';

class WordCount extends ActionElement {
  render() {
    return html`<span>${this.state.value} words</span>`;
  }
}
customElements.define('acme-word-count', WordCount);

// In addActions():
// {
//   id: 'acme.word-count', group: 'status', label: 'Word count',
//   kind: 'custom', element: 'acme-word-count',
//   value: ({ editor }) => editor.state.doc.textContent.split(/\s+/).filter(Boolean).length,
// }
```

### Changing built-in actions

Extend a built-in extension and call `this.parent()` to keep, replace or remove
its actions:

```javascript
import { Tables } from '@carbon-labs/wc-wysiwyg/es/index.js';

const MyTables = Tables.extend({
  addActions() {
    return this.parent().filter((action) => action.id !== 'core.insert-table');
  },
});
```

### Migrating from 0.x

1.0 removes the 0.x APIs outright:

- `content` → `value`.
- `content-change` with `{ editor }` → `clabs-wysiwyg-change` with
  `{ html, json }`.
- `toolbarRender(editor, toolbarSize)` → `addActions()`. Extensions that still
  set it get no toolbar controls. Declare the same controls as actions:

```javascript
// Before
MyExtension.toolbarRender = (editor, size) => html`
  <cds-icon-button @click=${() => editor.chain().focus().toggleBold().run()}>
    ...
  </cds-icon-button>
`;

// After
const MyExtension = Extension.create({
  name: 'myExtension',
  addActions: () => [
    {
      id: 'acme.bold',
      group: 'acme',
      label: 'Bold',
      icon: TextBold,
      ...markToggle('bold', 'toggleBold'),
    },
  ],
});
```

Forms that used a popover with a text field become `input` actions; any other
markup becomes a `custom` element. `(editor as any).component` is gone too: use
`ctx.host`, or the `clabs-wysiwyg-ready` event for the element and editor.

## Styling

The editor uses Carbon Design System tokens, so it follows the Carbon theme it
sits in (for example inside an element with the `cds--g100` class from
`@carbon/styles`). Beyond the theme, use its parts and custom properties:

```css
clabs-wysiwyg {
  /* Override Carbon tokens */
  --cds-layer-01: #f4f4f4;
  --cds-text-primary: #161616;
  --cds-border-strong: #8d8d8d;

  /* Size and spacing of the editing region */
  --clabs-wysiwyg-min-height: 10rem;
  --clabs-wysiwyg-max-height: 30rem;
  --clabs-wysiwyg-editor-padding: 1rem;
}

/* Parts: container, toolbar, editor, footer */
clabs-wysiwyg::part(toolbar) {
  position: sticky;
  inset-block-start: 0;
}
```

The editor grows with its content by default. Give the element a height (for
example `block-size: 100%`) to make the editing region fill it and scroll
instead, or set `--clabs-wysiwyg-max-height` to cap it.

## Accessibility

The editor is built with accessibility in mind:

- ✅ `role="toolbar"`: `Tab` enters and leaves it at the last focused control,
  arrow keys move between controls
- ✅ Keyboard navigation for all controls
- ✅ ARIA labels on interactive elements
- ✅ Descriptive tooltips
- ✅ Proper focus management
- ✅ Screen reader support
- ✅ Semantic HTML output

## Browser Support

- Chrome/Edge (latest)
- Firefox (latest)
- Safari (latest)
- Mobile browsers (iOS Safari, Chrome Mobile)

## Performance Tips

For optimal performance with large documents:

1. Use only the extensions you need
2. Consider pagination for very long documents
3. Disable real-time search for documents >10,000 words
4. Limit history depth if needed

## Examples

### Minimal Editor

```javascript
import '@carbon-labs/wc-wysiwyg/es/index.js';
import {
  History,
  TextFormatting,
  Typography,
} from '@carbon-labs/wc-wysiwyg/es/index.js';

editor.extensions = [History, TextFormatting, Typography];
```

### Full-Featured Editor

```javascript
import '@carbon-labs/wc-wysiwyg/es/index.js';
import {
  History,
  TextFormatting,
  Typography,
  Lists,
  Tables,
  Alignment,
  TextColor,
  Search,
  Blocks,
  Insert,
} from '@carbon-labs/wc-wysiwyg/es/index.js';

editor.extensions = [
  History,
  TextFormatting,
  Typography,
  Lists,
  Tables,
  Alignment,
  TextColor,
  Search,
  Blocks,
  Insert,
];
```

### With Event Handling

```javascript
const editor = document.querySelector('clabs-wysiwyg');

editor.addEventListener('clabs-wysiwyg-change', (e) => {
  // Auto-save
  localStorage.setItem('draft', e.detail.html);

  // Update character count
  document.getElementById('char-count').textContent =
    editor.editor.getText().length;
});
```

## Storybook

You can view the current state of the component in our
[Storybook](https://labs.carbondesignsystem.com/web-components/).

## Contributing

We welcome contributions! Please see our
[contributing guidelines](https://github.com/carbon-design-system/carbon-labs/blob/main/CONTRIBUTING.md).

## 📝 License

Licensed under the
[Apache 2.0 License](https://github.com/carbon-design-system/carbon-labs/blob/main/LICENSE).

## <picture><source height="20" width="20" media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/ibm-telemetry/telemetry-js/main/docs/images/ibm-telemetry-dark.svg"><source height="20" width="20" media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/ibm-telemetry/telemetry-js/main/docs/images/ibm-telemetry-light.svg"><img height="20" width="20" alt="IBM Telemetry" src="https://raw.githubusercontent.com/ibm-telemetry/telemetry-js/main/docs/images/ibm-telemetry-light.svg"></picture> IBM Telemetry

This package uses IBM Telemetry to collect de-identified and anonymized metrics
data. By installing this package as a dependency you are agreeing to telemetry
collection. To opt out, see
[Opting out of IBM Telemetry data collection](https://github.com/ibm-telemetry/telemetry-js/tree/main#opting-out-of-ibm-telemetry-data-collection).
For more information on the data being collected, please see the
[IBM Telemetry documentation](https://github.com/ibm-telemetry/telemetry-js/tree/main#ibm-telemetry-collection-basics).
