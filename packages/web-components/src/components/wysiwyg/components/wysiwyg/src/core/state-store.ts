/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ActionRegistry } from './action-registry.js';
import type {
  ActionContext,
  ActionDescriptor,
  ActionState,
} from './actions.js';

type Listener = (state: ActionState) => void;

const DISABLED: ActionState = {
  active: false,
  enabled: false,
  value: null,
  reveal: false,
};

/**
 * Holds the computed state of actions and notifies only the listeners of
 * actions whose state changed. Only actions with listeners are recomputed on
 * a transaction; any other is computed when read, e.g. a closed picker's
 * options.
 */
export class StateStore {
  private readonly states = new Map<string, ActionState>();
  private readonly listeners = new Map<string, Set<Listener>>();

  /**
   * @param {ActionRegistry} registry - Actions to track
   * @param {() => ActionContext} context - Current action context
   */
  constructor(
    private readonly registry: ActionRegistry,
    private readonly context: () => ActionContext
  ) {}

  /**
   * @param {string} id - Action id
   * @returns {ActionState} Current state; disabled if unknown
   */
  get(id: string): ActionState {
    if (this.listeners.get(id)?.size) {
      return this.states.get(id) ?? DISABLED;
    }
    const action = this.registry.get(id);
    const ctx = this.context();
    // A surface may still read after the editor is destroyed.
    return action && ctx.editor ? this.compute(action, ctx) : DISABLED;
  }

  /**
   * Calls `listener` whenever the action's state changes.
   * @param {string} id - Action id
   * @param {Listener} listener - Listener
   * @returns {() => void} Unsubscribes
   */
  subscribe(id: string, listener: Listener): () => void {
    let set = this.listeners.get(id);
    if (!set) {
      set = new Set();
      this.listeners.set(id, set);
    }
    if (!set.size) {
      this.states.set(id, this.get(id));
    }
    set.add(listener);
    return () => set?.delete(listener);
  }

  /**
   * Recomputes state and notifies listeners of changed actions.
   * @param {string[]} [ids] - Actions to recompute, or all
   * @returns {string[]} Ids whose state changed
   */
  refresh(ids?: string[]): string[] {
    const ctx = this.context();
    const actions = (
      ids ? ids.map((id) => this.registry.get(id)) : this.registry.all
    ).filter(
      (action): action is ActionDescriptor =>
        !!action && !!this.listeners.get(action.id)?.size
    );
    const changed: string[] = [];

    for (const action of actions) {
      const next = this.compute(action, ctx);
      const prev = this.states.get(action.id);
      if (
        !prev ||
        prev.active !== next.active ||
        prev.enabled !== next.enabled ||
        prev.reveal !== next.reveal ||
        !Object.is(prev.value, next.value)
      ) {
        this.states.set(action.id, next);
        changed.push(action.id);
      }
    }

    for (const id of changed) {
      const state = this.states.get(id) as ActionState;
      this.listeners.get(id)?.forEach((listener) => listener(state));
    }
    return changed;
  }

  /**
   * @param {ActionDescriptor} action - Action
   * @param {ActionContext} ctx - Context
   * @returns {ActionState} The action's state now
   */
  private compute(action: ActionDescriptor, ctx: ActionContext): ActionState {
    return {
      active: !!action.isActive?.(ctx),
      enabled: action.isEnabled ? !!action.isEnabled(ctx) : true,
      value: action.value?.(ctx) ?? null,
      reveal: !!action.reveal?.(ctx),
    };
  }

  /**
   * Runs an action by id.
   * @param {string} id - Action id
   * @param {unknown} [value] - Value for `select`
   * @returns {boolean} Whether it ran
   */
  run(id: string, value?: unknown): boolean {
    const action = this.registry.get(id);
    if (!action?.run || !this.get(id).enabled) {
      return false;
    }
    return action.run(this.context(), value);
  }
}
