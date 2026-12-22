/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { getExtensionField } from '@tiptap/core';
import type { AnyExtension, Editor } from '@tiptap/core';
import type { ActionDescriptor } from './actions.js';

/**
 * A group of actions, in toolbar order.
 */
export interface ActionGroup {
  id: string;
  /** Top-level extension that declared the group. */
  source: AnyExtension;
  actions: ActionDescriptor[];
}

/**
 * Collects actions from the top-level extensions passed to the editor.
 * Nested extensions (from `addExtensions`) don't contribute; their parent
 * declares actions for them.
 */
export class ActionRegistry {
  private readonly byId = new Map<string, ActionDescriptor>();
  private readonly groupList: ActionGroup[] = [];

  /**
   * @param {Editor} editor - Editor the extensions belong to
   * @param {AnyExtension[]} extensions - Top-level extensions, in order
   * @throws {Error} When two actions share an id
   */
  constructor(editor: Editor, extensions: AnyExtension[]) {
    const groups = new Map<string, ActionGroup>();

    for (const extension of extensions) {
      // Plain objects aren't tiptap extensions and declare no actions.
      if (!extension?.config) {
        continue;
      }
      const addActions = getExtensionField<
        (() => ActionDescriptor[]) | undefined
      >(extension, 'addActions', {
        name: extension.name,
        options: extension.options,
        storage: extension.storage,
        editor,
      });
      const actions = addActions?.() ?? [];

      actions.forEach((declared, index) => {
        const action = this.register(declared, extension.name);
        const id = action.group as string;
        let group = groups.get(id);
        if (!group) {
          group = { id, source: extension, actions: [] };
          groups.set(id, group);
          this.groupList.push(group);
        }
        group.actions.push({ ...action, order: action.order ?? index });
      });
    }

    for (const group of this.groupList) {
      group.actions.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    }
  }

  /** Every action, including menu children. */
  get all(): ActionDescriptor[] {
    return [...this.byId.values()];
  }

  /**
   * @param {string} id - Action id
   * @returns {ActionDescriptor | undefined} The action
   */
  get(id: string): ActionDescriptor | undefined {
    return this.byId.get(id);
  }

  /**
   * Groups whose actions appear on a surface, in declaration order. A menu
   * child appears only on surfaces it names; it has no default.
   * @param {string} surface - Surface name
   * @returns {ActionGroup[]} Groups with only that surface's actions
   */
  groups(surface = 'toolbar'): ActionGroup[] {
    /**
     * @param {ActionDescriptor} action - Action
     * @param {string[]} fallback - Surfaces when it names none
     * @returns {ActionDescriptor[]} It and its descendants on the surface
     */
    const on = (
      action: ActionDescriptor,
      fallback: string[]
    ): ActionDescriptor[] => [
      ...((action.surfaces ?? fallback).includes(surface) ? [action] : []),
      ...([] as ActionDescriptor[]).concat(
        ...(action.children ?? []).map((child) => on(child, []))
      ),
    ];
    return this.groupList
      .map((group) => ({
        ...group,
        actions: ([] as ActionDescriptor[]).concat(
          ...group.actions.map((action) => on(action, ['toolbar']))
        ),
      }))
      .filter((group) => group.actions.length > 0);
  }

  /**
   * Node types that have a context menu: `name` for each `context:<name>`
   * surface an action names.
   * @returns {string[]} Node type names
   */
  get contextNodes(): string[] {
    const names = ([] as string[]).concat(
      ...this.all.map((action) =>
        (action.surfaces ?? [])
          .filter((surface) => surface.startsWith('context:'))
          .map((surface) => surface.slice('context:'.length))
      )
    );
    return [...new Set(names)];
  }

  /**
   * Adds an action and its menu children, rejecting duplicate ids. Fills in
   * `group`, so every registered action has one.
   * @param {ActionDescriptor} declared - Action as declared
   * @param {string} group - Group when it names none
   * @returns {ActionDescriptor} The registered action
   */
  private register(
    declared: ActionDescriptor,
    group: string
  ): ActionDescriptor {
    if (this.byId.has(declared.id)) {
      throw new Error(`Duplicate wysiwyg action id "${declared.id}".`);
    }
    const action = { ...declared, group: declared.group ?? group };
    this.byId.set(action.id, action);
    if (declared.children) {
      action.children = declared.children.map((child) =>
        this.register(child, action.group)
      );
    }
    return action;
  }
}
