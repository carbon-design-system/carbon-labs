/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Editor, Extension } from '@tiptap/core';
import type { AnyExtension, Content, JSONContent } from '@tiptap/core';
import type { EditorState } from '@tiptap/pm/state';
import Document from '@tiptap/extension-document';
import Paragraph from '@tiptap/extension-paragraph';
import Text from '@tiptap/extension-text';
import { ActionRegistry } from './action-registry.js';
import { defaultLocalize } from './actions.js';
import type { ActionContext, HostContext } from './actions.js';
import { StateStore } from './state-store.js';

/**
 * Payload of a content change.
 */
export interface EditorChange {
  /** Editor content as HTML. Empty string when the document is empty. */
  html: string;
  /** Editor content as tiptap JSON. */
  json: JSONContent;
}

/**
 * Options for {@link EditorController}.
 */
export interface EditorControllerOptions {
  /** Element the editor mounts into. */
  element: HTMLElement;
  /** Extensions added after the required Document, Paragraph and Text. */
  extensions?: AnyExtension[];
  /** Initial content as HTML or tiptap JSON. */
  content?: Content;
  /** Whether the user can edit. Defaults to true. */
  editable?: boolean;
  /** Accessible name of the editing region. */
  label?: string;
  /** Text shown while the document is empty. */
  placeholder?: string;
  /** Whether a value is required (exposed as aria-required). */
  required?: boolean;
  /** Services given to actions. Defaults to a no-op host. */
  host?: HostContext;
  /** Called once after each burst of synchronous document changes. */
  onChange?: (change: EditorChange) => void;
  onFocus?: (event: FocusEvent) => void;
  onBlur?: (event: FocusEvent) => void;
  /** Called after the editor is created or recreated. */
  onReady?: (editor: Editor) => void;
}

const REQUIRED_EXTENSIONS: AnyExtension[] = [Document, Paragraph, Text];

/** Host used when none is given, e.g. in a headless setup. */
const NOOP_HOST: HostContext = {
  localize: defaultLocalize,
  /** Does nothing without a host. */
  announce: () => undefined,
  /** Does nothing without a host. */
  invalidate: () => undefined,
  /** Does nothing without a host. */
  emit: () => undefined,
};

/**
 * Keeps the host in `editor.storage.host`, for extension code outside
 * actions, e.g. a drop handler. Read it with `hostOf(editor)`.
 */
const HostStorage = Extension.create<
  { host: HostContext },
  { host: HostContext }
>({
  name: 'host',
  /** @returns {object} Options */
  addOptions: () => ({ host: NOOP_HOST }),
  /** @returns {object} Storage */
  addStorage() {
    return { host: this.options.host };
  },
});

/**
 * @param {Editor} editor - Editor
 * @returns {HostContext} The host of the editor's element
 */
export const hostOf = (editor: Editor): HostContext =>
  (editor.storage as unknown as { host?: { host: HostContext } }).host?.host ??
  NOOP_HOST;

/**
 * Whether a document is a single empty paragraph, the state the placeholder
 * applies to.
 * @param {EditorState} state - Editor state
 * @returns {boolean} True when empty
 */
const isDocEmpty = ({ doc }: EditorState): boolean =>
  doc.childCount === 1 &&
  !!doc.firstChild?.isTextblock &&
  doc.firstChild.content.size === 0;

/**
 * Schedules a callback after the current task, so synchronous bursts of
 * changes are delivered once. Unlike requestAnimationFrame, this still runs in
 * hidden tabs, where frames are paused.
 * @param {Function} callback - Callback to run
 * @returns {Function} Cancels the scheduled callback
 */
const schedule = (callback: () => void): (() => void) => {
  let cancelled = false;
  queueMicrotask(() => {
    if (!cancelled) {
      callback();
    }
  });
  return () => {
    cancelled = true;
  };
};

/**
 * Owns the lifecycle of a tiptap editor and keeps it in sync with
 * host-provided options. It has no dependency on Lit or Carbon so that
 * any UI layer can drive it.
 */
export class EditorController {
  private options: EditorControllerOptions;
  private instance: Editor | null = null;
  private registry: ActionRegistry | null = null;
  private stateStore: StateStore | null = null;
  private cancelPendingChange: (() => void) | null = null;

  /**
   * @param {EditorControllerOptions} options - Controller options
   */
  constructor(options: EditorControllerOptions) {
    this.options = { editable: true, ...options };
  }

  /** The tiptap editor, or null before {@link create} and after {@link destroy}. */
  get editor(): Editor | null {
    return this.instance;
  }

  /** Actions declared by the extensions, or null before {@link create}. */
  get actions(): ActionRegistry | null {
    return this.registry;
  }

  /** Computed action state, or null before {@link create}. */
  get store(): StateStore | null {
    return this.stateStore;
  }

  /** Whether the document has no content. True before the editor exists. */
  get isEmpty(): boolean {
    return this.instance ? this.instance.isEmpty : true;
  }

  /**
   * Creates the editor. Calling it again recreates the editor and keeps the
   * current document.
   * @returns {Editor} The new editor
   */
  create(): Editor {
    const content = this.instance
      ? this.instance.getJSON()
      : this.options.content;
    this.teardown();

    const editor = new Editor({
      element: this.options.element,
      extensions: [
        ...REQUIRED_EXTENSIONS,
        HostStorage.configure({ host: this.options.host ?? NOOP_HOST }),
        ...(this.options.extensions ?? []),
      ],
      content: content ?? '',
      editable: this.options.editable,
      editorProps: { attributes: this.attributes },
      /** Queues a change notification. */
      onUpdate: () => this.scheduleChange(),
      /** Recomputes action state after every transaction. */
      onTransaction: () => this.stateStore?.refresh(),
      /**
       * Forwards focus.
       * @param {object} props - Focus props
       * @param {FocusEvent} props.event - Native focus event
       */
      onFocus: ({ event }) => this.options.onFocus?.(event),
      /**
       * Forwards blur.
       * @param {object} props - Blur props
       * @param {FocusEvent} props.event - Native blur event
       */
      onBlur: ({ event }) => this.options.onBlur?.(event),
    });

    this.instance = editor;
    this.registry = this.createRegistry(editor);
    this.stateStore = new StateStore(this.registry, () => this.actionContext());
    this.options.onReady?.(editor);
    return editor;
  }

  /** Destroys the editor and cancels any pending change notification. */
  destroy(): void {
    this.teardown();
  }

  /** @returns {string} Current HTML, or an empty string when empty */
  getHTML(): string {
    if (!this.instance) {
      return typeof this.options.content === 'string'
        ? this.options.content
        : '';
    }
    return this.instance.isEmpty ? '' : this.instance.getHTML();
  }

  /** @returns {JSONContent | null} Current JSON, or null before creation */
  getJSON(): JSONContent | null {
    return this.instance ? this.instance.getJSON() : null;
  }

  /**
   * Replaces the document without notifying {@link EditorControllerOptions.onChange}.
   * Does nothing when the content already matches, so the selection is kept.
   * @param {Content} content - HTML or tiptap JSON
   */
  setContent(content: Content): void {
    this.options.content = content;
    if (!this.instance) {
      return;
    }
    if (typeof content === 'string' && content === this.getHTML()) {
      return;
    }
    this.instance.commands.setContent(content ?? '', { emitUpdate: false });
    this.refreshAttributes();
  }

  /**
   * Replaces the extensions and recreates the editor, keeping the document.
   * @param {AnyExtension[]} extensions - Extensions to use
   */
  setExtensions(extensions: AnyExtension[]): void {
    this.options.extensions = extensions;
    if (this.instance) {
      this.create();
    }
  }

  /**
   * Updates editable, label, placeholder or required without recreating.
   * @param {Pick<EditorControllerOptions, 'editable' | 'label' | 'placeholder' | 'required'>} state - Changed values
   */
  update(
    state: Pick<
      EditorControllerOptions,
      'editable' | 'label' | 'placeholder' | 'required'
    >
  ): void {
    Object.assign(this.options, state);
    if (!this.instance) {
      return;
    }
    if (
      state.editable !== undefined &&
      state.editable !== this.instance.isEditable
    ) {
      this.instance.setEditable(state.editable, false);
      this.stateStore?.refresh();
    }
    this.refreshAttributes();
  }

  /**
   * Runs an action by id.
   * @param {string} id - Action id
   * @param {unknown} [value] - Value for `select` actions
   * @returns {boolean} Whether it ran
   */
  run(id: string, value?: unknown): boolean {
    return this.stateStore?.run(id, value) ?? false;
  }

  /**
   * Builds the action registry. A faulty extension, such as one reusing an
   * action id, is reported without breaking the editor: it falls back to no
   * actions.
   * @param {Editor} editor - New editor
   * @returns {ActionRegistry} Registry
   */
  private createRegistry(editor: Editor): ActionRegistry {
    try {
      return new ActionRegistry(editor, this.options.extensions ?? []);
    } catch (error) {
      console.error('[clabs-wysiwyg] Could not register actions.', error);
      return new ActionRegistry(editor, []);
    }
  }

  /** @returns {ActionContext} Context passed to actions */
  private actionContext(): ActionContext {
    return {
      editor: this.instance as Editor,
      host: this.options.host ?? NOOP_HOST,
    };
  }

  /**
   * Attributes for the ProseMirror root, recomputed on every state change.
   * @param {EditorState} state - State being rendered
   * @returns {Record<string, string>} Attributes
   */
  private attributes = (state: EditorState): Record<string, string> => {
    const { label, placeholder, required, editable } = this.options;
    const attrs: Record<string, string> = {
      role: 'textbox',
      'aria-multiline': 'true',
      'aria-label': label ?? 'Rich text editor',
      'aria-readonly': String(!editable),
    };
    if (required) {
      attrs['aria-required'] = 'true';
    }
    if (placeholder) {
      attrs['aria-placeholder'] = placeholder;
      attrs['data-placeholder'] = placeholder;
    }
    if (isDocEmpty(state)) {
      attrs['data-empty'] = '';
    }
    return attrs;
  };

  /** Re-applies root attributes after an option change. */
  private refreshAttributes(): void {
    this.instance?.view.setProps({ attributes: this.attributes });
  }

  /** Coalesces synchronous document changes into one notification. */
  private scheduleChange(): void {
    if (this.cancelPendingChange) {
      return;
    }
    this.cancelPendingChange = schedule(() => {
      this.cancelPendingChange = null;
      const json = this.getJSON();
      if (json) {
        this.options.onChange?.({ html: this.getHTML(), json });
      }
    });
  }

  /** Cancels pending work and destroys the current editor. */
  private teardown(): void {
    this.cancelPendingChange?.();
    this.cancelPendingChange = null;
    this.instance?.destroy();
    this.instance = null;
    this.registry = null;
    this.stateStore = null;
  }
}
