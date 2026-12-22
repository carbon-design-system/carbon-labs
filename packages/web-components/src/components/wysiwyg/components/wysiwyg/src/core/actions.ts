/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Editor } from '@tiptap/core';

/**
 * Services the host provides to actions at run time.
 */
export interface HostContext {
  /**
   * Resolves a label. Products override labels by action id.
   * @param {string} id - Action id or label key
   * @param {string} fallback - English default
   * @returns {string} Localized label
   */
  localize(id: string, fallback: string): string;
  /**
   * Announces a message to screen readers.
   * @param {string} message - Message to announce
   */
  announce(message: string): void;
  /**
   * Recomputes action state that depends on something other than the
   * document, such as search results.
   * @param {string[]} [ids] - Actions to recompute, or all
   */
  invalidate(ids?: string[]): void;
  /**
   * Dispatches a bubbling, composed event from the host, named
   * `clabs-wysiwyg-<type>`, e.g. `clabs-wysiwyg-attachments-change`.
   * @param {string} type - Event name suffix
   * @param {object} [detail] - Event detail
   */
  emit(type: string, detail?: object): void;
}

/**
 * What an action receives when it runs or reports state.
 */
export interface ActionContext {
  editor: Editor;
  host: HostContext;
}

/**
 * Built-in surfaces. `footer` renders below the editing region, at its
 * bottom left. `context:<node>` is the context menu inside a `<node>`, e.g.
 * `context:table`. Products may add their own names.
 */
export type ActionSurface = 'toolbar' | 'footer' | `context:${string}`;

/** Option of a `select` action. */
export interface ActionOption {
  value: string;
  label: string;
}

/**
 * A command an extension offers, described as data. Surfaces decide how and
 * where to render it.
 */
export interface ActionDescriptor {
  /** Globally unique, namespaced, e.g. `core.bold` or `acme.insert-ticket`. */
  id: string;
  /**
   * Toolbar group. Actions with the same group render together. Defaults to
   * the parent's group for a menu child, and to the extension's name
   * otherwise.
   */
  group?: string;
  /**
   * Subgroup within the group, e.g. `style` for bold and italic within
   * `formatting`. Menus separate categories with dividers, and a category
   * can fold into a submenu of the More menu, named by
   * `labels['category.<id>']`. Defaults to the group. The children of a
   * `menu` action are separated by their categories too.
   */
  category?: string;
  /** Order within the group. Defaults to declaration order. */
  order?: number;
  /**
   * `false` keeps the action in the toolbar when space runs out, instead of
   * moving it into the More menu. Defaults to `true`.
   */
  collapse?: boolean;
  /**
   * How long the action stays in the toolbar when space runs out: actions
   * with the lowest priority move into the More menu first, and among equal
   * priorities the last ones first. Defaults to `0`.
   */
  priority?: number;
  /** English label; products override it through the host's `labels` by id. */
  label: string;
  /**
   * Carbon icon descriptor, e.g. from `@carbon/icons/es/.../16.js`, or a
   * function of the action's state for icons that reflect it, such as the
   * current alignment.
   */
  icon?: unknown | ((state: ActionState) => unknown);
  /** Shortcut shown in the tooltip, e.g. `Mod-b`. Display only. */
  shortcut?: string;
  /** Where the action may appear. Defaults to `['toolbar']`. */
  surfaces?: Array<ActionSurface | (string & Record<never, never>)>;
  /**
   * How the action behaves:
   * - `button`: runs once (default)
   * - `toggle`: shows `isActive` as selected
   * - `danger`: destructive button
   * - `select`: picks one of `options`; `value` reports the current one
   * - `menu`: opens `children`
   * - `input`: opens a text field; `run` receives the text, `value` fills
   *   the field and `children` render as extra buttons, e.g. Remove
   * - `custom`: renders the custom element named by `element`
   */
  kind?:
    | 'button'
    | 'toggle'
    | 'danger'
    | 'select'
    | 'menu'
    | 'input'
    | 'custom';
  /** Choices for `select`. */
  options?: ActionOption[];
  /** Child actions for `menu`, or extra buttons for `input`. */
  children?: ActionDescriptor[];
  /**
   * How the toolbar shows a `menu` action's children: `menu`, a Carbon menu
   * (default), or `picker`, a Carbon Labs style picker of swatches or icons,
   * as Carbon's text toolbar shows text colors and alignments. The More menu
   * always lists them as menu items.
   */
  presentation?: 'menu' | 'picker';
  /** CSS color of a child in a `picker`: shown as a color swatch. */
  color?: string;
  /** Placeholder of the `input` field. Overridden by `labels['<id>.placeholder']`. */
  placeholder?: string;
  /**
   * Tag name of the element that renders a `custom` action. The surface sets
   * its `action`, `store`, `localize`, `size` and `onDone` properties. In the
   * Carbon UI, extend `ActionElement`, which subscribes to the action's state
   * and provides `run(value)`.
   */
  element?: string;
  /**
   * Runs the action.
   * @param {ActionContext} ctx - Context
   * @param {unknown} [value] - Selected value for `select`, text for `input`
   * @returns {boolean} Whether it ran
   */
  run?(ctx: ActionContext, value?: unknown): boolean;
  /** @returns {boolean} Whether the action is currently on */
  isActive?(ctx: ActionContext): boolean;
  /** @returns {boolean} Whether the action can run now. Defaults to true. */
  isEnabled?(ctx: ActionContext): boolean;
  /**
   * For `input`: when this turns true, surfaces open the field without moving
   * focus, e.g. when the user selects the text of an existing link.
   * @returns {boolean} Whether to reveal the field
   */
  reveal?(ctx: ActionContext): boolean;
  /** @returns {unknown} Current value for `select`, `input` and `custom` */
  value?(ctx: ActionContext): unknown;
}

/**
 * Computed state of one action.
 */
export interface ActionState {
  active: boolean;
  enabled: boolean;
  value: unknown;
  /** Whether an `input` action asks to show its field. */
  reveal: boolean;
}

declare module '@tiptap/core' {
  interface ExtensionConfig<Options, Storage> {
    /**
     * Declares the actions this extension offers.
     * @returns {ActionDescriptor[]} Actions
     */
    addActions?: (this: {
      name: string;
      options: Options;
      storage: Storage;
      editor: Editor;
    }) => ActionDescriptor[];
  }
}

/**
 * The icon to show for an action: its `icon`, or what its `icon` function
 * returns for the action's state.
 * @param {ActionDescriptor} action - Action
 * @param {ActionState} [state] - Its current state
 * @returns {unknown} Carbon icon descriptor
 */
export const iconOf = (
  action: ActionDescriptor,
  state?: ActionState
): unknown =>
  typeof action.icon === 'function'
    ? (action.icon as (s?: ActionState) => unknown)(state)
    : action.icon;

/**
 * Returns the English fallback unchanged. Default label resolver.
 * @param {string} _id - Action id
 * @param {string} fallback - English default
 * @returns {string} The fallback
 */
export const defaultLocalize = (_id: string, fallback: string): string =>
  fallback;

/**
 * Builds `run` and `isEnabled` for a tiptap command.
 * @param {string} command - Command name, e.g. `toggleBold`
 * @param {unknown[]} [args] - Command arguments
 * @returns {Pick<ActionDescriptor, 'run' | 'isEnabled'>} Handlers
 */
export const fromCommand = (
  command: string,
  ...args: unknown[]
): Pick<ActionDescriptor, 'run' | 'isEnabled'> => ({
  /**
   * Focuses the editor and runs the command.
   * @param {ActionContext} ctx - Context
   * @param {Editor} ctx.editor - Editor
   * @returns {boolean} Whether it ran
   */
  run: ({ editor }) => (editor.chain().focus() as any)[command](...args).run(),
  /**
   * Whether the command can run in the current state.
   * @param {ActionContext} ctx - Context
   * @param {Editor} ctx.editor - Editor
   * @returns {boolean} Whether it can run
   */
  isEnabled: ({ editor }) => {
    const can = editor.can() as any;
    return typeof can[command] === 'function' && can[command](...args);
  },
});

/**
 * Builds a toggle for a mark, node or attribute, e.g. bold, a bullet list or
 * centered text.
 * @param {string | Record<string, unknown>} active - Mark or node name, or
 *   attributes, passed to `editor.isActive`, e.g. `bold` or `{ textAlign: 'center' }`
 * @param {string} command - Command, e.g. `toggleBold`
 * @param {unknown[]} [args] - Command arguments
 * @returns {Pick<ActionDescriptor, 'kind' | 'run' | 'isEnabled' | 'isActive'>} Handlers
 */
export const markToggle = (
  active: string | Record<string, unknown>,
  command: string,
  ...args: unknown[]
): Pick<ActionDescriptor, 'kind' | 'run' | 'isEnabled' | 'isActive'> => ({
  kind: 'toggle',
  ...fromCommand(command, ...args),
  /**
   * Whether the mark, node or attributes are active at the selection.
   * @param {ActionContext} ctx - Context
   * @param {Editor} ctx.editor - Editor
   * @returns {boolean} Whether it is active
   */
  // Two calls, because tiptap overloads `isActive` for names and attributes.
  isActive: ({ editor }) =>
    typeof active === 'string'
      ? editor.isActive(active)
      : editor.isActive(active),
});
