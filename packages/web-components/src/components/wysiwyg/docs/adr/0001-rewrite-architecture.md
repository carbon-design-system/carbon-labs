# ADR 0001: WYSIWYG editor architecture for v1.0

- **Status:** Proposed
- **Date:** 2026-12-21
- **Tracking issue:**
  [#1596](https://github.com/carbon-design-system/carbon-labs/issues/1596)
- **Feature scope:**
  [#1319](https://github.com/carbon-design-system/carbon-labs/issues/1319)
- **Supersedes:** the architecture in
  [#1269](https://github.com/carbon-design-system/carbon-labs/pull/1269)
  (`clabs-wysiwyg` 0.x)

This record is Phase 0 of #1596. Until Phase −1 (product requirements) is
complete it is a proposal, and the sections marked **Pending Phase −1** may
change.

## Context

`clabs-wysiwyg` 0.6.0 is a Lit web component around
[tiptap](https://tiptap.dev) 3. Each feature is a tiptap `Extension` that also
carries a `toolbarRender(editor, size)` function returning Lit markup. The host
calls every `toolbarRender` from its own `render()`.

That design shipped quickly, but it has structural limits that block the #1319
features and use across many products:

| #   | Problem                                                                                                                                                                            | Where                                     |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| P1  | Every selection change calls `requestUpdate()` and re-renders every extension's toolbar markup. Cost grows with extensions, and open popovers and focus can reset mid-interaction. | `wysiwyg.template.ts` `onSelectionUpdate` |
| P2  | The editor is created once in `firstUpdated`. Later changes to `content` or `extensions` are ignored. There is no `readonly` or `disabled`.                                        | `wysiwyg.template.ts`                     |
| P3  | The host sets `(editor as any).component = this`. Extensions use it to call `requestUpdate` and query the shadow DOM, with no type checking.                                       | `search.ts`, `alignment.ts`               |
| P4  | Eight extensions inline a `<style>` block in their template, and `search` appends one to the shadow root at runtime. There is no documented theming API.                           | `extensions/*.ts`                         |
| P5  | Commands exist only inside toolbar markup, so they can't be reused in a context menu, an overflow menu or a product-specific layout.                                               | `ExtensionWithToolbar`                    |
| P6  | `content-change` passes the raw `editor`. The element can't take part in forms. About 20 labels are hard-coded in English.                                                         | `types.ts`, extensions                    |
| P7  | Two smoke tests, importing from built `es/` output rather than source.                                                                                                             | `__tests__/`                              |
| P8  | Fixed editor height with internal scrolling, and the first block keeps its top margin (about 70px of empty space).                                                                 | `wysiwyg.scss`, `_overrides.scss`         |

## Decision drivers

1. Products must be able to **add and place** commands without forking.
2. Products must be able to **replace** the UI entirely while keeping the
   editing behaviour.
3. Stored content must stay **readable for years** across versions.
4. **Accessibility, security and performance** are acceptance criteria, not
   follow-ups.
5. The 1.0 scope must stay **shippable**, with collaboration, framework wrappers
   and similar work as follow-ups.

## Decision

### 1. Keep tiptap; split the component into a headless core and a Carbon UI

Tiptap stays as the editing engine (see
[Alternatives](#alternatives-considered)). The component is split into layers
with one-way dependencies:

```
┌──────────────────────────────────────────────────────────────┐
│ clabs-wysiwyg                Carbon UI (Lit)                 │
│   surfaces: toolbar · overflow menu · context menu · …       │
│   renders ActionState; never calls tiptap directly           │
├──────────────────────────────────────────────────────────────┤
│ core (framework-free TypeScript, no Lit, no Carbon)          │
│   EditorController  lifecycle, props → editor, events        │
│   ActionRegistry    collects ActionDescriptors               │
│   StateStore        computes and diffs ActionState           │
│   Schema            allowed nodes/marks, version, migrations │
│   Sanitizer         HTML in/out                              │
├──────────────────────────────────────────────────────────────┤
│ extensions          tiptap extension + addActions()          │
├──────────────────────────────────────────────────────────────┤
│ tiptap / ProseMirror                                         │
└──────────────────────────────────────────────────────────────┘
```

- The **core** is published as its own entry point
  (`@carbon-labs/wc-wysiwyg/core`) and has no Lit or Carbon imports. A product
  that wants its own UI uses the core directly (driver 2). A future React
  wrapper builds on it too.
- The **Carbon UI** layer contains the only code that renders markup. It reads
  state from the store and runs actions by id.

### 2. Extensions declare actions as data

A rich-text extension is a tiptap extension with an optional `addActions()`:

```ts
interface ActionDescriptor {
  /** Globally unique, namespaced: 'core.bold', 'acme.insert-ticket'. */
  id: string;
  /** Toolbar grouping and ordering. */
  group: string;
  order?: number;
  /** English label. Products override it through `labels`, keyed by `id`. */
  label: string;
  /** A function of the action's state for icons that reflect it, such as
   *  the current alignment or text color. */
  icon?: CarbonIcon | ((state: ActionState) => CarbonIcon);
  /** Shown in the tooltip, e.g. 'Mod-b'. Display only: extensions register
   *  the binding with `addKeyboardShortcuts`, to avoid double handling. */
  shortcut?: string;
  /** Where the action may appear. Defaults to ['toolbar']. */
  surfaces?: Array<'toolbar' | 'overflow' | `context:${string}` | string>;
  kind?:
    | 'button'
    | 'toggle'
    | 'menu'
    | 'select'
    | 'danger'
    | 'input'
    | 'custom';
  /** Choices for 'select'. */
  options?: Array<{ value: string; label: string }>;
  /** Child actions for 'menu', or extra buttons after the field of 'input'.
   *  Static in 1.0; computed children may follow. */
  children?: ActionDescriptor[];
  /** Placeholder of the 'input' field. */
  placeholder?: string;
  /** Tag name of the element that renders a 'custom' action. */
  element?: string;
  run(ctx: ActionContext, value?: unknown): boolean;
  isActive?(ctx: ActionContext): boolean;
  isEnabled?(ctx: ActionContext): boolean;
  /** Current value for 'select', 'input' and 'custom', e.g. heading level,
   *  link URL or search state. Compared with Object.is. */
  value?(ctx: ActionContext): unknown;
}

interface ActionContext {
  editor: Editor;
  host: HostContext;
}
```

This removes P5. The table context menu (#1319 item 4), toolbar overflow and any
product surface all render from the same registry. A product can add its own
surface (a slash menu, a bubble menu, a panel in its own UI) by reading the
registry and the store.

Rendering decisions such as icon-button versus menu-button, roving tabindex,
tooltips and overflow belong to the surface, not the extension.

`input` covers controls that collect text, such as link and image URLs: `run`
receives the text and returns `false` to keep the field open, for example for an
invalid URL. `custom` is the escape hatch for controls no kind covers, such as
the search field. The descriptor names a custom element and the surface sets its
`action`, `store`, `localize`, `size` and `onDone`, so the core stays free of UI
code. The Carbon UI exports `ActionElement`, a Lit base class that subscribes to
the action's state.

### 3. One state store, diffed per transaction

After each tiptap `transaction`, the `StateStore` computes
`ActionState = { id, active, enabled, value }` for every registered action,
compares it with the previous result, and notifies subscribers only for the ids
that changed. Surfaces subscribe and re-render only those controls.

This removes P1. Popovers and menus keep their open state because their host
element isn't re-rendered unless its own state changes. The cost of each
action's `isActive` and `isEnabled` is part of the performance budget (section
9).

### 4. A typed host context replaces the back-reference

Actions receive a `HostContext` at run time, as `ctx.host` in every `run`,
`isActive`, `isEnabled` and `value` call. The `EditorController` passes it
through from the host element. (An earlier draft passed it through tiptap
`addOptions`; passing it at run time keeps extensions free of host wiring and
lets the host change without recreating the editor.)

```ts
interface HostContext {
  /** The editor's shadow root or container, for positioning only. */
  root: ShadowRoot | HTMLElement;
  localize(key: string, params?: Record<string, string>): string;
  announce(message: string, politeness?: 'polite' | 'assertive'): void;
  readonly: boolean;
  /** Opt-in signal for state that lives outside the document. */
  invalidate(actionIds?: string[]): void;
}
```

This removes P3. `invalidate` covers the rare case where an action's state
depends on something other than the document, such as search results. `announce`
gives every extension one accessible way to report changes.

### 5. Styling in one place, with a documented theming API

- All styles live in the component's SCSS, built on Carbon tokens and
  `@carbon/element-styles`. Extensions ship no styles at runtime (removes P4).
- Extensions that need styles for custom nodes export an SCSS partial that the
  host includes at build time. Third-party extensions document their own CSS and
  style it through the parts below.
- Public theming API, covered by semver:
  - **Parts:** `container`, `toolbar`, `toolbar-group`, `overflow`, `editor`,
    `context-menu`, `attachments`.
  - **Custom properties:** `--clabs-wysiwyg-min-height`,
    `--clabs-wysiwyg-max-height`, `--clabs-wysiwyg-editor-padding`.
- Layout (P8): the editor grows with its content between min and max height, and
  the first block has no top margin.

### 6. Public element API

| Kind                 | Name                                                      | Notes                                                                                                                     |
| -------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Property / attribute | `value`                                                   | HTML string, sanitized. Replaces `content` (see Migration).                                                               |
| Property             | `json`                                                    | tiptap JSON, read and write.                                                                                              |
| Property / attribute | `readonly`, `disabled`, `placeholder`, `name`, `required` | `readonly` hides editing surfaces and calls `setEditable(false)`.                                                         |
| Property / attribute | `toolbar-size`                                            | `sm` \| `md` \| `lg`, unchanged.                                                                                          |
| Property             | `extensions`                                              | Reactive: changing it recreates the editor and keeps the content.                                                         |
| Property             | `labels`                                                  | Overrides keyed by action id, e.g. `{ 'core.bold': 'Fett' }`, falling back to each descriptor's English `label`.          |
| Property             | `toolbar`                                                 | Optional ordered list of group ids, which controls group order and visibility. Pending open question 2.                   |
| Property             | `editor`                                                  | Read-only escape hatch to the tiptap `Editor`. Not covered by semver.                                                     |
| Event                | `clabs-wysiwyg-change`                                    | `detail: { html, json }`, batched to one per burst of synchronous changes (a microtask, so it also fires in hidden tabs). |
| Event                | `clabs-wysiwyg-focus`, `clabs-wysiwyg-blur`               |                                                                                                                           |
| Event                | `clabs-wysiwyg-ready`                                     | Fired once the editor is created and again after it is recreated.                                                         |
| Form                 | `ElementInternals`                                        | `formAssociated = true`. Submits `value` under `name`; `required` validation.                                             |

Carbon Labs has no shared event-naming convention. Prefixing with the element
name follows `@carbon/web-components` (`cds-*`) and prevents clashes when events
bubble out of the shadow root.

### 7. The content schema is public API

- Every document produced by `json` carries `{ schemaVersion: number }` at the
  root. The schema is the set of nodes and marks from the active extensions.
- A change that alters how existing content parses bumps `schemaVersion` and
  ships a pure migration function `(json) => json`. The core applies migrations
  when it loads older content.
- Products can restrict content with an allowlist, for example
  `schema: { nodes: ['paragraph', 'heading', 'bulletList'], marks: ['bold'] }`.
  Pasted or loaded content outside the allowlist is stripped, and the matching
  actions don't register.
- **Pending Phase −1:** whether products store JSON or HTML, which decides
  whether HTML output also needs a stability guarantee.

### 8. Security

- All HTML input (`value`, paste, drop) and HTML output goes through the
  `Sanitizer`, a DOMPurify configuration generated from the active schema.
- Link and image URLs are restricted to an allowlist of schemes, by default
  `https:`, `http:`, `mailto:` and, for images, `data:image/*`. Products can
  override it.
- The component works under a strict Content Security Policy: no inline scripts,
  no `eval`, and styles only through adopted stylesheets.

### 9. Acceptance criteria for every phase

Each phase PR in #1596 must meet these before merging:

- **Accessibility:** IBM accessibility requirements, keyboard-only use of every
  surface, screen-reader announcements through `HostContext.announce`, and
  Windows high-contrast mode. Automated checks run in tests, and keyboard flows
  are tested manually in Storybook.
- **Performance:** a 10,000-block document loads in under 1 s and typing latency
  stays under 16 ms on a mid-range laptop. A `StateStore` pass costs under 2 ms
  with all built-in extensions active.
- **Bundle size:** the core plus the default extension set stays under a budget
  agreed in Phase 1. Each extension is a separate entry point, so unused
  extensions are tree-shaken.
- **Tests:** run against source rather than `es/`, covering the core with unit
  tests and each surface with component tests.

These numbers are starting targets and will be revisited after Phase −1.

Measured after Phase 3 (headless Chromium, Apple silicon, 10,000 blocks, all
built-in extensions): load 0.42 s; typing 12 ms median, 16–17 ms p95; a
`StateStore` pass 2.3–2.7 ms. Most of the pass is tiptap's dry run of the list
toggles, which grows with document size. The bundle budget is still to be
agreed.

### 10. The built-in toolbar follows the Carbon text toolbar pattern

The
[text toolbar pattern](https://www.carbondesignsystem.com/building-blocks/core/patterns/text-toolbar)
is the reference for the built-in extensions:

- Group ids follow its anatomy: `actions`, `formatting`, `paragraph`,
  `attachment`, `search`. (A `save` group for a Save draft button was dropped:
  products save the editor like any form field.) Labels are its sentence-case
  names, and actions carry explicit `order` within a group.
- Controls the pattern doesn't name (strikethrough, inline code, highlight,
  images) are opt-in through extension options, so the default set matches the
  pattern.
- `menu` actions and the overflow render as Carbon menus (`cds-menu`), which
  give Up/Down/Enter navigation and selectable items for free. `input` and
  `custom` actions can't be menu items; chosen from the overflow menu, they are
  pinned in a popover below the overflow button.
- The More menu follows Carbon menu guidance: at most 12 entries and one submenu
  level. Actions that open a submenu of their own stay at the top; only runs of
  plain actions fold into a submenu named after their group or their `category`,
  a new descriptor field that subdivides groups (overridable through
  `labels['group.<id>']` and `labels['category.<id>']`). Runs with toggles
  always fold when they share the menu, so the top level never reserves a
  checkmark column. Built by a pure `buildMenu()`.
- The toolbar follows the pattern's responsive versions: it wraps onto up to two
  rows (`toolbar-rows`) and then moves actions, not whole groups, into the More
  menu, lowest `priority` first. The built-in priorities keep what the pattern's
  small toolbar keeps: the dropdowns, text color, alignment, link and search.
- Text color and Alignment use `presentation: 'picker'`: the Carbon Labs style
  picker, as in the pattern's menu illustrations (a swatch grid, a row of
  alignment icons). The editor reuses it rather than building its own. In the
  More menu they stay submenus.
- Descriptors gain `reveal(ctx)`, so an `input` can open without taking focus
  when the selection asks for it (link text selected), and the host context
  gains `emit(type, detail)` for events such as
  `clabs-wysiwyg-attachments-change`.
- Search is always a field, not a button that expands: a deliberate departure,
  so search stays visible. Toolbar groups with a CSS `min-inline-size` are
  flexible; the toolbar measures them at that width and they grow into free
  space, so the field never pushes itself into the overflow menu.
- Another deliberate departure: the list types and indentation share a List menu
  instead of five buttons, to save toolbar space. Menu children are split into
  sections, with dividers, where their category changes.
- A `footer` surface renders actions below the editing region, for the list of
  attached files.

The pattern gives no token or pixel values; sizes come from the Carbon
components used. It marks keyword search as not yet available for production
use, and the README says so.

### 11. Behaviour is specified before it is built

The component's behaviour is specified in [`docs/spec`](../spec/README.md) as
numbered requirements with acceptance criteria, each naming the test that
verifies it. Changes update the spec first, then tests, then code, and review
starts from the spec diff.

## Migration from 0.x

1.0 replaces `clabs-wysiwyg` in place (pending open question 1).

Revised during implementation: 1.0 drops the 0.x aliases outright instead of
keeping them for a minor release. The component is a draft, and a clean break
keeps the API small; the README lists each replacement.

| 0.x                                                  | 1.0                                                                                                                                                              |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `content` attribute or property                      | `value`. Removed.                                                                                                                                                |
| `content-change` with `detail.editor`                | `clabs-wysiwyg-change` with `detail.html` and `detail.json`. Removed.                                                                                            |
| `ExtensionWithToolbar.toolbarRender`                 | `addActions()` returning `ActionDescriptor[]`. Custom extensions must be ported; the editor ignores `toolbarRender`. The README gets a before-and-after example. |
| `hasToolbarRender`, `EditorComponent`                | Removed.                                                                                                                                                         |
| Built-in extensions (`History`, `TextFormatting`, …) | Same export names, reimplemented with `addActions()`.                                                                                                            |
| `(editor as any).component`                          | Removed. Use `HostContext`.                                                                                                                                      |

## Consequences

**Positive**

- Commands can appear on any surface, which covers the #1319 table context menu
  and toolbar overflow without per-extension markup.
- Selection changes re-render only the controls whose state changed.
- Products can build their own UI on the core, and later a React wrapper can
  too.
- Stored content has a version and migrations, and HTML is sanitized by default.

**Negative**

- Writing an extension means learning the descriptor shape in addition to
  tiptap.
- 0.x custom extensions have to be rewritten. The mitigation is the migration
  guide and the deprecation period.
- Two layers and a store mean more internal code than the 0.x single component.
- Publishing the schema and theming API commits the project to maintaining them
  under semver.

## Alternatives considered

| Option                                                          | Why not chosen                                                                                                                                      |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Keep 0.x and add #1319 on top** (as #1318 did)                | P1–P5 remain, and each new surface needs duplicate markup. #1318 grew to about 1,575 added and 911 removed lines for that reason.                   |
| **Keep `toolbarRender` and add a separate `contextMenuRender`** | Duplicates commands for each surface and doesn't fix P1 or P3.                                                                                      |
| **Lexical**                                                     | Mature and fast, but a move away from tiptap and ProseMirror would discard the existing extensions and the tiptap ecosystem our users already know. |
| **ProseMirror directly**                                        | Most control, but rebuilds the command, extension and schema layers tiptap already provides.                                                        |
| **BlockNote or another block editor**                           | Its block UI is opinionated and React-first, which conflicts with Carbon-styled web components.                                                     |
| **Make Tiptap Pro the base**                                    | Licensing would push a paid dependency onto every adopting product. Pro features stay optional; see open question 4.                                |

## Open questions

1. **Replace in place, or a new element?** The proposal is to replace
   `clabs-wysiwyg` as 1.0 (see Migration). The alternative is a new
   `clabs-rich-text` element alongside it.
2. **Configurable toolbar layout?** The proposal is the `toolbar` property
   listing group ids. The alternative is to leave layout to which extensions are
   passed in.
3. **Markdown:** keep it as an optional extension, or build input and output
   into the core behind a `format` option?
4. **Tiptap Pro:** which Pro features, if any, may products opt into, and who
   approves that? **Pending Phase −1.**
5. **Storage format:** JSON, HTML or both. Decides the stability guarantee in
   section 7. **Pending Phase −1.**

## Validation

- Phase −1: each collected product case is checked against sections 2, 6 and 7,
  and the result is recorded in #1596.
- Phase 1 opens only after the open questions above are answered in #1596 and
  this record is updated to **Accepted**.
