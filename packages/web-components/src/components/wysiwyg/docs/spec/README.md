# `clabs-wysiwyg` specification

This folder is the specification of `clabs-wysiwyg`: what the component does,
stated as numbered requirements with acceptance criteria. The README explains
how to use the component, and the [ADR](../adr/0001-rewrite-architecture.md)
explains why it is built this way. This folder says what it must do.

## How to work with the spec

Changes follow the spec, not the other way round:

1. **Spec.** Add or change the requirement here first, in the same pull request
   as the code. A behaviour without a requirement is undefined and may change
   without notice.
2. **Test.** Add or update the test named under **Verified by**. Name the test
   after the behaviour, not after the requirement ID, so tests read on their
   own.
3. **Code.** Implement until the test passes.
4. **Review.** Reviewers check the spec diff first. A code change that alters
   behaviour without a spec change is a review finding.

When behaviour has no test yet, the requirement says **Verified by: none yet**.
These gaps are listed in [Coverage gaps](#coverage-gaps) and are the first
candidates for new tests.

## Conventions

- **MUST**, **MUST NOT**, **SHOULD** and **MAY** are used as in
  [RFC 2119](https://www.rfc-editor.org/rfc/rfc2119).
- Each requirement has a stable ID, such as `TB-3`. IDs are never reused; a
  removed requirement keeps its ID with the status **Removed**.
- Acceptance criteria use _Given / When / Then_ where a sequence matters.
- **Verified by** names test titles in `__tests__/`, as `file › describe › it`.
- **Source** cites the Carbon guidance a requirement implements. Where the
  component departs from Carbon on purpose, the requirement says **Departure**
  and why.
- English labels are given as defaults; every label can be overridden (see
  `AC-9`).

## Contents

| File                                 | Prefix | Covers                                                                            |
| ------------------------------------ | ------ | --------------------------------------------------------------------------------- |
| [element.md](element.md)             | `EL`   | The `clabs-wysiwyg` element: properties, value, events, forms, states, lifecycle. |
| [actions.md](actions.md)             | `AC`   | The extension model: action descriptors, kinds, state, registry, host context.    |
| [toolbar.md](toolbar.md)             | `TB`   | Toolbar layout: groups, rows, collapsing, the More button, keyboard.              |
| [menus.md](menus.md)                 | `MN`   | Menus: the More menu hierarchy, menu buttons, pickers, sizes, columns.            |
| [extensions.md](extensions.md)       | `EX`   | Each built-in extension: its actions, ids, groups, shortcuts and options.         |
| [accessibility.md](accessibility.md) | `A11Y` | Roles, names, focus, keyboard map and announcements across the component.         |

## Sources

- [Carbon text toolbar pattern](https://www.carbondesignsystem.com/building-blocks/core/patterns/text-toolbar)
  (anatomy, menus, overflow, responsive behaviour, accessibility).
- [Carbon menu usage](https://www.carbondesignsystem.com/components/menu/usage/)
  (number of items, submenus, dividers, selectable items).
- [Carbon dropdown](https://www.carbondesignsystem.com/components/dropdown/usage/),
  [popover](https://www.carbondesignsystem.com/components/popover/usage/),
  [search](https://www.carbondesignsystem.com/components/search/usage/) and
  [tag](https://www.carbondesignsystem.com/components/tag/usage/) usage.
- [WAI-ARIA Authoring Practices: Toolbar](https://www.w3.org/WAI/ARIA/apg/patterns/toolbar/)
  and [Menu](https://www.w3.org/WAI/ARIA/apg/patterns/menubar/).

## Coverage gaps

Requirements with **Verified by: none yet**, as of this revision:

- `EL-12` CSS custom properties for size and padding.
- `TB-9` the More menu returning focus to the More button on Escape.
- `MN-11` pinned `input` actions from the More menu (covered for search only).
- `EX-3` the Copied announcement.
- `A11Y-6` tooltips on hover and focus.
