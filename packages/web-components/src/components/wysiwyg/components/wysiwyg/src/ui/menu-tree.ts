/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ActionDescriptor } from '../core/index.js';

/**
 * Most entries one menu level lists. Carbon menu guidance: overflow and
 * context menus list no more than 12 items.
 */
export const MAX_MENU_ITEMS = 12;

/** Names of the built-in groups, shown when a group folds into a submenu. */
export const GROUP_LABELS: Record<string, string> = {
  actions: 'Edit',
  formatting: 'Formatting',
  typography: 'Text style',
  paragraph: 'Paragraph',
  blocks: 'Blocks',
  attachment: 'Insert',
  table: 'Table',
  search: 'Search',
};

/** Names of the built-in categories, shown when one folds into a submenu. */
export const CATEGORY_LABELS: Record<string, string> = {
  history: 'History',
  clipboard: 'Clipboard',
  font: 'Font',
  style: 'Style',
  color: 'Color',
  columns: 'Columns',
  rows: 'Rows',
  cells: 'Cells',
  list: 'Lists',
  indent: 'Indent',
};

/** A group of actions, as the toolbar renders them. */
export interface MenuGroup {
  id: string;
  actions: ActionDescriptor[];
}

/** One entry of a menu level. */
export type MenuEntry =
  | { type: 'action'; action: ActionDescriptor }
  | {
      type: 'fold';
      /** `group.<id>` or `category.<id>`, also the label key. */
      key: string;
      label: string;
      actions: ActionDescriptor[];
    }
  | { type: 'divider' };

/**
 * Resolves a label: `localize(key, fallback)`.
 * @callback LabelOf
 */
export type LabelOf = (key: string, fallback: string) => string;

/**
 * @param {ActionDescriptor} action - Action
 * @returns {string} The action's category, or its group when it has none
 */
export const categoryOf = (action: ActionDescriptor): string =>
  // Registered actions always have a group.
  action.category ?? action.group ?? '';

/**
 * @param {ActionDescriptor} action - Action
 * @returns {boolean} Whether the action opens a submenu of its own
 */
export const opensSubmenu = (action: ActionDescriptor): boolean =>
  action.kind === 'menu' || action.kind === 'select';

/**
 * Splits actions into sections wherever their category changes, so a menu
 * can separate them with dividers.
 * @param {ActionDescriptor[]} actions - Actions, in order
 * @returns {ActionDescriptor[][]} Sections
 */
export const sectionsOf = (actions: ActionDescriptor[]): ActionDescriptor[][] =>
  actions.reduce<ActionDescriptor[][]>((sections, action, index) => {
    if (!index || categoryOf(action) !== categoryOf(actions[index - 1])) {
      sections.push([]);
    }
    sections[sections.length - 1].push(action);
    return sections;
  }, []);

/**
 * @param {string} id - Id such as `text-style`
 * @returns {string} `Text style`
 */
const titleCase = (id: string): string =>
  `${id.charAt(0).toUpperCase()}${id.slice(1).replace(/[-_]/g, ' ')}`;

/**
 * Label of a group, overridable with `labels['group.<id>']`.
 * @param {string} id - Group id
 * @param {LabelOf} labelOf - Label resolver
 * @returns {string} Label
 */
export const groupLabel = (id: string, labelOf: LabelOf): string =>
  labelOf(`group.${id}`, GROUP_LABELS[id] ?? titleCase(id));

/**
 * Label of a category, overridable with `labels['category.<id>']`.
 * @param {string} id - Category id
 * @param {LabelOf} labelOf - Label resolver
 * @returns {string} Label
 */
export const categoryLabel = (id: string, labelOf: LabelOf): string =>
  labelOf(`category.${id}`, CATEGORY_LABELS[id] ?? titleCase(id));

/** A run of actions that shows flat or folds into one submenu. */
interface Unit {
  group: number;
  key: string;
  label: string;
  actions: ActionDescriptor[];
  /** Whether it may fold: labelled, and no action opens its own submenu. */
  foldable: boolean;
  folded: boolean;
}

/**
 * Splits a group into units. A group whose actions open no submenus of their
 * own is one unit, so it folds as a whole (e.g. Edit); otherwise each run of
 * such actions with a category of its own is a unit (e.g. Style within
 * Formatting), and actions that open submenus stay flat.
 * @param {MenuGroup} group - Group
 * @param {number} index - Group index
 * @param {LabelOf} labelOf - Label resolver
 * @returns {Unit[]} Units
 */
const unitsOf = (group: MenuGroup, index: number, labelOf: LabelOf): Unit[] => {
  if (!group.actions.some(opensSubmenu)) {
    return [
      {
        group: index,
        key: `group.${group.id}`,
        label: groupLabel(group.id, labelOf),
        actions: group.actions,
        foldable: true,
        folded: false,
      },
    ];
  }
  return sectionsOf(group.actions).map((actions) => {
    const category = categoryOf(actions[0]);
    return {
      group: index,
      key: `category.${category}`,
      label: categoryLabel(category, labelOf),
      actions,
      foldable: category !== group.id && !actions.some(opensSubmenu),
      folded: false,
    };
  });
};

/**
 * Builds one menu level from groups, following Carbon menu guidance:
 *
 * - Groups follow each other in toolbar order, separated by dividers;
 *   categories within a flat group are separated by dividers too.
 * - At most one submenu level: actions that open a submenu of their own
 *   (`menu`, `select`) always stay at this level, and only runs of plain
 *   actions fold into a labelled submenu.
 * - A run with toggles always folds when it shares the level with other
 *   entries, so the level doesn't reserve a checkmark column for all of them.
 * - Further runs fold, largest first, until the level lists at most
 *   `max` entries.
 * @param {MenuGroup[]} groups - Groups, in toolbar order
 * @param {LabelOf} labelOf - Label resolver
 * @param {object} [options] - Options
 * @param {boolean} [options.fold] - Whether runs may fold into submenus
 * @param {number} [options.max] - Most entries the level should list
 * @returns {MenuEntry[]} Entries
 */
export const buildMenu = (
  groups: MenuGroup[],
  labelOf: LabelOf,
  { fold = true, max = MAX_MENU_ITEMS } = {}
): MenuEntry[] => {
  const units = groups
    .filter((group) => group.actions.length)
    .reduce<
      Unit[]
    >((all, group, index) => [...all, ...unitsOf(group, index, labelOf)], []);
  if (fold) {
    let count = units.reduce((sum, unit) => sum + unit.actions.length, 0);
    /**
     * Folds a run into one submenu entry.
     * @param {Unit} unit - Run
     */
    const foldUnit = (unit: Unit) => {
      unit.folded = true;
      count -= unit.actions.length - 1;
    };
    if (units.length > 1) {
      units
        .filter(
          (unit) =>
            unit.foldable &&
            unit.actions.some((action) => action.kind === 'toggle')
        )
        .forEach(foldUnit);
    }
    units
      .filter(
        (unit) => unit.foldable && !unit.folded && unit.actions.length > 1
      )
      .sort((a, b) => b.actions.length - a.actions.length)
      .forEach((unit) => count > max && foldUnit(unit));
  }

  const entries: MenuEntry[] = [];
  units.forEach((unit, index) => {
    const previous = units[index - 1];
    if (
      previous &&
      (previous.group !== unit.group || (!previous.folded && !unit.folded))
    ) {
      entries.push({ type: 'divider' });
    }
    if (unit.folded) {
      entries.push({
        type: 'fold',
        key: unit.key,
        label: unit.label,
        actions: unit.actions,
      });
      return;
    }
    sectionsOf(unit.actions).forEach((section, sectionIndex) => {
      if (sectionIndex) {
        entries.push({ type: 'divider' });
      }
      section.forEach((action) => entries.push({ type: 'action', action }));
    });
  });
  return entries;
};
